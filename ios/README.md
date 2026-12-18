# 薪时钟 · iOS 灵动岛原型

独立的 SwiftUI App + Live Activity（锁屏 / Dynamic Island）。

## 要求

- macOS + Xcode 15+
- iPhone **真机** 体验最完整（灵动岛需 iPhone 14 Pro 及以上）

## 生成工程并打开

```bash
cd ios
xcodegen generate
open SalaryClock.xcodeproj
```

## 行为

- **金额**：默认月薪 `2000`（与桌面一致），可在设置修改
- **退出打码**：退到主屏/后台后整数位自动变 `****`
- **实时更新**：退出后靠静音后台保活，每秒 `activity.update` 推到灵动岛  
  （系统不会在 Island 里替你跑计薪代码；`TimelineView` 对 Dynamic Island 无效）
- 进度条使用系统 `ProgressView(timerInterval:)`，即使短暂断更也会继续走

## 试用步骤

1. Xcode 选真机 → Run  
2. 点 **「开始搬砖」**  
3. 回主屏看灵动岛：应显示 `****.xx`，且小数位持续跳动  
4. 若停住：系统设置 → 薪时钟 → 打开实时活动 / 允许频繁更新；并避免手动杀掉 App
