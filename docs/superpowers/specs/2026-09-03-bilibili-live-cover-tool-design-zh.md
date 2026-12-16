## B 站直播封面获取工具（本地网页 GUI + 薄后端）设计（中文）

### 目标
做一个本地网页 GUI，支持输入后获取 B 站直播间封面图片，输入来源包括：
- `room_id`（支持短号）
- `uid`（主播 UID）
- `live url`（从直播间链接提取 room_id）
- `nickname`（主播昵称全名）

GUI 展示：
- 封面预览
- 封面 URL（可复制）
- 可选下载到本地

### v1 不做的事（Non-goals）
- 完整账号管理 UI
- 不保证 `nickname` 在所有情况下都能稳定解析成功（可能受反爬/WBI 影响）
- 不做直播间视频/缩略图列表获取（只取封面）

### 总体架构
本地运行 Node.js 服务，包含三部分：
1. **后端（Express）**：提供 GUI 静态资源 + 内部 API
2. **前端（静态 HTML/CSS/JS）**：单页交互，向后端请求
3. **B 站接口封装层**：把 B 站响应结构归一化，并负责封面字段抽取

#### 后端内部 API
- `GET /api/health`
  - 返回：`{ ok: true }`
- `GET /api/resolve?q=<query>&kind=auto|room_id|uid|nickname`（默认 `auto`）
  - 说明：`auto` 与 `room_id` 均支持从 `live.bilibili.com/<digits>` 链接提取 `room_id`（未单独接收 `kind=live_url`）
  - 返回：`{ room_id, uid?, title?, live_status?, strategy }`
- `GET /api/cover?room_id=<id>`
  - 返回：`{ cover_url, title?, anchor_name?, live_status? }`
- `GET /api/proxy-image?url=<encoded_url>`
  - 代理拉取 B 站封面图片（附带 `Referer: https://live.bilibili.com/` 绕过防盗链），返回图片二进制流用于前端预览与本地下载

### 解析策略（kind -> 统一到 room_id）
#### 1）kind=room_id（含直播间 URL 提取）
- 若输入包含 `live.bilibili.com/<digits>`，先通过 `parseRoomIdFromLiveUrl` 提取数字房间号（`kind=auto` 同样优先识别该 URL 形态）
- 调 B 站接口 `room_init`：`/room/v1/Room/room_init`
- 把短号/房间号标准化到真实 `room_id`，并获取 `uid`、`live_status` 与 `title`

#### 2）kind=uid
- 调接口：`Master/info`：`/live_user/v1/Master/info`（无需 WBI 与 Cookie）
- 从 `body.data.room_id` 读取房间号；若为空或 `0`，返回 `404 RESOLVE_FAILED`（`"该用户没有直播间"`）

#### 3）kind=nickname（昵称全名）
- 用 WBI web 搜索接口 `search/all/v2` 解析 UID：
  - 接口：`/x/web-interface/wbi/search/all/v2`
  - 参数：`keyword=<nickname>&page=1`
- 从搜索结果里选取首个用户匹配项的 `mid`/`uid`
- 然后复用 `resolveRoomByUid`（`/live_user/v1/Master/info`）得到 `room_id`（返回 `strategy: "search+getInfoByUser"`）
- 若 WBI 签名或风控受阻且未设置 `BILI_COOKIE`，返回 `SIGNING_FAILED` 并附带 `hint: set BILI_COOKIE env var`

### 封面获取（cover extraction）
拿到 `room_id` 后，从以下接口拉取房间详情，再在响应 JSON 中提取封面：
- `getH5InfoByRoom`：`/xlive/web-room/v1/index/getH5InfoByRoom`

实现细节：
- 数据集（`bili-api.json`）可能没有把“封面字段”的确切路径全部列出
- 因此后端会对返回 JSON 做候选扫描：
  - key 名匹配：`/(cover|cover_url|face|pic|image|avatar|liveCover|roomCover)/i`
  - value 为字符串且“看起来像图片 URL”（http/https，或常见图片路径/扩展名特征）
- 用规则打分选择最佳候选：
  - 优先 `cover` / `cover_url`，其次 `face`
  - 优先 `https`
  - 若有多候选，优先更“像原图”的（例如字符串更长/含尺寸参数的启发式）
- 如果扫描不到封面，返回错误信息：
  - “API 响应中找不到封面字段候选；请改用 `room_id` 输入，或提供 cookie/WBI 凭据。”

### 鉴权与签名（Auth & Signing）
部分直播相关接口需要 `cookie + wbi`。

v1 方案：
- 尽量在后端实现 WBI 签名（若实现可行）
- 若自动签名无法完成，则允许用户通过环境变量提供 cookie：
  - `BILI_COOKIE`：原始 cookie 字符串

安全要求：
- 不打印 cookie 内容
- 默认不把 cookie 写入磁盘

### 错误处理
后端统一返回结构化 JSON 错误 `{ type, message }`：
- `type`: `INVALID_INPUT`（400）| `RESOLVE_FAILED`（404）| `UPSTREAM_FAILED`（502）| `SIGNING_FAILED`（502）
- `message`: 错误描述；当 `type === "SIGNING_FAILED"` 且未配置 `BILI_COOKIE` 时，自动追加 `(hint: set BILI_COOKIE env var)`

### 用户使用流程
1. GUI 输入：输入房间号/uid/昵称全名/直播链接
2. 调 `/api/resolve`
3. 调 `/api/cover` 获取封面
4. GUI 渲染预览，并提供“复制 URL / 下载”按钮

### 测试实现情况
#### 单元测试与路由测试（离线，通过 `npm test` / `jest --runInBand` 执行）
- `tests/smoke.test.js`：`GET /api/health` 冒烟测试
- `tests/routes.api.test.js`：`/api/resolve` 与 `/api/cover` 缺参 400 校验
- `tests/wbiSign.test.js`：`extractWbiMixinKey` 与 `encWbi` 签名测试
- `tests/coverExtractor.test.js`：嵌套 `cover_url`、`face` 回退与空结果测试
- `tests/liveResolvers.unit.test.js`：直播链接提取、纯数字与非法输入测试

> 注：联网集成测试（`RUN_INTEGRATION_TESTS=1`）尚未在 `tests/` 中实现；以下示例夹具用于手工联调验证三条解析链路。

#### 你提供的测试用例（用于验证三条链路）
- nickname（全名）：`银荡星源呼呼大睡zzZ`
- uid：`59438377`
- room_id：`2930350`
期望行为：
- `room_id`：通过 `getH5InfoByRoom` 响应 JSON 找到封面 URL 候选
- `uid`：先解析到可用 `room_id`（或可用于封面抽取的房间标识），再取封面
- `nickname`：先用 `search/all/v2` 解析到 `uid`，然后走 `uid` 路径

### 交付物
- 中文设计文档：`docs/superpowers/specs/2026-09-03-bilibili-live-cover-tool-design-zh.md`
- 下一步实现（实现计划确认后进行）：
  - Node.js 后端（Express）
  - 前端静态页面
  - B 站接口封装 + 封面抽取

