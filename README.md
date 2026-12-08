# 大肥鱼·方块深渊 (2.5D Voxel Roguelike) — 前后端分离版

将原单机 2.5D 等轴测 Roguelike 游戏拆分为独立的 **Backend（权威游戏服务器 + REST API）** 与 **Frontend（2.5D Canvas 渲染 + 音效 + HUD 交互）**。

## 目录结构

- `backend/` — Node.js + Express + WebSocket (`ws`) 后端服务
  - `src/index.js` — HTTP + WebSocket 服务入口（默认端口 `3001`，同时静态托管 `frontend/`）
  - `src/config/gameData.js` — 难度、生物群系、技能、怪物模板、附魔升级池配置
  - `src/engine/world.js` — 权威确定性体素世界生成与 3D 碰撞/地形交互
  - `src/engine/entities.js` — 玩家与怪物实体工厂
  - `src/engine/gameSession.js` — 30Hz 权威模拟主循环（移动跳跃、AI、弹道、技能、星舰、宝箱、GM指令）
  - `src/ws/wsServer.js` — WebSocket 会话管理与状态快照广播
  - `src/routes/api.js` — REST API（`/api/health`, `/api/config`, `/api/runs`, `/api/profile`）
  - `src/storage/store.js` — 战绩排行榜与玩家档案 JSON 持久化（`backend/data/`）
- `frontend/` — 纯前端渲染与交互层
  - `index.html`, `style.css`, `assets/`
  - `js/config.js` — 后端 API / WebSocket 地址配置
  - `js/network.js` — REST API 请求与 WebSocket 断线重连客户端
  - `js/worldCache.js` — 基于后端下发 `seed` 与地形变更事件的客户端世界渲染缓存
  - `js/iso.js`, `js/assets.js`, `js/assets_manifest.js`, `js/audio.js`, `js/entities.js` — 2.5D 渲染、素材与 WebAudio 音效
  - `js/game.js` — 60FPS 客户端渲染循环与输入采集转发
  - `js/ui.js` — HUD、雷达小地图、技能栏、三选一弹窗、GM 控制台与战绩排行榜

## 启动方式

### 方式一：一键启动（推荐）
直接双击项目根目录的 `start.bat`：
- 自动检查 Node.js 环境与后端依赖（首次运行自动 `npm install`）
- 自动启动后端服务（默认 `http://localhost:3001`）并在服务就绪后自动打开浏览器
- 若服务已在运行，则直接打开游戏页面
- 关闭启动窗口或双击 `stop.bat` 即可停止后端服务

### 方式二：命令行启动
```bash
# 1. 安装后端依赖（如尚未安装）
cd backend && npm install

# 2. 启动后端服务（默认 http://localhost:3001）
npm start
```

启动后浏览器访问 `http://localhost:3001` 即可游玩；也可将 `frontend/` 单独部署在任意静态服务器或 Nginx 上，前端会自动连接 `http://localhost:3001`（或通过 `window.ROGUELIKE_API_BASE` 指定后端地址）。
