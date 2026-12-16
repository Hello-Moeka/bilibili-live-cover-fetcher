<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/header/graph.svg?title=B%E7%AB%99%E7%9B%B4%E6%92%AD%E5%B0%81%E9%9D%A2%E8%8E%B7%E5%8F%96&subtitle=%E6%88%BF%E9%97%B4%E5%8F%B7+%C2%B7+UID+%C2%B7+%E6%98%B5%E7%A7%B0%E5%85%A8%E5%90%8D%EF%BC%8C%E4%B8%80%E9%94%AE%E9%A2%84%E8%A7%88%E4%B8%8E%E4%B8%8B%E8%BD%BD%E7%9B%B4%E6%92%AD%E5%B0%81%E9%9D%A2&logo=bilibili&align=left&mode=dark" />
    <img alt="B站直播封面获取 — 支持房间号、UID 与昵称全名一键获取直播间封面" src="https://shieldcn.dev/header/graph.svg?title=B%E7%AB%99%E7%9B%B4%E6%92%AD%E5%B0%81%E9%9D%A2%E8%8E%B7%E5%8F%96&subtitle=%E6%88%BF%E9%97%B4%E5%8F%B7+%C2%B7+UID+%C2%B7+%E6%98%B5%E7%A7%B0%E5%85%A8%E5%90%8D%EF%BC%8C%E4%B8%80%E9%94%AE%E9%A2%84%E8%A7%88%E4%B8%8E%E4%B8%8B%E8%BD%BD%E7%9B%B4%E6%92%AD%E5%B0%81%E9%9D%A2&logo=bilibili&align=left&mode=light" />
  </picture>
</p>

<p align="center">
  基于 Express 的轻量级本地 Web 工具，输入<strong>房间号 / UID / 昵称全名</strong>即可一键获取、预览并下载 Bilibili 直播间封面。
</p>

<p align="center">
  <a href="LICENSE"><img src="https://shieldcn.dev/github/license/Hello-Moeka/bilibili-live-cover-fetcher.svg?variant=secondary" alt="License" /></a>
  <a href="package.json"><img src="https://shieldcn.dev/badge/Node.js-%3E%3D16.0.0-52525b.svg?variant=secondary&logo=nodedotjs" alt="Node.js >= 16.0.0" /></a>
  <a href="package.json"><img src="https://shieldcn.dev/badge/Express-%5E4.19.2-52525b.svg?variant=secondary&logo=express" alt="Express ^4.19.2" /></a>
  <a href="#功能特性"><img src="https://shieldcn.dev/badge/Bilibili-Live_Cover-52525b.svg?variant=secondary&logo=bilibili" alt="Bilibili Live Cover" /></a>
</p>

<p align="center">
  <a href="#功能特性">功能特性</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#环境配置">环境配置</a> ·
  <a href="#api-接口">API 接口</a> ·
  <a href="#项目结构">项目结构</a> ·
  <a href="#限制与许可">限制与许可</a>
</p>

---

## 适用场景

- 需要快速获取直播封面进行封面复核、活动配图或素材归档的用户
- 只记得主播昵称全名或 UID，不记得直播间房间号的用户

## 功能特性

- **三种查询入口**
  - **房间号查询**：输入真实房间号、短号或 `live.bilibili.com/<id>` 直播间链接直接解析
  - **UID 查询**：输入主播 UID，通过 `/live_user/v1/Master/info` 自动查找对应直播间
  - **昵称查询**：输入主播昵称全名，通过 WBI 签名搜索解析 UID 后定位直播间
- **信息展示与导出**
  - 展示直播间标题与主播名称
  - 支持封面图片预览、原始 URL 一键复制与本地下载（`cover.jpg`）
- **防盗链图片代理**
  - 内置 `/api/proxy-image` 服务端代理，自动附带 `Referer: https://live.bilibili.com/` 解决 B 站图片防盗链问题

## 快速开始

前置要求：**Node.js >= 16.0.0**（详见 [package.json](package.json)）。

```bash
# 1. 安装依赖
npm install

# 2. 启动本地服务（默认端口 39527）
npm start
```

启动后在浏览器访问 <http://localhost:39527> 即可使用（`npm run dev` 同样执行 `node src/server.js`）。在页面三个输入框中任意填写一项并按 `Enter` 或点击「获取封面」即可；若同时填写多项，前端按「房间号 → UID → 昵称全名」顺序读取第一项非空输入。

### 运行测试

项目使用 Jest + Supertest 编写离线单元测试与路由校验测试（位于 [tests/](tests)）：

```bash
npm test
```

## 环境配置

在项目根目录按需创建 `.env` 文件（已在 [.gitignore](.gitignore) 中忽略）：

```env
# 服务监听端口（可选，默认 39527）
PORT=39527

# B站 Cookie（可选，默认不落盘）
BILI_COOKIE=
```

> [!NOTE]
> 房间号查询与 UID 查询无需 Cookie 或 WBI 签名；昵称搜索会自动从 B 站 `nav` 接口获取匿名 `wbi_img` 并计算 WBI 签名（`wts` + `w_rid`）。仅当上游触发风控（如 `-352` / `-412`）或匿名接口未返回 `wbi_img` 时，才需要配置 `BILI_COOKIE`。

## API 接口

| 端点 | 参数 | 说明 |
| --- | --- | --- |
| `GET /api/resolve` | `q`（必填）、`kind`（`auto` / `room_id` / `uid` / `nickname`，默认 `auto`） | 将输入解析为真实 `room_id` |
| `GET /api/cover` | `room_id`（必填） | 获取 `cover_url`、直播间标题、主播名与开播状态 |
| `GET /api/proxy-image` | `url`（必填，`http://` 或 `https://`） | 代理 B 站图片（绕过防盗链），带 1 天缓存头 |
| `GET /api/health` | — | 健康检查，返回 `{"ok":true}` |

<details>
<summary>查看解析策略、响应字段与错误码详情</summary>

1. **`GET /api/resolve`**
   - 当 `kind=auto` 时，自动提取 `live.bilibili.com/<digits>` 中的房间号；纯数字按长度启发式区分（`<= 7` 位视为 `room_id`，`> 7` 位视为 `uid`）；其余输入按 `nickname` 处理。
   - 当 `kind=room_id` 时，也支持传入 `live.bilibili.com/<digits>` 链接自动提取房间号。
   - 正常响应：`{ room_id, uid?, live_status?, title?, strategy }`。
2. **`GET /api/cover`**
   - 内部请求 `/xlive/web-room/v1/index/getH5InfoByRoom`，并按候选键优先级（`cover_url` / `cover` 优先于 `face` / `avatar`）提取最佳封面地址。
   - 正常响应：`{ cover_url, title?, anchor_name?, live_status? }`。
3. **统一错误响应 `{ type, message }`**
   - `400 INVALID_INPUT`：缺少必填参数或 `kind` / `url` 非法
   - `404 RESOLVE_FAILED`：UID 对应用户没有直播间
   - `502 SIGNING_FAILED`：WBI 签名或风控校验失败（未配置 `BILI_COOKIE` 时会附加设置提示）
   - `502 UPSTREAM_FAILED`：上游接口异常或未找到封面地址

</details>

## 项目结构

```text
.
├── package.json                     # 项目元数据、脚本与依赖（bilibili-live-cover-fetcher v1.0.0）
├── jest.config.js                   # Jest 配置（node 环境，匹配 tests/**/*.test.js）
├── src/
│   ├── server.js                    # Express 服务入口、API 路由与静态前端托管
│   ├── bilibili/
│   │   ├── bilibiliClient.js        # B 站请求封装、WBI 密钥缓存与响应校验
│   │   ├── wbiSign.js               # WBI 签名算法（wts / w_rid）
│   │   ├── liveResolvers.js         # live.bilibili.com 链接房间号提取
│   │   ├── resolveRoomIdNetwork.js  # 房间号 / UID / 昵称解析与封面获取逻辑
│   │   └── coverExtractor.js        # 响应 JSON 封面候选扫描与打分提取
│   └── frontend/
│       ├── index.html               # 本地 Web GUI 页面
│       ├── style.css                # 页面样式
│       └── app.js                   # 交互逻辑（查询、预览、复制 URL、本地下载）
├── tests/                           # 离线单元测试与 API 路由测试（5 个测试套件）
└── docs/superpowers/                # 设计文档与开发计划存档
```

<details>
<summary>查看依赖清单与设计文档索引</summary>

- **运行依赖**：`express`（`^4.19.2`）、`axios`（`^1.7.0`）、`dotenv`（`^16.4.0`）
- **开发依赖**：`jest`（`^29.7.0`）、`supertest`（`^7.0.0`）
- **设计文档（中文）**：[2026-09-03-bilibili-live-cover-tool-design-zh.md](docs/superpowers/specs/2026-09-03-bilibili-live-cover-tool-design-zh.md)
- **Design Spec (EN)**：[2026-09-03-bilibili-live-cover-tool-design.md](docs/superpowers/specs/2026-09-03-bilibili-live-cover-tool-design.md)

</details>

## 限制与许可

> [!IMPORTANT]
> 直播间封面及元数据的版权归对应主播及 Bilibili 所有，请仅用于个人学习或合规用途。

- 昵称搜索依赖 B 站全站搜索与 WBI 签名机制；若遇到风控限制，可配置 `BILI_COOKIE` 或改用房间号 / UID 查询。
- 本项目基于 [AGPL-3.0](LICENSE) 协议开源。
