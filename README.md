# 复制中转站

一个 **不依赖 uTools** 的独立 Windows 桌面应用：鼠标推到屏幕边缘唤出托盘，复制的文字/图片自动暂存，单击复制、双击打开。

本项目复刻并改进自 uTools 插件「边缘托盘 V52」，用 Electron + TypeScript 从零实现，作为学习项目逐步推进。

## 🔗 官网与下载

- **官网**：https://erhuolu.github.io/clipboard-relay-station/
- **下载**：https://github.com/Erhuolu/clipboard-relay-station/releases/latest
  - 便携版 `clipboard-relay-*.exe`：双击即用，无需安装
  - 安装版 `clipboard-relay-*-setup.exe`：常规安装流程

> 应用本体是 Windows 桌面程序，无法在浏览器运行；官网仅作展示与下载入口。

## 为什么要做这个

V52 的机制很巧妙（透明窗口 + 鼠标轮询实现边缘唤出，无需系统钩子），但它依赖 uTools 容器，且有个坑：全屏判定误伤导致边缘触发失效。本项目把它剥离成独立 exe，并修正这些设计问题。

## 核心机制（一句话版）

- **边缘唤出**：透明置顶窗口 + 40ms 轮询鼠标坐标 + `setIgnoreMouseEvents` 穿透切换，替代系统鼠标钩子
- **剪贴板监听**：轮询 + hash 去重，自动暂存文本/图片
- **数据持久化**：electron-store（JSON）替代 uTools.db

完整的逆向分析与 API 映射见 [`docs/机制规格.md`](docs/机制规格.md)。

## 技术栈

- Electron 33 + TypeScript 5
- electron-store（配置/数据）
- electron-builder（打包 exe）

## 开发

```bash
npm install        # 安装依赖
npm run compile    # 编译 TS
npm start          # 启动应用

# 打包 exe
npm run dist
```

## 操作

- 鼠标推到**屏幕边缘**：托盘滑出
- **单击**条目：复制到剪贴板
- **双击**条目：用系统默认程序打开
- **拖文件进托盘**：把桌面/资源管理器里的文件拖入，自动暂存
- **⚙ 设置**：贴边方向、宽度、高度、弹出/收起延迟、自动采集、保留时长等，即时生效
- **Alt+Shift+V**：呼出/收起托盘
- 鼠标移开：自动收起

## v0.2.0 修复（实测反馈）

- **背景透光**：托盘背景改为不透明，不再透出底下网页内容
- **复制文字不进托盘**：采集改为每 500ms 常驻轮询，不再依赖"收起"动作
- **拖文件无反应**：新增拖放支持，拖入文件自动暂存
- **新增设置面板**：可配置贴边/尺寸/延迟/采集/排序等互动行为

## 实现路线

- [x] 阶段一：边缘悬停唤出 + 剪贴板文本/图片暂存 + 单击复制 + 双击打开
- [x] v0.2.0 实测修复：背景透光 / 采集时机 / 拖入文件 / 设置面板（贴边·尺寸·延迟·采集·排序）
- [ ] 阶段二：预览窗 + 搜索 + 更多设置项（透明度/主题/锁定/列表模式）
- [ ] 阶段三：托管目录实时映射 + 归档 + 回收站
- [ ] 阶段四：打包 exe + 完善文档

## 目录结构

```
src/
  main/         主进程：窗口管理、边缘轮询、剪贴板、IPC
    index.ts       入口
    geometry.ts    窗口几何计算（对照 V52 的 K 函数）
    store.ts       数据层（对照 V52 的 utools.db）
    trayPreload.ts IPC 桥接
  renderer/     渲染进程：托盘 UI
    tray.html / tray.css / tray.ts
  shared/       主/渲染共享的类型定义
docs/
  机制规格.md    V52 逆向分析 + API 映射表
```

## License

MIT
