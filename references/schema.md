# `floorplan.json` Schema & Architectural Reference

Structured intermediate representation read by `scripts/build_floorplan_html.mjs` to generate a single-file 3D interactive HTML viewer.

## Coordinate System (CRITICAL)

- **Units**: Meters (`m`).
- **Axes**:
  - `+X`: East (2D image **right**)
  - `+Z`: South (2D image **down**)
  - `+Y`: Up (vertical wall/furniture height)
- **Zero Mirroring Rule**: Map `[x, z]` straight from the calibrated 2D grid image (`grid_overlay.py`). Never negate Z when writing `floorplan.json`.
- **Shared Vertices**: Adjacent rooms MUST share identical `[x, z]` boundary coordinates (within `0.04m` snapping tolerance) so walls merge seamlessly with zero gaps or overlapping room floors.

---

## Top-Level Structure

```json
{
  "meta": {
    "title": "Modern 3BR Cutaway Apartment",
    "subtitle": "Converted from blank 2D floorplan",
    "wallHeight": 2.75,
    "unit": "m",
    "style": "urban-minimalist",
    "totalAreaSqm": 116.5,
    "sourceNotes": "Optional note explaining inferred blank-plan zones",
    "referenceImage": "Optional local path or data:image/... Base64 URI (can also pass via CLI --reference-image)"
  },
  "rooms": [ ... ],
  "walls": [ ... ],
  "furniture": [ ... ],
  "utilities": { ... }
}
```

> **Note on `meta.style`, `meta.referenceImage` & Offline Single-File Build**:
> - `meta.style` (or `--style` CLI flag) selects the initial architectural aesthetic preset: `"urban-minimalist"` (`都市简约`, default warm architectural studio cutaway with linear LED coves, floor-to-ceiling curtains, fluted feature walls & sculpted botanicals) or `"modern-slate"` (`经典现代`, dark slate-navy architectural aesthetic). Users can also switch live in the HUD.
> - `scripts/build_floorplan_html.mjs` defaults to **100% offline single-file mode** (`assets/vendor/three-bundle.min.js` inlined as plain `<script>`, zero `importmap`, zero external URLs, double-click `file://` compatible). Pass `--cdn` only if you explicitly want a smaller online-only ESM build.
> - Passing `--reference-image <path>` (or setting `meta.referenceImage`) embeds the original floorplan inline as a Base64 `data:image/...` URL inside the compiled HTML for **并排对比 (Side-by-Side Compare)** mode.

### `rooms[]` (Required, non-empty)
Each entry represents a distinct clickable region that can be hovered, focused, and zoomed in 3D & 2D:

| Field | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Unique slug (`"living"`, `"master_bedroom"`, `"bath_1"`). |
| `name` | `string` | Yes | Display name shown in 3D labels, inspector, and room directory. |
| `type` | `string` | Yes | Semantic type (controls color badge & utility auto-routing). |
| `polygon` | `[number, number][]` | Yes | Ordered `[x, z]` vertices (`>= 3`), non-overlapping with other rooms. |
| `floorMaterial` | `string` | No | Procedural Canvas 2D PBR finish (defaults to `"wood_oak"`). |
| `areaSqm` | `number` | No | Optional override; auto-computed from polygon via Shoelace if omitted. |
| `inferred` | `boolean` | No | Set `true` when the source plan was blank/unlabeled and function was deduced. |
| `notes` | `string` | No | Architectural commentary shown in the Room Inspector card. |

**Supported `room.type` values**:
`living`, `dining`, `kitchen`, `bedroom`, `master_bedroom`, `bathroom`, `study`, `office`, `balcony`, `hallway`, `entry`, `closet`, `laundry`, `lounge`, `other`.

**Supported `floorMaterial` values** (each calibrated in physical meters with `map` + `bumpMap` + `roughnessMap`):
`wood_oak`, `wood_walnut`, `wood_herringbone` (seamless 45° herringbone), `tile_ceramic`, `tile_marble` (Calacatta clearcoat), `tile_slate`, `concrete_dark`, `terrazzo`, `carpet_warm`.

> **Material & Detail Rendering Notes**:
> - Furniture & doors use seamless cabinet veneer (`getVeneer`), woven twill fabric (`sheen`), quartz stone (`clearcoat`), and grounded contact shadows rather than floor-plank textures.
> - All walls (`interior` & `exterior`) automatically resolve flush L/T/X and mid-wall joinery (`computeWallJoinery`) with corner-wrapped baseboards and door threshold transition strips.

---

### `walls[]` (Recommended; auto-derived if omitted)
Each wall segment sits between `start` and `end`. If `walls` is omitted, `build_floorplan_html.mjs` derives solid perimeter & interior walls from room edges (without doors/windows), so always provide explicit `walls[]` when placing doors and windows.

| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `id` | `string` | auto | Wall identifier. |
| `start` | `[number, number]` | — | `[x, z]` start point. |
| `end` | `[number, number]` | — | `[x, z]` end point. |
| `kind` | `"exterior" \| "interior"` | `"interior"` | Exterior walls render thicker (`0.22m`) with darker outer slate facade; interior walls render `0.13m` plaster. |
| `thickness` | `number` | `0.22 / 0.13` | Wall thickness in meters. |
| `openings` | `Opening[]` | `[]` | Array of windows/doors along `[0, wallLength]`. |

**`Opening` Object**:
| Field | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `type` | `"door" \| "double_door" \| "sliding_door" \| "window" \| "archway"` | `"door"` | Architectural opening style. |
| `offset` | `number` | `0` | Distance in meters from `start` along the wall. Must satisfy `offset >= 0` and `offset + width <= wallLength`. |
| `width` | `number` | `0.9` | Opening width in meters (doors ~`0.8–0.95m`, sliding doors ~`1.6–2.4m`, windows ~`1.0–3.2m`). |
| `sillHeight` | `number` | `0.78` | Window sill height in meters (`0` for doors; `1.1–1.25m` for bathroom high windows). |
| `height` | `number` | `1.48 / 2.12` | Opening height (`1.48m` default for windows, `2.12m` for doors). |
| `swing` | `1 \| -1` | `1` | Door leaf hinge swing direction. |

---

### `furniture[]` (Optional)
Procedural 3D furniture placed inside rooms (`rotY` in degrees: **`0°` = front faces `+Z` South**, `+90°` = `+X` East, `180°` = `-Z` North, `-90°` = `-X` West). Supports optional shared `elevation` (meters above floor, for countertop placement), `variant` (`"pantry"`, `"vanity_desk"`, `"end_table"`, `"cluster"`), plus per-type refinement fields (`chaiseSide`, `stools`, `chairs`, `islandRatio`, `islandSide`, `hasPlant`, `hasSink`, `fixture`, `endBench`, `featureWall`, `pendant`, `shelves`).

| `type` | Typical Footprint `(W × D)` | Best Room Types |
| :--- | :--- | :--- |
| `sofa_l` | `2.6 × 1.65` | `living`, `lounge` (`chaiseSide: "left" \| "right"`) |
| `sofa_3seat` | `2.15 × 0.9` | `living`, `lounge` |
| `armchair` | `0.74 × 0.72` | `living`, `bedroom`, `study` |
| `coffee_table` | `1.15 × 0.68` | `living`, `lounge` |
| `round_table` | `0.75 × 0.75` | `living`, `balcony`, `lounge` |
| `tv_console` | `1.9 × 0.42` | `living`, `lounge`, `master_bedroom` (`featureWall: true\|false`) |
| `rug` | `2.4 × 1.7` | `living`, `bedroom`, `dining` |
| `dining_table` | `1.8 × 0.92` | `dining` (`pendant: true\|false`) |
| `dining_island` | `3.8 × 0.92` | `dining`, `kitchen` (integrated dining table + waterfall island; `islandRatio`, `islandSide: "left"\|"right"`, `chairs`, `stools: 0`, `hasPlant`, `hasSink`, `pendant`) |
| `kitchen_counter` | `2.6 × 0.62` | `kitchen` (`fixture: "both" \| "sink" \| "cooktop" \| "none"`, `shelves: true\|false`) |
| `kitchen_island` | `2.0 × 0.95` | `kitchen`, `dining` (`stools`, `hasSink`) |
| `fridge` | `0.86 × 0.72` | `kitchen` |
| `bed_double` | `1.85 × 2.1` | `master_bedroom`, `bedroom` (`endBench: true\|false`, `featureWall: true\|false`) |
| `bed_single` | `1.15 × 2.0` | `bedroom`, `study` |
| `nightstand` | `0.46 × 0.42` | `master_bedroom`, `bedroom` (also supports `variant: "end_table"` with alabaster mushroom lamp for living rooms) |
| `wardrobe` | `1.65 × 0.6` | `bedroom`, `master_bedroom`, `closet` (supports `variant: "pantry"` or auto-activates inside `kitchen` as built-in appliance/oven pantry tower) |
| `desk` | `1.35 × 0.64` | `study`, `office`, `bedroom` (supports `variant: "vanity_desk"` for backlit makeup vanity + pouf stool) |
| `bookshelf` | `1.35 × 0.38` | `study`, `office`, `living` |
| `toilet` | `0.42 × 0.65` | `bathroom` |
| `vanity` | `1.05 × 0.5` | `bathroom` (includes backlit mirror) |
| `bathtub` | `1.65 × 0.78` | `bathroom` |
| `shower` | `1.0 × 1.0` | `bathroom` |
| `washer` | `0.62 × 0.62` | `laundry`, `bathroom` |
| `plant` | `0.45 × 0.45` | any (supports `variant: "cluster"` for multi-pot botanical grouping) |
| `wall_art` | `0.95 × 0.05` | any (place near a wall) |
| `floor_lamp` | `0.38 × 0.38` | `living`, `lounge`, `bedroom` |
| `shoe_cabinet` | `1.1 × 0.38` | `entry`, `hallway` |
| `balcony_set` | `1.5 × 0.7` | `balcony` |

---

## Heuristics for Parsing Blank / Unlabeled Floorplans

When the input floorplan image has **no text labels or furniture symbols**:
1. **Calibrate scale first**: Standard single interior swing doors are **`0.80–0.90 m`**, entry doors are **`0.95–1.05 m`**, and hallways are **`1.05–1.40 m`** wide. Use these structural anchors against `grid_overlay.py` grid cells to establish exact meters per pixel.
2. **Infer room roles conservatively from architectural clues**:
   - Largest connected sunlit area near entry or main curtain windows → **`living` / `dining`**.
   - Compact room (`4–10 m²`) adjacent to dining/entry, often near plumbing stack → **`kitchen`**.
   - Small windowless or high-window interior rooms (`3–7 m²`) clustered along a wet wall → **`bathroom`** / **`laundry`** / **`closet`**.
   - Enclosed quiet rooms (`9–20 m²`) with exterior windows off a hallway; largest with attached private bath → **`master_bedroom`**, others → **`bedroom`** or **`study`**.
   - Narrow long semi-enclosed edge zone along exterior glazing → **`balcony`**.
3. **Clearance check**: Keep furniture centers at least `0.55 m` clear of all door openings and allow at least `0.75 m` walking clearance in front of beds, counters, and sofas. Set `"inferred": true` on rooms whose function was inferred from blank geometry.
