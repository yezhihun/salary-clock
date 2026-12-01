# 薪时钟

本地优先的实时薪时钟。把「一个月发一次」的工资，变成「每分钟都能看见」。

核心 Slogan：**你的时间，正在明码标价。**

## 下载（Mac）

到 [Releases](https://github.com/yezhihun/salary-clock/releases) 下载对应平台安装包：

| 平台 | 文件 |
|------|------|
| Mac Apple Silicon (M 系列) | `SalaryClock_*_aarch64.dmg` |
| Mac Intel | `SalaryClock_*_x64.dmg` |
| Windows x64 | `SalaryClock_*_x64-setup.exe` |

当前版本：[v0.1.0](https://github.com/yezhihun/salary-clock/releases/tag/v0.1.0)

### Mac 安装
1. 打开 DMG，把「薪时钟」拖到「应用程序」
2. **若提示「已损坏，无法打开」**（未签名包被系统拦截，不是文件坏了），打开「终端」执行：

```bash
xattr -cr /Applications/薪时钟.app
```

然后再次双击打开。

3. 若提示无法验证开发者：右键 App → 打开，或到「系统设置 → 隐私与安全性」允许
4. 关闭窗口会回到菜单栏托盘，不退出

### Windows 安装
1. 运行 `SalaryClock_*_x64-setup.exe`
2. 若 SmartScreen 提示，选「更多信息 → 仍要运行」
3. 关闭窗口会隐藏到托盘，从托盘退出

## 功能

- 实时薪时钟：今日已赚、下班倒计时、每分钟收入、本月累计、搬砖进度
- 工资设置：月薪 / 日薪 / 时薪，上下班时段，工作日，补班开关（午休也计薪）
- 收入统计：今日与本月实时汇总
- 情绪文案：按工作状态与进度切换
- 多端形态：网页 / PWA、Chrome 新标签页与弹窗、Tauri 桌面置顶窗

## 环境

- Node.js 20+
- npm
- 桌面应用额外需要 Rust stable 与 [Tauri 2 系统依赖](https://v2.tauri.app/start/prerequisites/)

## 网页运行

```bash
npm install
npm run icons
npm run dev
```

打开终端显示的本地地址。首次进入会引导完成工资设置。

## 测试与生产构建

```bash
npm test
npm run build
npm run preview
```

## Chrome 扩展

```bash
npm run build
```

1. 打开 `chrome://extensions`
2. 开启「开发者模式」
3. 「加载已解压的扩展程序」并选择项目的 `dist` 目录
4. 新开标签页或点击扩展图标验证

说明：扩展与普通网页的 `localStorage` 相互隔离，需分别设置一次。

## Mac 桌面工具

```bash
npm install
npm run desktop                 # 开发模式
npm run desktop:build           # 当前机器架构
npm run desktop:build:mac-arm   # Apple Silicon DMG
npm run desktop:build:mac-intel # Intel Mac DMG（需 rustup target add x86_64-apple-darwin）
npm run desktop:build:windows   # Windows（需在 Windows 或 CI 上构建）
```

桌面形态：
- 托盘常驻（Mac 不占 Dock）
- 置顶悬浮窗，可拖动
- 关闭窗口 → 隐藏到托盘，不退出
- 左键点托盘图标 → 显示 / 隐藏窗口

多平台打包也可推送 tag（如 `v0.1.1`）触发 GitHub Actions。

## 计算规则（简要）

- 月薪模式：日薪 = 月薪 ÷ 当月工作日数；分钟单价 = 日薪 ÷ 净工作分钟
- 计薪分钟 = 上班到下班整段（午休不停表）
- 本月累计 = 本月已过完整工作日日薪之和 + 今日实时收入
- 内部计算保留高精度，展示时四舍五入到分
- 支持跨午夜班次；法定节假日完整日历仍待内置

## 目录

```text
src/
  core/       工资计算、文案、本地存储
  App.vue     主界面
  style.css   主题样式
extension/    Chrome 新标签页与 popup 入口
src-tauri/    Tauri 桌面壳
public/       PWA / 扩展 manifest 与图标
```
