# 3D 宠物模型规格（交付给建模方 / AI 生成用）

目标：达到参考图的绒感、幼态比例和表情表现力。程序化几何体到不了这个级别，正式版本必须使用带骨骼和动画的 GLB。

## 一、资产硬性规格

| 项 | 要求 |
|---|---|
| 格式 | `.glb`（glTF 2.0 二进制），内嵌贴图 |
| 坐标系 | Y-up，脚底在原点 `(0,0,0)`，面朝 +Z |
| 单位 | 1 单位 = 1 米，整体高度约 0.9–1.2 |
| 面数 | 8,000–20,000 三角面 |
| 骨骼 | ≤ 60 根，必须按下方命名 |
| 材质 | 1 个材质槽，PBR（basecolor / roughness / normal / AO） |
| 贴图 | 一张 2K 图集，最多 4 张通道图 |
| 文件大小 | GLB ≤ 8 MB |
| 动画 | 24fps，见下方清单，`Idle` 首尾帧一致 |

## 二、骨骼命名（不可改）

```
Root
└─ Hips
   ├─ Spine
   │  └─ Chest
   │     ├─ Neck
   │     │  └─ Head
   │     │     ├─ Ear.L
   │     │     ├─ Ear.R
   │     │     ├─ Cheek.L
   │     │     └─ Cheek.R
   │     ├─ Arm.L → Hand.L
   │     └─ Arm.R → Hand.R
   ├─ Leg.L → Foot.L
   └─ Leg.R → Foot.R
```

装备挂点（插槽）直接复用骨骼名：`Head`（帽子）、`Neck`（围巾）、`Chest`（背包/翅膀）、`Hand.R`（手持物）。

## 三、动画清单

| 动画 | 类型 | 说明 |
|---|---|---|
| `Idle` | 循环 | 呼吸 + 轻微重心变化，首尾帧一致 |
| `Work` | 循环 | 敲键盘/忙碌，配合工资时钟工作状态 |
| `Sleep` | 循环 | 蜷缩、闭眼、缓慢呼吸 |
| `PetReact` | 单次 | 被摸头，眯眼 + 蹭手 |
| `Eat` | 循环 | 双手捧食物、咀嚼 |
| `Happy` | 单次 | 开心跳一下 |
| `Jump` | 单次 | 被点击时弹跳 |
| `Drag` | 循环 | 被拎起，四肢下垂 |
| `Drop` | 单次 | 落地缓冲 |
| `LevelUp` | 单次 | 升级庆祝 |

叠加层（可以合进 `Idle`，也可以单独提供）：眨眼（morph 或眼骨）、左右看（头/眼骨）、耳朵抖动。

## 四、AI 生成提示词

Meshy / Tripo / Rodin 通用：

```
cute chubby hamster, soft plush fur, big glossy black eyes, tiny pink nose,
cream face and belly, warm orange fur on head and back, A-pose, standing,
closed mouth, neutral expression, full body, no props, no clothing,
clean silhouette, soft studio lighting, white background, high detail
```

负向：

```
realistic mouse, rat, sharp teeth, open mouth, long tail, extra limbs,
merged fingers, low poly, blurry, text, watermark, multiple views
```

生成后必须进 Blender：重拓扑 → UV → 烘焙 → 绑骨 → 动画 → 导出。AI 直出的网格拓扑基本不能直接绑骨。

## 五、Blender 流程检查点

1. **重拓扑**：四边面为主，眼周/嘴周/肩肘/腿根留环线，左右镜像对称
2. **UV**：一张 2K 图集，不重叠
3. **烘焙**：把 AI 高模的细节烘成 normal / AO / curvature，再补 basecolor / roughness
4. **绑骨**：自动权重 + 手工修耳、脸颊、腿根；测试极端姿势不穿模
5. **动画**：24fps，`Idle` 首尾一致，`Drag` 四肢有跟随感
6. **导出**：应用所有变换，+Y up，不导出相机/灯光，Draco 或 meshopt 压缩

## 六、验收清单

- [ ] 脚底在原点，面朝 +Z
- [ ] 骨骼命名与上文完全一致
- [ ] 10 条动画齐全，名称一致
- [ ] 眨眼有 morph target 或可驱动的眼骨
- [ ] 材质只有一个，贴图不超过 2K
- [ ] GLB ≤ 8MB，三角面 ≤ 20k
- [ ] 在 three.js 里加载无报错，动画切换无跳变
- [ ] 头部、手部能挂载附件且跟随动画
- [ ] 浅色和深色背景下轮廓都清晰

## 七、交付物

1. `pet.glb`
2. 一张正面、一张 3/4 视角的渲染图（用于对照）
3. 骨骼和动画名称清单（如果和规格有出入）
4. 授权说明（商用/修改权）
