---
name: floorplan-to-3d-html
description: >-
  将用户上传的空白平面图、2D 户型图或建筑草图解析为结构化空间布局，并默认编译生成一个 100% 离线、可双击打开、支持日夜模式切换、参考平面图与 3D 并排对比、360° 旋转及点击任意区域放大聚焦的单文件 3D 交互 HTML 页面（严格仅使用 HTML5 + Three.js + JavaScript + Canvas 2D）。当用户提供平面图/户型图并希望理解空间结构、生成可分发单文件 3D 剖切模型网页、制作可旋转放大的交互展示时激活此技能。
---

# 平面图解析转 3D 单文件 HTML 技能 (`floorplan-to-3d-html`)

把任意一张 2D 空白平面图（或带标注户型图）转化为**100% 离线可双击打开的建筑级单文件交互 3D 剖切 HTML 页面**。输出页面严格且仅依赖 **HTML5 + Three.js + 原生 JavaScript + Canvas 2D**，默认已内置精简版 Three.js 运行时、Canvas 2D 程序化纹理与 Base64 参考平面图，零外链、无框架、无后端、无 `.glb`/外部贴图依赖，拷贝给任何用户直接用浏览器双击 `file://` 打开即可 360° 环视并点击任意功能区推进放大。

## 硬性技术边界

1. **严格零外链单文件技术栈**：最终产物默认必须是 100% 离线自包含的单个 `.html` 文件（仅使用 HTML5、CSS3、内置 Three.js 运行时、Vanilla JavaScript 与 Canvas 2D 程序化纹理/小地图）。严禁引入 React/Vue/Tailwind 或拆分出外部 `.js`/`.css`/`.glb`/图片依赖；仅当用户显式要求更小体积且仅用于联网环境时，才附加 `--cdn` 开关改走 CDN ESM 模式。
2. **坐标零镜像铁律**：平面图图像从左到右为 `+X`，从上到下为 `+Z`（对应 Three.js 俯视平面），竖直向上为 `+Y`。编写中间蓝图 `floorplan.json` 时直接写入网格 `(x, z)` 坐标，**绝不手动对 Z 取反**（渲染模板内部已完成 `Shape` 投影映射）。
3. **如实标注推测信息**：当输入为空白无文字平面图时，必须依据建筑尺度与动线线索推断房间功能并在 `notes` 及 `inferred: true` 中如实声明「基于空间尺度与采光推断」，不得将猜测伪装为原图自带文字。
4. **目视+校验双过关**：禁止直接靠肉眼估算写死坐标，必须先叠加校准网格读图，并在编译阶段通过 `--strict` 零警告校验后再做浏览器实机截图核验。

---

## 四步执行工作流

### 第一步：网格标定与视觉解析 (`scripts/grid_overlay.py`)

先用本技能自带的等比正方形网格工具为原图叠加坐标网格与边距刻度，防止宽高比误读与坐标漂移：

```bash
python3 <skill-dir>/scripts/grid_overlay.py \
  <输入平面图路径> \
  <工作目录>/plan_grid.png \
  --major-cols 12 --unit-label m
```

然后用 `read_file` 查看生成的 `plan_grid.png` 与原图，完成以下空间拆解：
1. **尺度锚定**：找出标准室内单开门（约 `0.85–0.90 m`）、入户大门（约 `0.95–1.05 m`）或常规走道宽度（`1.05–1.35 m`），据此校准网格单元对应的真实米制比例（若原图自带尺寸标注，直接按尺寸换算并覆盖 `pixelsPerUnit` 比例）。
2. **分区与共边拓扑**：把平面图拆分为互不重叠的 `rooms[]` 多边形。相邻房间必须共享完全一致的边界顶点 `[x, z]`；开放式客餐厨若无实体隔墙，保持房间接壤但不强加实墙。
3. **墙体与开口识别**：记录每段外墙（`exterior`）和内墙（`interior`）起止坐标，识别窗洞（`window`）、单开门（`door`）、双开门（`double_door`）、推拉门（`sliding_door`）与门洞拱门（`archway`）沿墙起点 `offset` 与宽度 `width`。
4. **空白平面图功能推演**：若原图无任何文字与家具图例，遵循 [references/schema.md](references/schema.md) 中的建筑启发式规则推断各区角色（如：靠近水暖湿区且面积紧凑无窗→卫浴/家政；南/西向大开间带大窗→客厅；主套间带独卫→主卧），并为每个分区配置符合动线且不挡门的现代家具。

### 第二步：构建结构化蓝图 `floorplan.json`

参考 [references/schema.md](references/schema.md) 与内置样例 [references/sample_apartment.json](references/sample_apartment.json)，将解析结果保存为 `<工作目录>/floorplan.json`。检查要点：
- **所有房间闭合且无重叠**，共有边界顶点误差 `< 0.04 m`。
   - **CAD 复合家具与图例精准识别铁律**：
     - **一体化餐岛桌（`dining_island`）**：当原图餐桌紧贴/穿插衔接导台/岛台且导台台面上绘有绿植或水槽时，必须合并为单个 `dining_island` 建模，严禁拆分成两张断开的桌子、严禁把台面绿植放到地板缝里、严禁无中生有添画原图不存在的吧凳（`stools: 0`）。
     - **转角沙发与 L 型橱柜**：L 型沙发必须根据原图贵妃位左右方向选用单个无缝 `sofa_l`（`chaiseSide: "left" | "right"`），不得用两张沙发硬拼；L 型厨房台面按原图水槽与灶台真实所在边分别标注 `fixture: "sink"` / `"cooktop"`，避免重复生成两个水槽。
   - **所有封闭房间至少有一处门/移门/拱门连通**，不出现密封死房。
- **开洞合法性**：同一面墙上的开口按 `offset` 递增排列，且 `offset + width <= wallLength`。
- **家具避让门冲**：除 `rug` 和 `wall_art` 外，家具中心距任意门洞中心至少保持 `0.55 m` 以上净距，`rotY = 0` 表示家具正面朝向 `+Z`（屏幕下方）。

### 第三步：编译并校验单文件 HTML (`scripts/build_floorplan_html.mjs`)

运行编译器，将 `floorplan.json` 校验、坐标居中、自动补全水电暖通参考路径、内嵌 [assets/vendor/three-bundle.min.js](assets/vendor/three-bundle.min.js) 离线引擎与 Base64 参考平面图，并按指定视觉风格（默认 **都市简约 `urban-minimalist`**，亦可选 `--style modern-slate`）注入 [assets/viewer_template.html](assets/viewer_template.html)，生成 **100% 离线可双击打开** 的单文件 `.html`（如需更轻量的线上版，可额外附加 `--cdn`）：

```bash
node <skill-dir>/scripts/build_floorplan_html.mjs \
  --input <工作目录>/floorplan.json \
  --reference-image <输入平面图路径> \
  --style urban-minimalist \
  --output <输出路径>/<项目名>-3d.html \
  --strict
```

查看标准输出 JSON 审计报告：
- 确认 `"runtimeMode": "offline"`、`"style": "urban-minimalist"` 且 `"externalUrlCount": 0`（不发任何外网请求，支持 `file://` 直接打开）。
- 若 `--strict` 报错或 `warnings` 非空（例如房间重叠、家具越界、开洞超墙长、家具阻挡门洞），**必须先修改 `floorplan.json` 消除全部警告后再重编**，直到 `warnings: []` 且退出码为 `0`。

---

## 内置美学风格体系与扩展规范

本技能内置模块化风格注册架构，页面顶部 HUD 栏及编译参数 `--style` / `meta.style` 均支持无缝切换：
1. **都市简约 (`urban-minimalist`，默认)**：暖灰米白建筑微水泥剖切壳体与亚光浅杏阴影工作室背景、温润天然橡木长条/加密人字拼地板、暖灰钙华大理石与雪花白岩板台面、杂色粗纺圈绒地毯；建筑细节包含墙地接触环境光遮蔽（AO）、室内实墙与餐岛底座**暗藏线性暖光灯带与地面漫反射光晕**、墙面精细分缝造型、极简无宽框内门、客厅/卧室景观窗与阳台移门**3D 波形百褶垂帘与波纹透光纱帘**、实墙电视/床头**岩板格栅胡桃木背光护墙与双侧床头吊灯**、中厨嵌装高柜电器塔、主卧梳妆台镜+圆凳、厨房吊架烟机电磁灶、全套西厨餐具与雕塑多株绿植。默认以柔和明亮的日间建筑棚拍光影启动。
2. **经典现代 (`modern-slate`)**：深海石板灰外墙与冷色调夜景主导建筑美学，保留冷调卡拉拉大理石与几何深蓝织纹地毯，适合偏爱科技感夜览的场景。

*(注：`furniture[]` 支持可选 `"variant"` 字段：`"pantry"` 餐厨电器高柜、`"vanity_desk"` 梳妆台、`"end_table"` 客厅角几台灯、`"cluster"` 组合植栽。)*

### 扩展新美学风格（Adding Future Styles）
如需继续新增其他室内设计风格（如「侘寂原木」「法式轻奢」「工业水泥」），只需按以下 3 处结构化扩展，即可自动纳入 CLI 参数与页面顶部风格切换条：
1. 在 [assets/viewer_template.html](assets/viewer_template.html) 的 `STYLE_PRESETS` 对象中新增风格条目（配置 `id`、`name`、`defaultTheme`、`features`、`roomPalette`、`textures`、`furnColors`、`themes` 与 `lighting`）。
2. 在 [assets/viewer_template.html](assets/viewer_template.html) 的 `<style>` 中可选补充 `body[data-style="<id>"][data-theme="day|night"]` 对应的玻璃拟态 HUD 色彩变量。
3. 在 [scripts/build_floorplan_html.mjs](scripts/build_floorplan_html.mjs) 的 `normalizeStyleId` 中补齐中英文风格别名映射。

### 第四步：浏览器实机与交互验收

在当前工作区（无工作区时保存在 `~/.gemini/antigravity/scratch/<项目名>-3d/`）完成编译后，起临时本地静态服务器并用浏览器核验最终 `.html`：
1. **零报错渲染**：`window.__FLOORPLAN_APP__` 存在，WebGL 绘制调用正常，控制台无报错。
2. **核心交互验证**：
   - 拖拽画布完成 360° 自由旋转，视角顺滑且建筑质感到位：全墙体（内墙+外墙）L/T/X 节点及中段丁字节点自动齐平收口（无 90° 内凹缺角与重叠闪烁）、外墙内外双面区分材质、踢脚线自动包角、门口带过门收边压条、地面按真实米制尺度映射、衣柜与家具采用无地板缝连续木饰面与织物 `sheen`；默认「都市简约」风格下确认窗帘不挡采光窗、背景板只附着于实墙且低墙剖切时高构件干净隐藏。
   - 点击 3D 房间地板、右上角 2D Canvas 平面小地图或右侧目录栏，均能平滑推进放大并居中锁定该区域，界面显示 `← 返回全景` 浮动条，右侧更新当前房间尺寸、面积与家具清单；按 `Esc` 或点击空白背景顺畅退回全景。
   - 切换顶部 `都市简约 / 经典现代` 风格按钮、`🌙 夜间 / ☀️ 日间` 日夜模式与 `Evening / Morning / Afternoon` 光影、开启 `Water / Daylight / Electricity / AC` 管线图层与 `低墙剖切`，确认表现正常且文字对比度清晰。
   - 点击底部或左侧栏的 `并排对比`，确认左侧「参考平面图」缩放/平移与「2D 交互平面」联动点击聚焦右侧 3D 均正常运行。
3. **空间保真复核**：将浏览器渲染的 3D 俯视/3/4 视角与原平面图对比，确认左右/上下方位未镜像、房间比例与门窗开口吻合；若发现偏差，修正 `floorplan.json` 重编并复验，完成后关闭临时静态服务器并向用户交付最终 `.html` 文件路径。

---

## 常见失效模式排查

- **平面图上下/左右颠倒**：误把 2D 像素 Y 取负写入 `floorplan.json`，或直接绕过 `build_floorplan_html.mjs` 手改 Three.js `Shape`。坚持直接录入原图 `(x, z)` 正向坐标。
- **空白图过度脑补**：强行塞入原图没有的隔墙或多余房间。优先忠实还原可见外轮廓与墙体，仅在无标识隔间内做合理功能标记。
- **家具插穿墙体或堵住门**：在窄房间放入默认过宽的沙发/床导致越界。通过家具字段显式覆盖 `width` / `depth` 并跑 `--strict` 校验。
- **误用在线 `--cdn` 模式导致内网/离线打不开**：默认不传 `--cdn` 即可生成 100% 离线单文件（内置 [three-bundle.min.js](assets/vendor/three-bundle.min.js)，普通 `<script>` 加载，无 `importmap` 与 `file://` CORS 限制）；仅在明确部署在线站点且追求更小体积时使用 `--cdn`。

## 资源索引

- 网格校准脚本：[scripts/grid_overlay.py](scripts/grid_overlay.py)
- 单文件 HTML 编译器：[scripts/build_floorplan_html.mjs](scripts/build_floorplan_html.mjs)
- 离线 Three.js 运行时包：[assets/vendor/three-bundle.min.js](assets/vendor/three-bundle.min.js)
- Three.js + Canvas 2D 核心模板：[assets/viewer_template.html](assets/viewer_template.html)
- Schema 与空白图推演规范：[references/schema.md](references/schema.md)
- 多居室暗黑建筑风参考蓝图：[references/sample_apartment.json](references/sample_apartment.json)
