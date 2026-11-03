# B站直播封面获取

一键获取 Bilibili 直播间封面图片，支持三种查询方式。

<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="房间号、UID 与昵称三种查询入口，右侧为直播封面预览和复制下载操作。">
</p>

## 适合谁

- 需要快速拿直播封面做封面复核、活动配图或归档的人
- 只记得主播昵称或 UID，不记得房间号的人

## 能做什么

- **房间号查询** — 输入直播间房间号（支持短号）直接获取封面
- **UID 查询** — 输入主播 UID 自动查找对应直播间
- **昵称查询** — 输入主播昵称全名搜索获取
- 显示直播间标题和主播名称
- 封面图片预览、URL 复制、本地下载
- 内置图片代理，解决 B 站防盗链

## 快速开始

```bash
# 安装依赖
npm install

# 启动服务
npm start
```

浏览器打开 <http://localhost:39527> 即可使用。

项目名 `bilibili-live-cover-fetcher`，版本 `1.0.0`，入口 `node src/server.js`，依赖 `axios`、`dotenv`、`express`，开发依赖 `jest`、`supertest`，要求 Node `>=16.0.0`。

## 配置（可选）

在项目根目录创建 `.env` 文件：

```env
# 端口号（默认 39527）
PORT=39527

# B站 Cookie（昵称搜索功能需要 WBI 签名，一般不设也能用）
# 如遇到风控可设置此项
BILI_COOKIE=你的B站Cookie
```

## 项目结构

```text
src/
├── server.js                  # Express 服务入口
├── bilibili/
│   ├── bilibiliClient.js      # B站 API 请求封装
│   ├── wbiSign.js             # WBI 签名算法
│   ├── liveResolvers.js       # URL/输入解析
│   ├── resolveRoomIdNetwork.js # 房间号/UID/昵称 → room_id 解析
│   └── coverExtractor.js      # 封面 URL 提取
└── frontend/
    ├── index.html             # 页面
    ├── style.css              # 样式
    └── app.js                 # 前端逻辑
```

## API

| 端点 | 参数 | 说明 |
| --- | --- | --- |
| `GET /api/resolve` | `q`, `kind` (room_id/uid/nickname) | 解析输入为 room_id |
| `GET /api/cover` | `room_id` | 获取封面 URL、标题、主播名 |
| `GET /api/proxy-image` | `url` | 代理 B 站图片（绕过防盗链） |
| `GET /api/health` | — | 健康检查 |

## 限制

- 昵称搜索依赖 B 站搜索与 WBI 签名；风控时可能需要配置 `BILI_COOKIE`。
- 封面版权归主播与 B 站所有，请仅用于合规用途。

## 许可

[AGPL-3.0](LICENSE)
