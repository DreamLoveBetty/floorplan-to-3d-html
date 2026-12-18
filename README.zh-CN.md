# Floorplan to 3D HTML Skill（平面图转 3D 单文件 HTML 技能）

[English](README.md) · **简体中文**

`floorplan-to-3d-html` 是一个可复用的 AI Agent Skill（兼容 **Google Antigravity**、**Claude Code** 与 **Codex**），可将任意一张 2D 空白平面图或建筑 CAD 户型图解析为结构化空间几何数据，并编译为**单个 100% 离线、双击即可打开的 3D 建筑剖切交互 HTML 页面**。

输出产物严格仅使用 **HTML5 + Three.js（内置离线精简运行时）+ 原生 JavaScript + Canvas 2D**，零外链、无前端框架、无外部贴图或 `.glb` 模型依赖，直接拷贝给任何人用浏览器双击 `file://` 打开即可获得完全一致的交互与渲染效果。

![都市简约 3D 剖切全景预览](assets/previews/urban-minimalist-overview.png)

## 核心特性

- **100% 离线单文件交付**：默认内联精简版 Three.js 运行时（`assets/vendor/three-bundle.min.js`）、Canvas 2D 程序化 PBR 材质贴图与 Base64 原始参考平面图，生成零外链（`externalUrlCount: 0`）的独立 `.html` 文件；同时保留可选 `--cdn` 轻量在线模式。
- **360° 自由环视与区域推进放大**：支持鼠标/触控 360° 平滑旋转缩放；点击 3D 房间地板、右上角 2D Canvas 小地图或右侧空间目录卡片即可平滑推进聚焦该区域（`← 返回全景` / `Esc` 复原）。内置 **低墙剖切**、**2D 俯视** 及可开关的 **管线图层**（`Water`、`Daylight`、`Electricity`、`AC`、`Furniture`、`Labels`）。
- **可拖拽并排对比（参考平面图 ↔ 3D 视图）**：一键开启左右分屏，左侧支持原始参考平面图无级缩放/平移，亦可切换为实时同步相机朝向、支持点击联动聚焦的 **2D 交互平面蓝图**。
- **纯离线 2K PNG 与双页 A4 建筑图册 PDF 导出（`导出 PNG` / `导出 PDF`）**：内置零依赖纯前端导出引擎（无需任何外部库，双击 `file://` 离线即用）——一键下载当前视角的 `2560×1440` 高清 3D 棚拍 PNG 效果图，或直接生成标准双页 A4 横版建筑汇报 `.pdf` 图册（图号 A-01：3D 空间剖切 + 2D 矢量平面蓝图 + 核心指标；图号 A-02：原始参考平面图 + 完整空间分区与家具配置明细表）。
- **可扩展建筑美学风格体系**：
  - **都市简约（`urban-minimalist`，默认）**：暖白建筑微水泥壳体、10 条窄幅自然橡木与细密 45° 人字拼地板、钙华/雪花白岩板、墙地接触环境光遮蔽（AO）、室内实墙与餐岛底座暖光灯带漫反射光晕、3D 正弦波形百褶垂帘与波纹纱帘、岩板格栅胡桃木背光电视/床头墙、双色透光衣柜、中厨嵌入式电器塔、主卧梳妆台镜+圆凳、全套西厨餐具与轻奢卫浴洁具。
  - **现代工业（`modern-industrial`）**：冷灰建筑混凝土棚拍底色、炭黑剖切墙顶与**清水混凝土模板墙面（带分缝与对拉螺栓孔）**、深烟熏胡桃木长条地板搭配大板哑光水泥湿区地坪、无窗帘黑钢工业平开窗与窗下地暖格栅、无烟煤哑光通顶衣柜、裸水泥橱柜台面与**黑色导轨射灯**、**黑色悬浮线型长条餐吊灯**、**黑钢镂空框架茶几**、水洗水泥灰地毯与炭黑/浅灰撞色床品及全套哑光黑卫浴五金。
  - **经典现代（`modern-slate`）**：深海石板灰外墙与冷调夜景光影，搭配几何深蓝织纹地毯。
  - 支持页面内实时切换 **日间 / 夜间模式** 及 **Morning / Afternoon / Evening** 三点棚拍光影时段。
- **完整庭院景观与高精度 1:1 等比植物引擎**：当平面图包含户外庭院与花园时，完整构建草坪（`grass_lawn`）、石材铺装（`stone_paver`）、禅意碎石（`gravel_zen`）、镜面水池（`water_pond`）、带石材压顶的低矮围墙（`garden_wall`，支持斜边/折角场地轮廓）、汀步石路（`stepping_stones`）与景观置石（`garden_rocks`）；乔木（`tree`，可选方形/圆形石材树池）、灌木/绿篱（`shrub`）与室内盆栽（`plant`）均采用多级锥形树干枝条与 4 象限程序化叶片纹理图集（告别素体块状叶片），严格按 2D 平面图树冠直径 1:1 等比建模，并在「低墙剖切」模式下自动隐藏高大树冠避免遮挡室内。
- **原生平滑弧形墙体、异形有机架构与严格 BIM 校验**：原生支持三点圆弧（`wall.via`）与 Catmull-Rom 样条曲线（`wall.curve`），以逐顶点解析法线生成连续无折痕的平滑曲面墙体并自动无缝贴合弧边房间多边形，同时内置通用 BIM 墙体连接算法消除 L/T/X 及中段丁字节点处的 90° 内凹缺角与重叠闪烁；完整支持鹦鹉螺/圆形剧场下沉式会客区（`conversation_pit`）、弧形转角橱柜（`kitchen_counter` `curved_corner`）、独立圆柱（`column`）、U 型楼梯（`staircase_u`）、电梯（`elevator`）、一体式餐岛桌（`dining_island`）、L 型转角沙发（`sofa_l`）及多种家具变体（`pantry` / `vanity_desk` / `end_table` / `cluster`），并通过 `--strict` 校验房间重叠、越界与挡门问题。

| 餐厨一体化岛台与内景细节 | 低墙剖切与原图并排对比 |
| :---: | :---: |
| ![餐厨岛台细节](assets/previews/dining-kitchen-detail.png) | ![并排对比与低墙剖切](assets/previews/side-by-side-compare.png) |

## 工作流程

```mermaid
flowchart LR
    A["输入 2D 空白 / CAD 平面图"] --> B["1. 网格尺度标定\n(scripts/grid_overlay.py)"]
    B --> C["2. 空间拓扑解析\n(floorplan.json)"]
    C --> D["3. 严格校验与编译\n(scripts/build_floorplan_html.mjs --strict)"]
    D --> E["4. 100% 离线单文件\n3D 交互 HTML"]
```

## 安装方式

将本仓库直接克隆至对应智能体的全局技能目录即可生效：

- **Google Antigravity**：
  ```bash
  git clone https://github.com/DreamLoveBetty/floorplan-to-3d-html.git ~/.gemini/config/skills/floorplan-to-3d-html
  ```
- **Claude Code**：
  ```bash
  git clone https://github.com/DreamLoveBetty/floorplan-to-3d-html.git ~/.claude/skills/floorplan-to-3d-html
  ```
- **Codex**：
  ```bash
  git clone https://github.com/DreamLoveBetty/floorplan-to-3d-html.git ~/.codex/skills/floorplan-to-3d-html
  ```

### 环境要求

- **Node.js 18+**（用于运行 `scripts/build_floorplan_html.mjs`，零 npm 第三方依赖）
- **Python 3 + Pillow**（可选，用于 `scripts/grid_overlay.py` 叠加等比坐标标定网格）

## 使用方式

### 1. 对话直接调用

上传一张空白或带家具图例的 2D 平面图，直接向智能体发送：

> 使用 `floorplan-to-3d-html` 解析这张平面图，生成 100% 离线可双击打开的 3D 交互 HTML 页面。

### 2. 命令行脚本

为原图叠加等比正方形坐标校准网格：

```bash
python3 scripts/grid_overlay.py \
  path/to/floorplan.png \
  work/plan_grid.png \
  --major-cols 12 --unit-label m
```

校验 `floorplan.json` 并编译生成 100% 离线单文件 HTML：

```bash
node scripts/build_floorplan_html.mjs \
  --input references/sample_apartment.json \
  --reference-image path/to/floorplan.png \
  --style urban-minimalist \
  --output dist/apartment-3d.html \
  --strict
```

| 参数 | 说明 |
| :--- | :--- |
| `--input`, `-i` | 结构化 `floorplan.json` 蓝图路径（字段规范见 [references/schema.md](references/schema.md)）。 |
| `--output`, `-o` | 输出的独立单文件 `.html` 路径。 |
| `--reference-image`, `-r` | 可选原始平面图路径，编译时转为 Base64 内嵌供「并排对比」使用。 |
| `--style`, `-s` | 初始美学风格（默认 `urban-minimalist` / `都市简约`，亦可选 `modern-industrial` / `现代工业` 或 `modern-slate` / `经典现代`）。 |
| `--strict` | 存在房间重叠、越界、开洞超墙长或家具挡门警告时以非零退出码终止。 |
| `--cdn` | 可选轻量联网 ESM 模式（默认不传即生成 100% 离线单文件）。 |

## 扩展自定义美学风格

渲染模板内置模块化风格注册表，新增「侘寂原木」「法式奶油」「工业风」等风格仅需 3 步：

1. 在 [assets/viewer_template.html](assets/viewer_template.html) 的 `STYLE_PRESETS` 中新增风格配置对象（`id`、`name`、`defaultTheme`、`features`、`roomPalette`、`textures`、`furnColors`、`themes`、`lighting`）。
2. 在 [assets/viewer_template.html](assets/viewer_template.html) 的 `<style>` 中可选补充 `body[data-style="<id>"][data-theme="day|night"]` 对应的 HUD 玻璃拟态色彩变量。
3. 在 [scripts/build_floorplan_html.mjs](scripts/build_floorplan_html.mjs) 的 `normalizeStyleId` 中添加中英文别名映射。

## 仓库目录结构

```text
floorplan-to-3d-html/
├── SKILL.md                          # Skill 核心工作流与约束规范
├── README.md                         # 英文说明文档
├── README.zh-CN.md                   # 中文说明文档
├── LICENSE                           # MIT 开源协议
├── .gitignore
├── agents/
│   └── openai.yaml                   # Agent 界面元数据
├── assets/
│   ├── viewer_template.html          # 纯 HTML5 + Three.js + Canvas 2D 核心渲染模板
│   ├── vendor/
│   │   └── three-bundle.min.js       # 内置离线 Three.js r172 精简运行时
│   └── previews/                     # 效果预览截图
├── references/
│   ├── schema.md                     # floorplan.json 规范与空白图推演启发式规则
│   └── sample_apartment.json         # 多居室参考蓝图样例
└── scripts/
    ├── grid_overlay.py               # 等比正方形标定网格生成脚本
    └── build_floorplan_html.mjs      # 严格几何校验与单文件 HTML 编译器
```

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
