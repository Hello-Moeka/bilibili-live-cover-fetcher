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
- `GET /api/resolve?q=<query>&kind=room_id|uid|live_url|nickname`
  - returns `{ room_id, uid?, live_status?, title?, anchor_name?, source: { strategy } }`
- `GET /api/cover?room_id=<id>&download=0|1`
  - returns `{ cover_url }` (and `image_base64` or a binary response if `download=1`)

#### Strategy selection
`kind=room_id`
- Use Bilibili endpoint `room_init` (`/room/v1/Room/room_init`) to normalize short id -> real `room_id` + `uid`.

`kind=live_url`
- Parse `room_id` from the URL path/query and treat as `room_id`.

`kind=uid`
- Attempt to resolve a room by calling `getInfoByUser` (`/xlive/web-room/v1/index/getInfoByUser`).
- Parse `room_id` from the returned JSON by scanning for likely keys:
  - `data.room_id`, `data.roomInfo.room_id`, `data.room_info.room_id`, `data.room_info.id`
- If it fails due to WBI requirements, the backend will return a clear error instructing the user to provide cookie inputs via environment variables (see “Auth & Signing”).

`kind=nickname`
- Resolve the streamer UID using the web search API `search/all/v2`
  - endpoint: `/x/web-interface/wbi/search/all/v2`
  - keyword: the provided nickname full name
- Pick the first user-like match from the search result, obtain `uid`, then resolve it via the `kind=uid` strategy above.
- This route requires WBI signing; if cookie/WBI inputs are missing and the request cannot be signed, return an error with actionable guidance (v1 favors working `room_id`).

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
Return structured JSON errors:
- `type`: `INVALID_INPUT | RESOLVE_FAILED | COVER_NOT_FOUND | UPSTREAM_FAILED | SIGNING_FAILED`
- `message`: user-friendly description (in Chinese or English)
- `upstream`: optional http status and endpoint id
- `strategy`: which resolver path was attempted

Retries:
- For upstream 5xx/timeouts: retry up to 2 times with exponential backoff (e.g., 300ms, 900ms).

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

### Testing Plan
Unit tests (no network):
- JSON cover candidate scanner using fixtures:
  - cover_url
  - face/avatar
  - nested objects/arrays
- Resolver input normalization:
  - live_url -> room_id extraction
  - numeric string heuristics

Integration tests (optional, behind `RUN_INTEGRATION_TESTS=1`):
- call `room_init` and `getH5InfoByRoom` for a known room_id
- validate we can find a non-empty cover_url (may require WBI/cookie depending on endpoint behavior)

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

