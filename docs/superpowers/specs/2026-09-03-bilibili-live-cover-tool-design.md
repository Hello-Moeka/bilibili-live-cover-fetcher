## Bilibili Live Cover Fetch Tool (Web GUI + Thin Backend) Design

### Goal
Build a small local web GUI that can fetch a Bilibili live stream cover image given any of:
- `room_id` (supports short room number)
- `uid` (streamer UID)
- `live url` (extract room id from URL)
- `nickname (full name)`

The GUI should display:
- cover image (preview)
- cover image URL (copy button)
- optional download to a local folder

### Non-goals (for v1)
- Full-blown account management UI.
- Guaranteed resolution of `nickname` without any network/anti-bot friction.
- Video/thumbnail playlist retrieval (only cover).

### Proposed Architecture
Run a Node.js process locally with:
1. **Backend (Express)**: serves the GUI and provides internal API endpoints.
2. **Frontend (static HTML/CSS/JS)**: single page; sends requests to the backend.
3. **Bilibili client layer**: wraps Bilibili HTTP calls and normalizes responses.

#### Backend API (internal)
- `GET /api/health`
  - returns `{ ok: true }`
- `GET /api/resolve?q=<query>&kind=auto|room_id|uid|nickname` (default `auto`)
  - note: both `auto` and `room_id` extract `room_id` from `live.bilibili.com/<digits>` URLs (`kind=live_url` is not a separate enum value)
  - returns `{ room_id, uid?, live_status?, title?, strategy }`
- `GET /api/cover?room_id=<id>`
  - returns `{ cover_url, title?, anchor_name?, live_status? }`
- `GET /api/proxy-image?url=<encoded_url>`
  - proxies Bilibili images with `Referer: https://live.bilibili.com/` to bypass anti-hotlink for GUI preview and download

#### Strategy selection
`kind=room_id` (and live URL extraction)
- If input contains `live.bilibili.com/<digits>`, extract digits via `parseRoomIdFromLiveUrl` (also handled automatically by `kind=auto`).
- Use Bilibili endpoint `room_init` (`/room/v1/Room/room_init`) to normalize short id -> real `room_id` + `uid`, `live_status`, and `title`.

`kind=uid`
- Resolve a room by calling `/live_user/v1/Master/info` (no WBI or cookie required).
- Read `body.data.room_id`; if missing or `0`, return `404 RESOLVE_FAILED` (`"该用户没有直播间"`).

`kind=nickname`
- Resolve the streamer UID using the web search API `search/all/v2`
  - endpoint: `/x/web-interface/wbi/search/all/v2`
  - params: `keyword=<nickname>&page=1`
- Pick the first user-like match (`mid`/`uid`) from the search result, then resolve via `resolveRoomByUid` (`/live_user/v1/Master/info`), returning `strategy: "search+getInfoByUser"`.
- This route requires WBI signing; if blocked or missing `wbi_img` without `BILI_COOKIE`, return `502 SIGNING_FAILED` with `(hint: set BILI_COOKIE env var)`.

#### Cover extraction
After we have a `room_id`, fetch room details from:
- `getH5InfoByRoom` (`/xlive/web-room/v1/index/getH5InfoByRoom`)

Implementation detail:
- The API schema in `bili-api.json` may not enumerate the exact cover field.
- Therefore, the backend will **scan the returned JSON** for candidate cover values:
  - keys that match regex: `/(cover|cover_url|face|pic|image|avatar|liveCover|roomCover)/i`
  - string values that look like image URLs (http/https, and common image extensions or path patterns)
- Choose the “best” candidate by scoring:
  - prefer `cover`/`cover_url` over `face`
  - prefer https URLs
  - prefer larger-looking images by heuristic (string length / presence of size params) if available
- If no candidate is found, fail with a message: “Could not find cover in API response; please try room_id input or provide credentials.”

### Auth & Signing
Some live endpoints are documented in the dataset with:
- `cookie + wbi` requirements.

v1 plan:
- Implement WBI signing in backend if feasible.
- If WBI signing cannot be completed automatically for a given endpoint, support user-provided cookies via environment variables:
  - `BILI_COOKIE` (raw cookie header string)

Security:
- Never log cookie contents.
- Never persist cookies to disk by default.

### Error Handling
Return structured JSON errors `{ type, message }`:
- `type`: `INVALID_INPUT` (400) | `RESOLVE_FAILED` (404) | `UPSTREAM_FAILED` (502) | `SIGNING_FAILED` (502)
- `message`: error description; when `type === "SIGNING_FAILED"` and `BILI_COOKIE` is unset, appends `(hint: set BILI_COOKIE env var)`

### User Experience
Frontend flow:
1. User enters query and selects (auto-detect by heuristics / or let user pick).
2. Call `/api/resolve`.
3. Call `/api/cover` with resolved `room_id`.
4. Render preview and provide “copy URL” + “download”.

Input heuristics (front-end):
- room_id short vs full:
  - if numeric and length is small -> treat as short room id
- uid:
  - numeric and length typical for uid (heuristic)
- live_url:
  - contains `live.bilibili.com` and extract trailing numbers
- nickname:
  - fallback to nickname kind

### Implemented Tests
Offline unit and API route tests (run with `npm test` / `jest --runInBand`):
- `tests/smoke.test.js`: `GET /api/health`
- `tests/routes.api.test.js`: `400 INVALID_INPUT` checks for `/api/resolve` and `/api/cover`
- `tests/wbiSign.test.js`: `extractWbiMixinKey` and `encWbi`
- `tests/coverExtractor.test.js`: nested `cover_url`, `face` fallback, and empty-input behavior
- `tests/liveResolvers.unit.test.js`: live URL extraction, numeric room ID, and invalid input handling

> Note: `RUN_INTEGRATION_TESTS=1` live-network integration tests are not implemented in `tests/`; the fixtures below are for manual verification.

#### Provided test fixtures
Use the following values to verify end-to-end resolution:
- nickname (full name): `银荡星源呼呼大睡zzZ`
- uid: `59438377`
- room_id: `2930350`
Expected behavior:
- `room_id` resolution should fetch cover candidates from the `getH5InfoByRoom` response JSON.
- `uid` resolution should resolve to a `room_id` (or at least a usable room identifier) and then fetch a cover URL.
- `nickname` resolution should resolve to `uid` first, then follow the `uid` path.

### Deliverables
- `docs/superpowers/specs/2026-09-03-bilibili-live-cover-tool-design.md` (this file)
- Implemented tool in subsequent phase:
  - Node.js backend
  - static GUI assets
  - Bilibili client + cover extractor

