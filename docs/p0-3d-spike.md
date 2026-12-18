# P0：桌宠 3D 渲染 Spike 结论

日期：2026-12-09
结论：**Go** —— 透明窗 + WebGL 主链路成立，可以按 three.js + glTF 方案进入 P1。

## 环境

- macOS，Apple Silicon（arm64），内置屏 Retina @2x
- Tauri 2.13 + WKWebView
- three.js 0.187.0
- 占位角色：程序化生成的橙色仓鼠（C+ 外观，真骨骼层级 + AnimationMixer），不是最终美术

![透明合成效果：左浅色背景、右深色背景](p0-pet-alpha.png)

同一张 512×512 canvas 分别叠在浅色与深色背景上：边缘没有黑边、没有白底，说明 `alpha` 合成链路可用。图为 C+ 外观版本（顶点色 + clearcoat，仍然没有使用贴图）。

## 实测指标

| 指标 | 数值 | 说明 |
|---|---|---|
| rAF 频率 | 60.0 Hz | 非激活窗口也未被节流 |
| 渲染帧率 | 30 fps | 主动限帧（32ms 阈值） |
| 单帧渲染耗时 | 0.27–0.56 ms | `performance.now()` 包住 `renderer.render` |
| Draw calls | 51 | 占位模型未合批 |
| 三角面 | 42,986 | 球体段数偏高，真模型目标 8k–20k |
| Canvas | 512×512 | 256 逻辑 × dpr 2 |
| 角落 alpha | `[0,0,0,0]` | 画布透明生效 |
| 中心 alpha | 不透明（示例 `[254,184,184,255]`） | 角色像素不透明 |
| IPC 往返 | 0.22 ms/次 | `invoke('ping')` × 50，拖拽预算 16.7ms |
| GPU | Apple GPU | `WEBGL_debug_renderer_info` |
| pet chunk | 608 KB（gzip 156 KB） | three.js 只在 pet 入口，主站 90.42 KB 未变 |

## 七项验收

| # | 项 | 结果 | 依据 |
|---|---|---|---|
| 1 | 透明窗 WebGL 合成 | ✅ 通过 | 截图叠加无黑底/黑边；canvas 角落 alpha=0 |
| 2 | Retina 缩放 | ✅ 通过 | dpr=2，512×512，边缘干净 |
| 3 | 窗口层级 | ✅ 通过 | 普通层被前台全屏应用（钉钉）完全覆盖；置顶后浮于所有窗口之上 |
| 4 | 拖拽 | ⚠️ 代码就绪，待人工手感 | IPC 0.22ms/次，60fps 预算充足；未做真实按住拖动 |
| 5 | 气泡 | ✅ 显示通过，穿透待人工 | 位置跟随、样式正常；窗口创建时已 `set_ignore_cursor_events(true)` |
| 6 | 功耗 | ⚠️ 未测 | 本机沙箱禁用 `ps`/`top`/`powermetrics`；渲染耗时 0.27ms，预期低 |
| 7 | Intel Mac | ⚠️ 未测 | 仅有 Apple GPU 可用 |

## 踩到的坑

1. **帧率上限阈值写 33.3ms 会掉到 21fps**
   在 60Hz 下 `now - lastDraw < 1000/30` 会因浮点抖动每两帧跳一次，实测 21fps。改成 32ms 后稳定 30fps。后续限帧一律用 `32`。

2. **普通层会被前台应用盖住**
   这是"桌面层"设计的预期行为，不是 bug。但验证时需要临时置顶才能截图；生产环境由托盘"桌宠置顶"控制。若用户期望"始终可见"，默认层级需要重新讨论。

3. **多显示器下窗口会跟着 Space 走**
   初始定位改用 `primary_monitor()`；`set_always_on_top` / collection behavior 变化时窗口可能被重新归到当前 Space。多显示器 + Mission Control 仍需人工验收。

4. **本机沙箱导致 WebKit 存储目录写失败**
   运行日志里大量 `could not create directory .../Library/WebKit/...`，是 agent 沙箱限制，不是应用缺陷。因此本次 `localStorage` 持久化未验证，需要在正常终端里复测。

5. **气泡自动隐藏要用代数号防串**
   连续点击时旧定时器不能关掉新气泡，已用 `BUBBLE_GEN` 自增处理。

6. **完全被遮挡时 WKWebView 会暂停页面**
   宠物被全屏应用完全盖住后 `document.visibilityState` 变为 `hidden`，rAF 和 WebGL 渲染停止，此时抓 canvas 只能得到空图。对桌宠来说这反而是省电行为，但产品上要注意：宠物被盖住时是"冻结"的，重新露出后要按当前时间重新计算状态（P1 在 `visibilitychange` 里重置计时器）。

## C+ 外观升级（P0 之后）

参考图里的 C 方案（程序化几何体 + 光泽材质）已经落地：

- 橙色身体 + 奶油色面部，头部用**顶点色渐变**实现双色，没有接缝、没有贴图
- `MeshPhysicalMaterial` + clearcoat 做玩具漆面，接触阴影仍是 `ShadowMaterial`
- 大眼双高光、腮红、粉耳朵/脚、双手捧一颗挤出几何体的爱心
- 仍是 30fps、0.27–0.56ms/帧，512×512 @2x

这套形象可以直接作为模型到位前的可玩版本，也是模型延期时的兜底。

## 未验证 / P1 必做

- [ ] 真实按住拖拽手感（JS 移窗 vs 原生 `startDragging`）
- [ ] 气泡区域的点击穿透（人工点一下气泡所在位置的桌面图标）
- [ ] Activity Monitor 能耗 / 电池续航
- [ ] Intel Mac 帧率（必要时加质量分档）
- [ ] Mission Control、全屏应用、Stage Manager、多显示器
- [ ] 真 GLB 的蒙皮 + morph 目标（本 spike 用骨骼挂网格，未验证 SkinnedMesh）
- [ ] WebGL context lost 恢复（切显卡 / 休眠唤醒）

## 当前实现

- `pet.html` / `src/pet/main.ts`：3D 场景、拖拽、气泡、自检上报
- `src/pet/scene.ts`：程序化占位角色（可整体替换为 GLTF 加载）
- `pet-bubble.html` / `src/pet/bubble.ts`：点击穿透气泡窗
- `src-tauri/src/lib.rs`：`pet` + `pet-bubble` 窗口、`pet_move_to`、`show_bubble`、`pet_set_level`、托盘"显示/隐藏桌宠"
- `src-tauri/capabilities/default.json`：`windows` 增加 `pet` / `pet-bubble`

## 临时调试设施（P1 删除）

- `src/pet/main.ts` 的 `import.meta.env.DEV` 块：启动 5s 后打印指标、8s 后把 canvas 写成 `/tmp/p0-pet.b64`，并自动弹一次气泡。
- Rust 侧 `report_metrics` / `pet_snapshot` 仅用于本次采集。
