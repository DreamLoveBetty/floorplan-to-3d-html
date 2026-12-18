# Floorplan to 3D HTML Skill

**English** · [简体中文](README.zh-CN.md)

`floorplan-to-3d-html` is a reusable Agent Skill (compatible with **Google Antigravity**, **Claude Code**, and **Codex**) that parses any 2D blank or CAD floorplan image into structured spatial geometry and compiles it into **one 100% offline, double-click-ready interactive 3D architectural cutaway HTML file**.

The generated HTML strictly uses **HTML5 + Three.js (inlined offline bundle) + Vanilla JavaScript + Canvas 2D** — zero external CDNs, zero frameworks, zero `.glb` or texture files to host. Copy the single `.html` file to anyone and open it directly via `file://` with identical visuals.

![Urban Minimalist 3D Cutaway Overview](assets/previews/urban-minimalist-overview.png)

## Core Features

- **100% Offline Single-File Deliverable**: Bundles a tree-shaken Three.js runtime (`assets/vendor/three-bundle.min.js`), procedural Canvas 2D PBR maps, and Base64 reference floorplan inside one standalone `.html` file (`externalUrlCount: 0`). Optional `--cdn` mode is also available for online hosting.
- **Interactive 360° Exploration & Room Zoom**: Smooth 360° orbit camera; click any 3D room floor, 2D Canvas minimap zone, or sidebar directory card to fly-zoom and lock onto that room (`← 返回全景` / `Esc` to return). Includes **Low-Cut Cutaway (`低墙剖切`)**, **2D Top Orthographic View**, and animated **Utility Layers** (`Water`, `Daylight`, `Electricity`, `AC`, `Furniture`, `Labels`).
- **Resizable Side-by-Side Compare (`并排对比`)**: Split-screen viewer placing the embedded original reference floorplan (wheel zoom & drag pan) or a live camera-synced interactive 2D CAD blueprint right beside the 3D cutaway.
- **100% Offline 2K PNG & 2-Page A4 PDF Export (`导出 PNG` / `导出 PDF`)**: Built-in zero-dependency exporters working directly over `file://` — one click downloads a supersampled `2560×1440` studio 3D render PNG (preserving active angle, style, and day/night lighting) or a spec-compliant 2-page A4 landscape architectural PDF booklet (Sheet A-01: 3D view + 2D vector blueprint + architectural metrics; Sheet A-02: original reference floorplan + full room area & furniture schedule table).
- **Extensible Architectural Style System**:
  - **Urban Minimalist (`都市简约`, default)**: Warm alabaster studio shell, natural European oak & 45° herringbone parquet, honed travertine & Calacatta marble, wall-to-floor ambient occlusion, warm recessed baseboard & island perimeter LED floor washes, 3D sinusoidal pleated drapery & sheer curtains, backlit stone/fluted-walnut media & headboard walls, two-tone illuminated wardrobes, kitchen appliance pantry towers, master vanity desks, complete dining tableware, and spa bathroom fixtures.
  - **Modern Industrial (`现代工业`)**: Cool architectural concrete-gray studio backdrop, dark graphite cutaway wall caps, board-formed exposed concrete interior walls (with formwork panel seams & tie-bolt holes), deep smoked walnut plank flooring paired with honed concrete wet-zone slabs, bare black-steel industrial casement windows with recessed floor trench grilles, matte anthracite wardrobes, concrete counters with black ceiling track spotlights, suspended black linear LED dining bar pendant, welded black steel wireframe coffee table, charcoal linen bedding & sofa, and matte-black bath hardware.
  - **Modern Slate (`经典现代`)**: Deep slate architectural shell with cool-toned evening lighting and geometric navy woven rugs.
  - Supports live **Day / Night** switching and **Morning / Afternoon / Evening** 3-point studio lighting presets.
- **Full Courtyard Landscape & High-Detail 1:1 Botanicals**: Automatically models full surrounding `courtyard` / `garden` grounds (`grass_lawn`, `stone_paver`, `gravel_zen`, `water_pond`), low stone-capped perimeter `garden_wall`s (including angled site boundaries), `stepping_stones` walkways, and `garden_rocks`. Renders multi-branch tapered trunks with a 4-quadrant procedural alpha-tested botanical leaf atlas (replacing blocky primitive blobs) for `tree`s, `shrub`s, and `plant`s scaled 1:1 to their exact crown diameter on the 2D plan (tall canopies auto-hide in Low-Cut mode for unobstructed indoor inspection).
- **Native Smooth Curved Walls, Organic Architecture & Strict BIM Auditing**: Supports exact 3-point circular arcs (`wall.via`) and centripetal Catmull-Rom splines (`wall.curve`) rendered as continuous smooth-shaded curved wall ribbons with analytic per-vertex normals and automatic zero-gap room-polygon edge expansion, alongside flush L/T/X BIM wall joinery with zero 90° inward corner notches or Z-fighting. Recognizes organic and composite architectural furniture (`conversation_pit` sunken amphitheater lounges, `kitchen_counter` `curved_corner`, `column`, `staircase_u`, `elevator`, `dining_island`, `sofa_l`, `pantry`, `vanity_desk`, `end_table`, `cluster` planters) and validates geometry/clearances via `--strict`.

| Dining Island & Kitchen Detail | Low-Cut Section & Side-by-Side Compare |
| :---: | :---: |
| ![Dining Island and Kitchen Detail](assets/previews/dining-kitchen-detail.png) | ![Side-by-Side Compare and Low-Cut Mode](assets/previews/side-by-side-compare.png) |

## Workflow

```mermaid
flowchart LR
    A["2D Blank / CAD Floorplan Image"] --> B["1. Grid Calibration\n(scripts/grid_overlay.py)"]
    B --> C["2. Spatial Parsing\n(floorplan.json)"]
    C --> D["3. Strict Validation & Compile\n(scripts/build_floorplan_html.mjs --strict)"]
    D --> E["4. 100% Offline Single-File\nInteractive 3D HTML"]
```

## Installation

Clone this repository directly into your agent's skills directory:

- **Google Antigravity**:
  ```bash
  git clone https://github.com/DreamLoveBetty/floorplan-to-3d-html.git ~/.gemini/config/skills/floorplan-to-3d-html
  ```
- **Claude Code**:
  ```bash
  git clone https://github.com/DreamLoveBetty/floorplan-to-3d-html.git ~/.claude/skills/floorplan-to-3d-html
  ```
- **Codex**:
  ```bash
  git clone https://github.com/DreamLoveBetty/floorplan-to-3d-html.git ~/.codex/skills/floorplan-to-3d-html
  ```

### Runtime Prerequisites

- **Node.js 18+** (for `scripts/build_floorplan_html.mjs`, zero npm dependencies required)
- **Python 3 + Pillow** (optional, for `scripts/grid_overlay.py` coordinate grid overlay)

## Usage

### 1. Ask Your Agent Directly

Attach a blank or CAD floorplan image and prompt:

> Parse this floorplan using `floorplan-to-3d-html` and generate an offline interactive 3D HTML page.

### 2. CLI Commands

Overlay a calibrated square coordinate grid on the source floorplan image:

```bash
python3 scripts/grid_overlay.py \
  path/to/floorplan.png \
  work/plan_grid.png \
  --major-cols 12 --unit-label m
```

Compile and strictly audit `floorplan.json` into a 100% offline single-file HTML viewer:

```bash
node scripts/build_floorplan_html.mjs \
  --input references/sample_apartment.json \
  --reference-image path/to/floorplan.png \
  --style urban-minimalist \
  --output dist/apartment-3d.html \
  --strict
```

| Flag | Description |
| :--- | :--- |
| `--input`, `-i` | Path to structured `floorplan.json` (see [references/schema.md](references/schema.md)). |
| `--output`, `-o` | Output path for the standalone `.html` file. |
| `--reference-image`, `-r` | Optional source floorplan image embedded as Base64 for Side-by-Side Compare mode. |
| `--style`, `-s` | Initial aesthetic preset (`urban-minimalist` / `都市简约` default, `modern-industrial` / `现代工业`, or `modern-slate` / `经典现代`). |
| `--strict` | Fail with non-zero exit code if any overlap, boundary, opening, or door-clearance warnings exist. |
| `--cdn` | Optional smaller online ESM build via jsDelivr instead of the default 100% offline bundle. |

## Adding Custom Aesthetic Styles

The viewer ships with a modular style registry so new interior styles (e.g., Wabi-Sabi Oak, French Cream, Industrial Concrete) can be added in 3 steps:

1. Add a preset entry to `STYLE_PRESETS` in [assets/viewer_template.html](assets/viewer_template.html) (`id`, `name`, `defaultTheme`, `features`, `roomPalette`, `textures`, `furnColors`, `themes`, `lighting`).
2. Optionally add matching glassmorphic HUD CSS tokens under `body[data-style="<id>"][data-theme="day|night"]` in [assets/viewer_template.html](assets/viewer_template.html).
3. Register CLI/alias mappings in `normalizeStyleId` inside [scripts/build_floorplan_html.mjs](scripts/build_floorplan_html.mjs).

## Repository Layout

```text
floorplan-to-3d-html/
├── SKILL.md                          # Agent skill instructions & workflow
├── README.md                         # English documentation
├── README.zh-CN.md                   # Simplified Chinese documentation
├── LICENSE                           # MIT License
├── .gitignore
├── agents/
│   └── openai.yaml                   # Agent interface metadata
├── assets/
│   ├── viewer_template.html          # Pure HTML5 + Three.js + Canvas 2D viewer engine
│   ├── vendor/
│   │   └── three-bundle.min.js       # Bundled offline Three.js r172 runtime
│   └── previews/                     # Showcase screenshots
├── references/
│   ├── schema.md                     # floorplan.json schema & blank-plan heuristics
│   └── sample_apartment.json         # Reference multi-room floorplan blueprint
└── scripts/
    ├── grid_overlay.py               # Square metric calibration grid generator
    └── build_floorplan_html.mjs      # Strict validator & single-file HTML compiler
```

## License

Released under the [MIT License](LICENSE).
