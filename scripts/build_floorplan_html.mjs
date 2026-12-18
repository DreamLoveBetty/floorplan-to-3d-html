#!/usr/bin/env node
/**
 * Compile and validate a structured floorplan.json into a single self-contained
 * interactive 3D HTML viewer (HTML5 + Three.js + Vanilla JS + Canvas 2D).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_TEMPLATE = path.resolve(__dirname, '../assets/viewer_template.html');
const DEFAULT_VENDOR_BUNDLE = path.resolve(__dirname, '../assets/vendor/three-bundle.min.js');

function parseArgs(argv) {
  const args = { strict: false, cdn: false, template: DEFAULT_TEMPLATE };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--input' || k === '-i') args.input = argv[++i];
    else if (k === '--output' || k === '-o') args.output = argv[++i];
    else if (k === '--template' || k === '-t') args.template = argv[++i];
    else if (k === '--reference-image' || k === '-r') args.referenceImage = argv[++i];
    else if (k === '--style' || k === '-s') args.style = argv[++i];
    else if (k === '--cdn') args.cdn = true;
    else if (k === '--offline') args.cdn = false;
    else if (k === '--strict') args.strict = true;
    else if (k === '--help' || k === '-h') args.help = true;
  }
  return args;
}

function normalizeStyleId(raw) {
  if (raw == null) return 'urban-minimalist';
  const s = String(raw).trim().toLowerCase();
  if (!s) return 'urban-minimalist';
  if (['urban-minimalist', 'urban_minimalist', '都市简约', 'minimalist'].includes(s)) {
    return 'urban-minimalist';
  }
  if (['modern-industrial', 'modern_industrial', '现代工业', 'industrial', '工业风', '现代工业风'].includes(s)) {
    return 'modern-industrial';
  }
  if (['modern-slate', 'modern_slate', '经典现代', 'slate', 'classic'].includes(s)) {
    return 'modern-slate';
  }
  return s.replace(/\s+/g, '-');
}

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
};

function loadReferenceImageDataUrl(imgPath, warnings) {
  const resolved = path.resolve(imgPath);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error(`Reference image not found: ${resolved}`);
  }
  const ext = path.extname(resolved).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) {
    throw new Error(`Unsupported reference image extension "${ext}" (expected .png/.jpg/.jpeg/.webp/.gif/.svg).`);
  }
  const buf = fs.readFileSync(resolved);
  if (buf.length > 4 * 1024 * 1024) {
    warnings.push(
      `Reference image "${path.basename(resolved)}" is large (${(buf.length / (1024 * 1024)).toFixed(2)} MB); embedded Base64 increases single-HTML size.`
    );
  }
  return {
    dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
    name: path.basename(resolved)
  };
}

function dist2(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function polylineLength(pts) {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    len += dist2(pts[i], pts[i + 1]);
  }
  return len;
}

function pointAlongPolyline(pts, targetDist) {
  if (!pts || pts.length === 0) return [0, 0];
  if (pts.length === 1 || targetDist <= 0) return [pts[0][0], pts[0][1]];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const seg = dist2(a, b);
    if (acc + seg >= targetDist && seg > 1e-9) {
      const t = (targetDist - acc) / seg;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    acc += seg;
  }
  return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
}

function sampleArc3(p0, pVia, p2, stepMeters = 0.10) {
  const [ax, az] = p0;
  const [bx, bz] = pVia;
  const [cx, cz] = p2;
  const d = 2 * (ax * (bz - cz) + bx * (cz - az) + cx * (az - bz));
  if (Math.abs(d) < 1e-6) return [[ax, az], [cx, cz]];
  const a2sq = ax * ax + az * az;
  const b2sq = bx * bx + bz * bz;
  const c2sq = cx * cx + cz * cz;
  const ux = (a2sq * (bz - cz) + b2sq * (cz - az) + c2sq * (az - bz)) / d;
  const uz = (a2sq * (cx - bx) + b2sq * (ax - cx) + c2sq * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, az - uz);
  if (!Number.isFinite(r) || r > 500 || r < 0.05) return [[ax, az], [cx, cz]];
  const a0 = Math.atan2(az - uz, ax - ux);
  const am = Math.atan2(bz - uz, bx - ux);
  const a2 = Math.atan2(cz - uz, cx - ux);
  const norm = (a) => {
    let v = a % (Math.PI * 2);
    if (v < 0) v += Math.PI * 2;
    return v;
  };
  const d1 = norm(am - a0);
  const d2 = norm(a2 - a0);
  const sweep = d1 < d2 ? d2 : d2 - Math.PI * 2;
  const n = Math.max(8, Math.min(48, Math.ceil((Math.abs(sweep) * r) / stepMeters)));
  const out = [];
  for (let i = 0; i <= n; i++) {
    if (i === 0) out.push([Number(ax.toFixed(4)), Number(az.toFixed(4))]);
    else if (i === n) out.push([Number(cx.toFixed(4)), Number(cz.toFixed(4))]);
    else {
      const ang = a0 + (sweep * i) / n;
      out.push([Number((ux + Math.cos(ang) * r).toFixed(4)), Number((uz + Math.sin(ang) * r).toFixed(4))]);
    }
  }
  return out;
}

function sampleCatmullRom2D(ctrlPts, stepMeters = 0.10) {
  const pts = [];
  for (const p of ctrlPts) {
    if (pts.length === 0 || dist2(pts[pts.length - 1], p) > 0.02) {
      pts.push([p[0], p[1]]);
    }
  }
  if (pts.length < 3) return pts;
  const pStart = [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]];
  const pEnd = [2 * pts[pts.length - 1][0] - pts[pts.length - 2][0], 2 * pts[pts.length - 1][1] - pts[pts.length - 2][1]];
  const chain = [pStart, ...pts, pEnd];
  const out = [[Number(pts[0][0].toFixed(4)), Number(pts[0][1].toFixed(4))]];
  const lerpPt = (pa, pb, ta, tb, t) => {
    const denom = Math.max(1e-6, tb - ta);
    const w0 = (tb - t) / denom;
    const w1 = (t - ta) / denom;
    return [pa[0] * w0 + pb[0] * w1, pa[1] * w0 + pb[1] * w1];
  };
  for (let i = 1; i < chain.length - 2; i++) {
    const p0 = chain[i - 1], p1 = chain[i], p2 = chain[i + 1], p3 = chain[i + 2];
    const t0 = 0;
    const t1 = t0 + Math.pow(Math.max(1e-4, dist2(p0, p1)), 0.5);
    const t2 = t1 + Math.pow(Math.max(1e-4, dist2(p1, p2)), 0.5);
    const t3 = t2 + Math.pow(Math.max(1e-4, dist2(p2, p3)), 0.5);
    const sub = Math.max(6, Math.min(20, Math.ceil(dist2(p1, p2) / stepMeters)));
    for (let s = 1; s <= sub; s++) {
      const t = t1 + ((t2 - t1) * s) / sub;
      const A1 = lerpPt(p0, p1, t0, t1, t);
      const A2 = lerpPt(p1, p2, t1, t2, t);
      const A3 = lerpPt(p2, p3, t2, t3, t);
      const B1 = lerpPt(A1, A2, t0, t2, t);
      const B2 = lerpPt(A2, A3, t1, t3, t);
      const C = lerpPt(B1, B2, t1, t2, t);
      out.push([Number(C[0].toFixed(4)), Number(C[1].toFixed(4))]);
    }
  }
  out[out.length - 1] = [Number(pts[pts.length - 1][0].toFixed(4)), Number(pts[pts.length - 1][1].toFixed(4))];
  return out;
}

function polygonStats(poly) {
  let area2 = 0;
  let cxAcc = 0;
  let czAcc = 0;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const [x0, z0] = poly[i];
    const [x1, z1] = poly[(i + 1) % n];
    const cross = x0 * z1 - x1 * z0;
    area2 += cross;
    cxAcc += (x0 + x1) * cross;
    czAcc += (z0 + z1) * cross;
    if (x0 < minX) minX = x0;
    if (x0 > maxX) maxX = x0;
    if (z0 < minZ) minZ = z0;
    if (z0 > maxZ) maxZ = z0;
  }

  const signedArea = area2 * 0.5;
  const absArea = Math.abs(signedArea);
  let cx, cz;
  if (Math.abs(area2) > 1e-6) {
    cx = cxAcc / (3 * area2);
    cz = czAcc / (3 * area2);
  } else {
    cx = (minX + maxX) * 0.5;
    cz = (minZ + maxZ) * 0.5;
  }

  return {
    areaSqm: absArea,
    centroid: [cx, cz],
    bbox: { minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ }
  };
}

function pointInPolygon(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const hit = ((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function distPointToSeg(px, pz, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-9) return Math.hypot(px - a[0], pz - a[1]);
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / lenSq));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

function distPointToPolygonEdge(px, pz, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const d = distPointToSeg(px, pz, poly[i], poly[(i + 1) % poly.length]);
    if (d < best) best = d;
  }
  return best;
}

function buildVertexSnapper(points, tolerance = 0.04) {
  const clusters = [];
  const snap = (pt) => {
    for (const c of clusters) {
      if (Math.hypot(pt[0] - c.x, pt[1] - c.z) <= tolerance) {
        return [Number(c.x.toFixed(4)), Number(c.z.toFixed(4))];
      }
    }
    const entry = { x: Number(pt[0].toFixed(4)), z: Number(pt[1].toFixed(4)) };
    clusters.push(entry);
    return [entry.x, entry.z];
  };
  for (const p of points) snap(p);
  return snap;
}

function deriveWallsFromRooms(rooms) {
  // Collect all polygon edges, split collinear overlapping segments cleanly, and classify interior vs exterior
  const rawEdges = [];
  for (const r of rooms) {
    const p = r.polygon;
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      if (dist2(a, b) > 0.05) rawEdges.push({ a, b, roomId: r.id });
    }
  }

  // Group collinear lines by normal + signed offset
  const lineGroups = [];
  for (const e of rawEdges) {
    const dx = e.b[0] - e.a[0];
    const dz = e.b[1] - e.a[1];
    const len = Math.hypot(dx, dz);
    let ux = dx / len;
    let uz = dz / len;
    if (ux < -1e-4 || (Math.abs(ux) <= 1e-4 && uz < 0)) {
      ux = -ux;
      uz = -uz;
    }
    const nx = -uz;
    const nz = ux;
    const offset = nx * e.a[0] + nz * e.a[1];
    const t0 = ux * e.a[0] + uz * e.a[1];
    const t1 = ux * e.b[0] + uz * e.b[1];
    const sMin = Math.min(t0, t1);
    const sMax = Math.max(t0, t1);

    let grp = lineGroups.find(
      (g) => Math.abs(g.ux - ux) < 0.02 && Math.abs(g.uz - uz) < 0.02 && Math.abs(g.offset - offset) < 0.05
    );
    if (!grp) {
      grp = { ux, uz, nx, nz, offset, intervals: [] };
      lineGroups.push(grp);
    }
    grp.intervals.push({ sMin, sMax, roomId: e.roomId });
  }

  const walls = [];
  let wallIdx = 1;
  for (const g of lineGroups) {
    const coords = new Set();
    for (const iv of g.intervals) {
      coords.add(Number(iv.sMin.toFixed(3)));
      coords.add(Number(iv.sMax.toFixed(3)));
    }
    const sorted = Array.from(coords).sort((a, b) => a - b);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (b - a < 0.05) continue;
      const mid = (a + b) * 0.5;
      const owners = new Set();
      for (const iv of g.intervals) {
        if (iv.sMin <= mid + 1e-3 && iv.sMax >= mid - 1e-3) owners.add(iv.roomId);
      }
      if (owners.size === 0) continue;
      const kind = owners.size >= 2 ? 'interior' : 'exterior';
      walls.push({
        id: `auto-wall-${wallIdx++}`,
        start: [
          Number((g.ux * a + g.nx * g.offset).toFixed(4)),
          Number((g.uz * a + g.nz * g.offset).toFixed(4))
        ],
        end: [
          Number((g.ux * b + g.nx * g.offset).toFixed(4)),
          Number((g.uz * b + g.nz * g.offset).toFixed(4))
        ],
        kind,
        thickness: kind === 'exterior' ? 0.22 : 0.13,
        openings: []
      });
    }
  }
  return walls;
}

function buildSpanningPaths(points) {
  if (points.length < 2) return [];
  const used = [0];
  const unused = new Set(points.map((_, i) => i).slice(1));
  const segments = [];
  while (unused.size > 0) {
    let bestDist = Infinity;
    let bestU = -1;
    let bestV = -1;
    for (const u of used) {
      for (const v of unused) {
        const d = dist2(points[u], points[v]);
        if (d < bestDist) {
          bestDist = d;
          bestU = u;
          bestV = v;
        }
      }
    }
    if (bestV === -1) break;
    segments.push([points[bestU], points[bestV]]);
    used.push(bestV);
    unused.delete(bestV);
  }
  return segments;
}

function compileFloorplan(raw, options = {}) {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid JSON root object.');
  if (!Array.isArray(raw.rooms) || raw.rooms.length === 0) {
    throw new Error('floorplan.json must contain a non-empty "rooms" array.');
  }

  const warnings = [];
  const meta = {
    title: raw.meta?.title || 'Untitled Floorplan',
    subtitle: raw.meta?.subtitle || '',
    wallHeight: Number(raw.meta?.wallHeight || 2.75),
    unit: raw.meta?.unit || 'm',
    style: normalizeStyleId(options.style || raw.meta?.style || 'urban-minimalist'),
    sourceNotes: raw.meta?.sourceNotes || ''
  };

  if (options.referenceImagePath) {
    const loaded = loadReferenceImageDataUrl(options.referenceImagePath, warnings);
    meta.referenceImage = loaded.dataUrl;
    meta.referenceImageName = loaded.name;
  } else if (typeof raw.meta?.referenceImage === 'string' && raw.meta.referenceImage.trim()) {
    const refVal = raw.meta.referenceImage.trim();
    if (refVal.startsWith('data:image/')) {
      meta.referenceImage = refVal;
      meta.referenceImageName = raw.meta?.referenceImageName || 'reference';
    } else {
      const baseDir = options.inputDir || process.cwd();
      const loaded = loadReferenceImageDataUrl(path.resolve(baseDir, refVal), warnings);
      meta.referenceImage = loaded.dataUrl;
      meta.referenceImageName = loaded.name;
    }
  }

  // 1. Collect all points for consistent vertex snapping
  const seedPoints = [];
  for (const r of raw.rooms) {
    if (!r.id || !r.name || !Array.isArray(r.polygon) || r.polygon.length < 3) {
      throw new Error(`Room "${r.id || r.name || 'unknown'}" must have id, name, and polygon (>= 3 points).`);
    }
    for (const pt of r.polygon) {
      if (!Array.isArray(pt) || pt.length < 2 || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) {
        throw new Error(`Invalid polygon coordinate in room "${r.id}".`);
      }
      seedPoints.push(pt);
    }
  }
  for (const w of raw.walls || []) {
    if (Array.isArray(w.start) && Array.isArray(w.end)) {
      seedPoints.push(w.start, w.end);
    }
    if (Array.isArray(w.via) && w.via.length >= 2) {
      seedPoints.push(w.via);
    }
    if (Array.isArray(w.curve)) {
      for (const cp of w.curve) {
        if (Array.isArray(cp) && cp.length >= 2) seedPoints.push(cp);
      }
    }
  }
  const snap = buildVertexSnapper(seedPoints, 0.04);

  // Pre-sample curved walls (via 3-point arc or centripetal Catmull-Rom curve) so room polygons expand identically
  const preCurvedWalls = [];
  for (const w of raw.walls || []) {
    if (!Array.isArray(w.start) || !Array.isArray(w.end)) continue;
    const sPt = snap(w.start);
    const ePt = snap(w.end);
    let cPts = null;
    if (Array.isArray(w.via) && w.via.length >= 2) {
      const vPt = snap(w.via);
      cPts = sampleArc3(sPt, vPt, ePt, 0.10);
    } else if (Array.isArray(w.curve) && w.curve.length >= 1) {
      const ctrl = [sPt, ...w.curve.filter((p) => Array.isArray(p) && p.length >= 2).map(snap), ePt];
      cPts = ctrl.length === 3 ? sampleArc3(ctrl[0], ctrl[1], ctrl[2], 0.10) : sampleCatmullRom2D(ctrl, 0.10);
    }
    if (cPts && cPts.length >= 3) {
      preCurvedWalls.push({ rawWall: w, start: sPt, end: ePt, curvePoints: cPts });
    }
  }
  const curvedWallByRaw = new Map(preCurvedWalls.map((cw) => [cw.rawWall, cw.curvePoints]));

  // 2. Clean rooms, auto-expand edges matching curved walls & compute geometric stats
  const rooms = raw.rooms.map((r) => {
    const snapped = r.polygon.map(snap);
    const baseCleaned = [];
    for (const p of snapped) {
      if (baseCleaned.length === 0 || dist2(baseCleaned[baseCleaned.length - 1], p) > 0.02) {
        baseCleaned.push(p);
      }
    }
    if (baseCleaned.length > 2 && dist2(baseCleaned[0], baseCleaned[baseCleaned.length - 1]) <= 0.02) {
      baseCleaned.pop();
    }
    const expanded = [];
    for (let i = 0; i < baseCleaned.length; i++) {
      const a = baseCleaned[i];
      const b = baseCleaned[(i + 1) % baseCleaned.length];
      expanded.push(a);
      for (const cw of preCurvedWalls) {
        if (dist2(a, cw.start) <= 0.05 && dist2(b, cw.end) <= 0.05) {
          for (let k = 1; k < cw.curvePoints.length - 1; k++) expanded.push(cw.curvePoints[k]);
          break;
        }
        if (dist2(a, cw.end) <= 0.05 && dist2(b, cw.start) <= 0.05) {
          for (let k = cw.curvePoints.length - 2; k >= 1; k--) expanded.push(cw.curvePoints[k]);
          break;
        }
      }
    }
    const cleaned = [];
    for (const p of expanded) {
      if (cleaned.length === 0 || dist2(cleaned[cleaned.length - 1], p) > 0.02) {
        cleaned.push(p);
      }
    }
    if (cleaned.length > 2 && dist2(cleaned[0], cleaned[cleaned.length - 1]) <= 0.02) {
      cleaned.pop();
    }
    if (cleaned.length < 3) throw new Error(`Room "${r.id}" polygon collapsed after cleaning.`);
    const st = polygonStats(cleaned);
    if (st.areaSqm < 0.25) warnings.push(`Room "${r.id}" has tiny area (${st.areaSqm.toFixed(2)} m²).`);

    return {
      id: String(r.id),
      name: String(r.name),
      type: String(r.type || 'other'),
      floorMaterial: String(r.floorMaterial || 'wood_oak'),
      notes: r.notes ? String(r.notes) : '',
      inferred: Boolean(r.inferred),
      polygon: cleaned,
      computedAreaSqm: Number(st.areaSqm.toFixed(2)),
      areaSqm: Number((r.areaSqm > 0 ? r.areaSqm : st.areaSqm).toFixed(2)),
      centroid: [Number(st.centroid[0].toFixed(4)), Number(st.centroid[1].toFixed(4))],
      bbox: st.bbox,
      openingCount: 0
    };
  });

  // 3. Check room overlaps (grid sampling strictly inside overlap bbox)
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i];
      const b = rooms[j];
      const ox0 = Math.max(a.bbox.minX, b.bbox.minX);
      const ox1 = Math.min(a.bbox.maxX, b.bbox.maxX);
      const oz0 = Math.max(a.bbox.minZ, b.bbox.minZ);
      const oz1 = Math.min(a.bbox.maxZ, b.bbox.maxZ);
      if (ox1 - ox0 <= 0.12 || oz1 - oz0 <= 0.12) continue;

      let overlapHits = 0;
      const steps = 6;
      for (let gx = 1; gx < steps; gx++) {
        for (let gz = 1; gz < steps; gz++) {
          const px = ox0 + ((ox1 - ox0) * gx) / steps;
          const pz = oz0 + ((oz1 - oz0) * gz) / steps;
          if (
            pointInPolygon(px, pz, a.polygon) &&
            pointInPolygon(px, pz, b.polygon) &&
            distPointToPolygonEdge(px, pz, a.polygon) > 0.08 &&
            distPointToPolygonEdge(px, pz, b.polygon) > 0.08
          ) {
            overlapHits++;
          }
        }
      }
      if (overlapHits >= 2) {
        warnings.push(`Room "${a.id}" overlaps geometrically with "${b.id}".`);
      }
    }
  }

  // 4. Walls & openings validation (or auto-derive)
  let walls;
  if (Array.isArray(raw.walls) && raw.walls.length > 0) {
    walls = raw.walls.map((w, idx) => {
      if (!Array.isArray(w.start) || !Array.isArray(w.end)) {
        throw new Error(`Wall at index ${idx} missing start/end coordinates.`);
      }
      const start = snap(w.start);
      const end = snap(w.end);
      const curvePoints = curvedWallByRaw.get(w) || undefined;
      const len = curvePoints ? polylineLength(curvePoints) : dist2(start, end);
      if (len < 0.04) {
        warnings.push(`Wall "${w.id || idx}" has near-zero length (${len.toFixed(3)}m).`);
      }
      const kind = w.kind === 'exterior' ? 'exterior' : (w.kind === 'garden_wall' ? 'garden_wall' : 'interior');
      const thickness = Number(w.thickness || (kind === 'exterior' ? 0.22 : (kind === 'garden_wall' ? 0.20 : 0.13)));
      const height = (w.height != null && Number.isFinite(Number(w.height)) && Number(w.height) > 0.1)
        ? Number(w.height)
        : undefined;

      const openings = [];
      const sortedOps = [...(w.openings || [])].sort((a, b) => (a.offset || 0) - (b.offset || 0));
      let prevEnd = 0;
      for (const op of sortedOps) {
        let offset = Number(op.offset ?? 0);
        let width = Number(op.width ?? 0.9);
        if (offset < -0.01) {
          warnings.push(`Opening on wall "${w.id || idx}" had negative offset (${offset}), clamped to 0.`);
          offset = 0;
        } else {
          offset = Math.max(0, offset);
        }
        if (offset < prevEnd - 0.01) {
          warnings.push(`Opening overlap on wall "${w.id || idx}" near offset ${offset.toFixed(2)}m.`);
          offset = prevEnd;
        }
        if (offset + width > len + 0.02) {
          warnings.push(`Opening on wall "${w.id || idx}" exceeds wall length (${len.toFixed(2)}m), clamped.`);
          width = Math.max(0.2, len - offset);
        } else if (offset + width > len) {
          width = Math.max(0.2, len - offset);
        }
        if (width >= 0.2 && offset < len - 0.1) {
          openings.push({
            type: String(op.type || 'door'),
            offset: Number(offset.toFixed(4)),
            width: Number(width.toFixed(4)),
            sillHeight: op.sillHeight != null ? Number(op.sillHeight) : 0.78,
            height: op.height != null ? Number(op.height) : (op.type === 'window' ? 1.48 : 2.12),
            swing: op.swing === -1 ? -1 : 1
          });
          prevEnd = offset + width;
        }
      }

      return {
        id: String(w.id || `wall-${idx + 1}`),
        start,
        end,
        curvePoints,
        kind,
        thickness,
        height,
        openings
      };
    });
  } else {
    walls = deriveWallsFromRooms(rooms);
    warnings.push('No explicit walls provided; derived walls automatically from room edges (without doors/windows).');
  }

  // Count openings touching each room + gather door centers
  const doorCenters = [];
  let openingsCount = 0;
  for (const w of walls) {
    const polyPts = (w.curvePoints && w.curvePoints.length >= 3) ? w.curvePoints : [w.start, w.end];
    for (const op of w.openings) {
      openingsCount++;
      const [ox, oz] = pointAlongPolyline(polyPts, op.offset + op.width * 0.5);
      if (op.type === 'door' || op.type === 'double_door' || op.type === 'sliding_door') {
        doorCenters.push({ x: ox, z: oz, wallId: w.id });
      }
      for (const r of rooms) {
        if (distPointToPolygonEdge(ox, oz, r.polygon) <= 0.35) {
          r.openingCount++;
        }
      }
    }
  }

  // 5. Furniture validation
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const furniture = (raw.furniture || []).map((f, idx) => {
    const x = Number(f.x);
    const z = Number(f.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      throw new Error(`Furniture item #${idx} (${f.type}) has invalid x/z coordinates.`);
    }
    let roomId = f.roomId ? String(f.roomId) : null;
    if (!roomId) {
      const found = rooms.find((r) => pointInPolygon(x, z, r.polygon));
      if (found) roomId = found.id;
    }
    if (roomId && roomById.has(roomId)) {
      const target = roomById.get(roomId);
      if (!pointInPolygon(x, z, target.polygon) && distPointToPolygonEdge(x, z, target.polygon) > 0.14) {
        warnings.push(`Furniture "${f.type}" at (${x}, ${z}) lies outside room "${roomId}".`);
      }
    } else if (roomId) {
      warnings.push(`Furniture "${f.type}" references unknown roomId "${roomId}".`);
    }

    if (f.type !== 'rug' && f.type !== 'wall_art' && f.type !== 'stepping_stones' && f.type !== 'column') {
      for (const d of doorCenters) {
        if (Math.hypot(x - d.x, z - d.z) < 0.5) {
          warnings.push(`Furniture "${f.type}" at (${x}, ${z}) is very close to door on "${d.wallId}".`);
          break;
        }
      }
    }

    return {
      id: String(f.id || `furn-${idx + 1}`),
      type: String(f.type || 'armchair'),
      variant: f.variant != null ? String(f.variant) : undefined,
      roomId: roomId || undefined,
      x,
      z,
      rotY: Number(f.rotY || 0),
      elevation: f.elevation != null ? Number(f.elevation) : undefined,
      width: f.width != null ? Number(f.width) : undefined,
      depth: f.depth != null ? Number(f.depth) : undefined,
      height: f.height != null ? Number(f.height) : undefined,
      islandRatio: f.islandRatio != null ? Number(f.islandRatio) : undefined,
      islandSide: f.islandSide != null ? String(f.islandSide) : undefined,
      chairs: f.chairs != null ? Number(f.chairs) : undefined,
      headChairs: f.headChairs != null ? Boolean(f.headChairs) : undefined,
      stools: f.stools != null ? Number(f.stools) : undefined,
      hasPlant: f.hasPlant != null ? Boolean(f.hasPlant) : undefined,
      hasSink: f.hasSink != null ? Boolean(f.hasSink) : undefined,
      chaiseSide: f.chaiseSide != null ? String(f.chaiseSide) : undefined,
      fixture: f.fixture != null ? String(f.fixture) : undefined,
      endBench: f.endBench != null ? Boolean(f.endBench) : undefined,
      featureWall: f.featureWall != null ? Boolean(f.featureWall) : undefined,
      pendant: f.pendant != null ? Boolean(f.pendant) : undefined,
      shelves: f.shelves != null ? Number(f.shelves) : undefined,
      planter: f.planter != null ? String(f.planter) : undefined,
      count: f.count != null ? Number(f.count) : undefined,
      arcDeg: f.arcDeg != null ? Number(f.arcDeg) : undefined
    };
  });

  // 6. Utilities (auto-synthesize sensible spatial paths if omitted, excluding outdoor landscape zones)
  const isOutdoorLandscape = (r) =>
    ['courtyard', 'garden'].includes(r.type) ||
    r.floorMaterial === 'water_pond' ||
    r.floorMaterial === 'grass_lawn';
  const indoorRooms = rooms.filter((r) => !isOutdoorLandscape(r));
  const wetRooms = indoorRooms.filter((r) => ['kitchen', 'bathroom', 'laundry'].includes(r.type));
  const waterPaths = raw.utilities?.waterPaths || buildSpanningPaths(wetRooms.map((r) => r.centroid));
  const electricityPaths = raw.utilities?.electricityPaths || buildSpanningPaths((indoorRooms.length ? indoorRooms : rooms).map((r) => r.centroid));
  const acZones = raw.utilities?.acZones ||
    indoorRooms
      .filter((r) => ['living', 'lounge', 'master_bedroom', 'bedroom', 'study', 'office'].includes(r.type))
      .slice(0, 4)
      .map((r) => ({ roomId: r.id, center: [r.centroid[0], r.bbox.minZ + 0.35] }));

  // 7. Compute global bounding box & center around (0, 0)
  let gMinX = Infinity, gMaxX = -Infinity, gMinZ = Infinity, gMaxZ = -Infinity;
  for (const r of rooms) {
    gMinX = Math.min(gMinX, r.bbox.minX);
    gMaxX = Math.max(gMaxX, r.bbox.maxX);
    gMinZ = Math.min(gMinZ, r.bbox.minZ);
    gMaxZ = Math.max(gMaxZ, r.bbox.maxZ);
  }
  for (const w of walls) {
    gMinX = Math.min(gMinX, w.start[0], w.end[0]);
    gMaxX = Math.max(gMaxX, w.start[0], w.end[0]);
    gMinZ = Math.min(gMinZ, w.start[1], w.end[1]);
    gMaxZ = Math.max(gMaxZ, w.start[1], w.end[1]);
    if (w.curvePoints) {
      for (const pt of w.curvePoints) {
        gMinX = Math.min(gMinX, pt[0]);
        gMaxX = Math.max(gMaxX, pt[0]);
        gMinZ = Math.min(gMinZ, pt[1]);
        gMaxZ = Math.max(gMaxZ, pt[1]);
      }
    }
  }

  const cx = Number(((gMinX + gMaxX) * 0.5).toFixed(4));
  const cz = Number(((gMinZ + gMaxZ) * 0.5).toFixed(4));
  const shiftPt = ([x, z]) => [Number((x - cx).toFixed(4)), Number((z - cz).toFixed(4))];

  for (const r of rooms) {
    r.polygon = r.polygon.map(shiftPt);
    r.centroid = shiftPt(r.centroid);
    r.bbox = {
      minX: Number((r.bbox.minX - cx).toFixed(4)),
      maxX: Number((r.bbox.maxX - cx).toFixed(4)),
      minZ: Number((r.bbox.minZ - cz).toFixed(4)),
      maxZ: Number((r.bbox.maxZ - cz).toFixed(4)),
      width: Number(r.bbox.width.toFixed(4)),
      depth: Number(r.bbox.depth.toFixed(4))
    };
  }
  for (const w of walls) {
    w.start = shiftPt(w.start);
    w.end = shiftPt(w.end);
    if (w.curvePoints) {
      w.curvePoints = w.curvePoints.map(shiftPt);
    }
  }
  for (const f of furniture) {
    f.x = Number((f.x - cx).toFixed(4));
    f.z = Number((f.z - cz).toFixed(4));
  }
  const shiftedUtilities = {
    waterPaths: waterPaths.map((p) => p.map(shiftPt)),
    electricityPaths: electricityPaths.map((p) => p.map(shiftPt)),
    acZones: acZones.map((z) => ({ ...z, center: shiftPt(z.center) }))
  };

  const width = Number((gMaxX - gMinX).toFixed(3));
  const depth = Number((gMaxZ - gMinZ).toFixed(3));
  const totalAreaSqm = Number(rooms.reduce((acc, r) => acc + r.areaSqm, 0).toFixed(2));
  meta.totalAreaSqm = Number(raw.meta?.totalAreaSqm || totalAreaSqm);

  const bounds = {
    minX: Number((gMinX - cx).toFixed(4)),
    maxX: Number((gMaxX - cx).toFixed(4)),
    minZ: Number((gMinZ - cz).toFixed(4)),
    maxZ: Number((gMaxZ - cz).toFixed(4)),
    width,
    depth,
    maxDim: Math.max(width, depth),
    radius: Number((Math.hypot(width, depth) * 0.5).toFixed(4)),
    centerOffset: [cx, cz]
  };

  return {
    compiled: {
      meta,
      bounds,
      stats: {
        roomsCount: rooms.length,
        wallsCount: walls.length,
        openingsCount,
        furnitureCount: furniture.length
      },
      rooms,
      walls,
      furniture,
      utilities: shiftedUtilities
    },
    warnings
  };
}

function main() {
  const args = parseArgs(process.argv);
  if (args.help || !args.input || !args.output) {
    console.error('Usage: node build_floorplan_html.mjs --input <floorplan.json> --output <output.html> [--reference-image <image>] [--style <urban-minimalist|modern-slate>] [--cdn] [--template <viewer_template.html>] [--strict]');
    process.exit(args.help ? 0 : 1);
  }

  try {
    const inputPath = path.resolve(args.input);
    const outputPath = path.resolve(args.output);
    const templatePath = path.resolve(args.template);

    const rawText = fs.readFileSync(inputPath, 'utf8');
    const rawJson = JSON.parse(rawText);
    const templateHtml = fs.readFileSync(templatePath, 'utf8');
    const dataPlaceholder = '/*__FLOORPLAN_DATA_JSON__*/';
    const headPlaceholder = '<!--__THREE_HEAD_BLOCK__-->';
    const vendorPlaceholder = '<!--__THREE_VENDOR_BLOCK__-->';
    const bootPlaceholder = '<!--__THREE_BOOT_BLOCK__-->';

    for (const ph of [dataPlaceholder, headPlaceholder, vendorPlaceholder, bootPlaceholder]) {
      if (!templateHtml.includes(ph)) {
        throw new Error(`Template missing placeholder ${ph}: ${templatePath}`);
      }
    }

    const { compiled, warnings } = compileFloorplan(rawJson, {
      referenceImagePath: args.referenceImage,
      style: args.style,
      inputDir: path.dirname(inputPath)
    });
    const safeJson = JSON.stringify(compiled)
      .replace(/<\/script/gi, '<\\/script')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');

    let headBlock = '';
    let vendorBlock = '';
    let bootBlock = '';

    if (args.cdn) {
      headBlock = `<script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/"
    }
  }
  <\/script>`;
      bootBlock = `<script type="module">
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
  window.__START_FLOORPLAN_APP__(THREE, OrbitControls, RoomEnvironment);
<\/script>`;
    } else {
      if (!fs.existsSync(DEFAULT_VENDOR_BUNDLE)) {
        throw new Error(`Offline Three.js vendor bundle not found: ${DEFAULT_VENDOR_BUNDLE}`);
      }
      const rawVendor = fs.readFileSync(DEFAULT_VENDOR_BUNDLE, 'utf8').replace(/<\/script/gi, '<\\/script');
      vendorBlock = `<script>\n${rawVendor}\n<\/script>`;
    }

    // Use function replacements so '$' sequences in minified JS or JSON never trigger replacement tokens
    const finalHtml = templateHtml
      .replace(headPlaceholder, () => headBlock)
      .replace(dataPlaceholder, () => safeJson)
      .replace(vendorPlaceholder, () => vendorBlock)
      .replace(bootPlaceholder, () => bootBlock);

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, finalHtml, 'utf8');

    const urlMatches = finalHtml.match(/https?:\/\/[^\s"'<>]+/g) || [];
    const externalUrlCount = urlMatches.filter((u) => !u.startsWith('http://www.w3.org/1999/xhtml')).length;

    const report = {
      runtimeMode: args.cdn ? 'cdn' : 'offline',
      style: compiled.meta.style,
      externalUrlCount,
      roomsCount: compiled.stats.roomsCount,
      wallsCount: compiled.stats.wallsCount,
      openingsCount: compiled.stats.openingsCount,
      furnitureCount: compiled.stats.furnitureCount,
      totalAreaSqm: compiled.meta.totalAreaSqm,
      hasReferenceImage: Boolean(compiled.meta.referenceImage),
      bounds: compiled.bounds,
      warnings,
      outputPath,
      outputBytes: Buffer.byteLength(finalHtml, 'utf8')
    };
    console.log(JSON.stringify(report, null, 2));

    if (args.strict && warnings.length > 0) {
      process.exit(1);
    }
    process.exit(0);
  } catch (err) {
    console.error(JSON.stringify({ error: err?.message || String(err) }, null, 2));
    process.exit(1);
  }
}

main();
