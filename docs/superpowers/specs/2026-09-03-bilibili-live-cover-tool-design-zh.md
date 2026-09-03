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
- `GET /api/resolve?q=<query>&kind=room_id|uid|live_url|nickname`
  - 返回：`{ room_id, uid?, title?, live_status?, source: { strategy } }`
- `GET /api/cover?room_id=<id>&download=0|1`
  - 返回：`{ cover_url }`（`download=1` 时可返回图片二进制/或 base64）

### 解析策略（kind -> 统一到 room_id）
#### 1）kind=room_id
- 调 B 站接口 `room_init`：`/room/v1/Room/room_init`
- 把短号/房间号标准化到真实 `room_id`，并可能得到 `uid`

#### 2）kind=live_url
- 从 URL 里提取 `room_id`，直接当作 `room_id` 继续后续流程

#### 3）kind=uid
- 调接口：`getInfoByUser`：`/xlive/web-room/v1/index/getInfoByUser`
- 从返回 JSON 里“扫描”可能的房间标识字段（因为数据集中未完整列出所有字段）：
  - `data.room_id`
  - `data.roomInfo.room_id`
  - `data.room_info.room_id`
  - `data.room_info.id`
- 如果失败且提示是 WBI/cookie 不足，则返回可操作报错，引导用户提供 cookie（见下方“鉴权与签名”）

#### 4）kind=nickname（昵称全名）
- 用 WBI web 搜索接口 `search/all/v2` 解析 UID：
  - 接口：`/x/web-interface/wbi/search/all/v2`
  - 参数：`keyword=<nickname>`
- 从搜索结果里选取第一个“用户/主播”类匹配项，取到 `uid`
- 然后走 `kind=uid` 的解析链路得到 `room_id`
- 若缺少可签名所需的 WBI 信息，则返回可操作报错（v1 更倾向让用户改用 `room_id` 输入）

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
后端统一返回结构化错误：
- `type`: `INVALID_INPUT | RESOLVE_FAILED | COVER_NOT_FOUND | UPSTREAM_FAILED | SIGNING_FAILED`
- `message`: 面向用户的中文/英文提示
- `upstream`: 可选（上游 http 状态码 + endpoint id）
- `strategy`: 说明走了哪条解析路径

重试策略：
- 对上游 5xx/超时：最多重试 2 次，指数退避（300ms、900ms）

### 用户使用流程
1. GUI 输入：输入房间号/uid/昵称全名/直播链接
2. 调 `/api/resolve`
3. 调 `/api/cover` 获取封面
4. GUI 渲染预览，并提供“复制 URL / 下载”按钮

### 测试计划
#### 单元测试（不联网）
- cover 候选扫描器（用本地 fixture JSON）
  - cover_url
  - face/avatar
  - 嵌套对象/数组
- 输入解析：
  - live_url -> room_id 提取
  - 数字字符串的短号/uid 启发式

#### 集成测试（可选，需要真实网络 + `RUN_INTEGRATION_TESTS=1`）
- 对已知 `room_id` 测：
  - `room_init`
  - `getH5InfoByRoom`
  - 断言能找到非空 cover_url（是否成功可能取决于 WBI/cookie 行为）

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

