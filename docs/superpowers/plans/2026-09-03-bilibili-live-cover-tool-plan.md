# B 站直播封面获取工具 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

## Goal
实现一个本地网页 GUI（Node.js 后端 + 前端静态页面），输入房间号/uid/昵称/直播链接后获取并展示 B 站直播封面（预览 + 封面 URL + 可下载）。

## Architecture
Express 后端提供静态前端与内部 API；后端封装 B 站直播接口调用，并实现 WBI 签名（cookie+WBI）与封面字段的候选扫描抽取。前端通过 `/api/resolve` 与 `/api/cover` 拉取并渲染封面结果。

## Tech Stack
- Node.js >= 16.0.0（与 `package.json` `engines.node` 一致）
- Express (`^4.19.2`)
- Axios (`^1.7.0`)
- dotenv (`^16.4.0`)
- Jest (`^29.7.0`) + Supertest (`^7.0.0`)（测试）

## Global Constraints
- Node.js: >= 16.0.0
- 默认服务端口：`39527`（`PORT` 环境变量可覆盖；以下 Task 1 脚手架示例中的 `3000` 与 `0.1.0` 仅作历史初始草稿，实际以 `package.json` `1.0.0` 与 `src/server.js` `39527` 为准）
- WBI 签名实现来源：参照 `E:\OpenCode\PiliPlus\lib\utils\wbi_sign.dart` 的 mixinKey 表与 w_rid/wts 计算逻辑
- Cookie 输入方式：仅通过环境变量 `BILI_COOKIE`（后端读取，默认不落盘）
- 封面抽取：对 `getH5InfoByRoom` 的响应做“候选键 + 候选值 URL 形态”的扫描，而不是依赖 `bili-api.json` 对封面字段的完整枚举

---

### Task 1: 项目脚手架（Express + 前端静态页 + 测试环境）

**Files:**
- Create: `E:\OpenCode\B站直播封面获取\package.json`
- Create: `E:\OpenCode\B站直播封面获取\jest.config.js`
- Create: `E:\OpenCode\B站直播封面获取\src\server.js`
- Create: `E:\OpenCode\B站直播封面获取\src\frontend\index.html`
- Create: `E:\OpenCode\B站直播封面获取\src\frontend\app.js`
- Create: `E:\OpenCode\B站直播封面获取\src\frontend\style.css`
- Create: `E:\OpenCode\B站直播封面获取\tests\smoke.test.js`

**Interfaces:**
- Server exposes `GET /` and serves `src/frontend/*`
- Server exposes `GET /api/health` returning `{ ok: true }` (用于测试先通)

- [ ] **Step 1: Write the failing test**

```javascript
// tests/smoke.test.js
const request = require("supertest");
const express = require("express");

function makeApp() {
  const app = express();
  app.get("/api/health", (req, res) => res.json({ ok: true }));
  return app;
}

describe("smoke", () => {
  test("GET /api/health returns ok", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`

Expected: FAIL because the real server entry and jest config are not implemented yet.

- [ ] **Step 3: Write minimal implementation**

Add the following files:

```json
// package.json
{
  "name": "bilibili-live-cover-fetcher",
  "version": "0.1.0",
  "private": true,
  "type": "commonjs",
  "scripts": {
    "start": "node src/server.js",
    "dev": "node src/server.js",
    "test": "jest --runInBand"
  },
  "dependencies": {
    "axios": "^1.7.0",
    "dotenv": "^16.4.0",
    "express": "^4.19.2"
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "supertest": "^7.0.0"
  }
}
```

```js
// jest.config.js
module.exports = {
  testEnvironment: "node",
  testMatch: ["**/tests/**/*.test.js"]
};
```

```js
// src/server.js
require("dotenv").config();

const path = require("path");
const express = require("express");

const app = express();
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));

// Serve static frontend assets
const frontendDir = path.join(__dirname, "frontend");
app.use("/", express.static(frontendDir));

const port = process.env.PORT ? Number(process.env.PORT) : 3000;
// Export app for tests; only listen when run directly.
module.exports = app;
if (require.main === module) {
  app.listen(port, () => {
    console.log(`[server] listening on http://localhost:${port}`);
  });
}
```

```html
<!-- src/frontend/index.html -->
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>B 站直播封面获取</title>
    <link rel="stylesheet" href="/style.css" />
  </head>
  <body>
    <div class="container">
      <h1>B 站直播封面获取</h1>
      <label>输入：房间号/uid/昵称全名/直播链接</label>
      <input id="q" placeholder="例如：2930350 或 59438377 或 银荡星源呼呼大睡zzZ" />
      <button id="btn">获取封面</button>
      <div id="err" class="err"></div>
      <div id="result" class="result">
        <img id="cover" class="cover" alt="cover preview" />
        <div class="urlRow">
          <input id="coverUrl" readonly />
          <button id="copy">复制 URL</button>
        </div>
        <button id="download" class="download" disabled>下载封面</button>
      </div>
    </div>
    <script src="/app.js"></script>
  </body>
</html>
```

```js
// src/frontend/app.js
async function getJSON(url) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

function byId(id) {
  return document.getElementById(id);
}

const q = byId("q");
const err = byId("err");
const cover = byId("cover");
const coverUrl = byId("coverUrl");
const btn = byId("btn");
const download = byId("download");
const copy = byId("copy");

function setError(msg) {
  err.textContent = msg || "";
}

btn.addEventListener("click", async () => {
  setError("");
  const query = q.value.trim();
  if (!query) return setError("请输入内容");

  // v1: only health check placeholder; real resolve/cover will be implemented in later tasks
  try {
    const health = await getJSON("/api/health");
    if (!health.ok) throw new Error("服务异常");
    setError("后端未实现解析链路（稍后任务补齐）");
  } catch (e) {
    setError(String(e.message || e));
  }
});

copy.addEventListener("click", async () => {
  await navigator.clipboard.writeText(coverUrl.value || "");
});

download.addEventListener("click", async () => {
  // v1: download disabled until Task 3
});
```

```css
/* src/frontend/style.css */
body {
  font-family: Arial, sans-serif;
  margin: 0;
  background: #f6f7fb;
  color: #111;
}
.container {
  max-width: 760px;
  margin: 48px auto;
  background: #fff;
  padding: 20px;
  border-radius: 12px;
}
h1 {
  font-size: 20px;
}
input {
  width: 100%;
  padding: 10px;
  margin: 10px 0;
  box-sizing: border-box;
}
button {
  padding: 10px 14px;
  cursor: pointer;
}
.err {
  color: #c00;
  margin-top: 12px;
  min-height: 18px;
}
.result {
  margin-top: 16px;
}
.cover {
  max-width: 240px;
  max-height: 240px;
  display: none;
  border-radius: 10px;
}
.urlRow {
  display: flex;
  gap: 8px;
  align-items: center;
}
.urlRow input {
  flex: 1;
}
.download {
  margin-top: 10px;
}
```

```js
// tests/smoke.test.js (replace makeApp placeholder by real server health)
const request = require("supertest");
const app = require("../src/server");

describe("smoke", () => {
  test("GET /api/health returns ok", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

Run:
```bash
git add package.json jest.config.js src tests
git commit -m "feat: scaffold web GUI + health endpoint"
```

---

### Task 2: WBI 签名模块（w_rid/wts）+ 单元测试

**Files:**
- Create: `src/bilibili/wbiSign.js`
- Create: `tests/wbiSign.test.js`

**Interfaces:**
- `extractWbiMixinKey(imgKey, subKey) -> string`：给定 `imgKey + subKey` 的 64 字符串，返回 32 字符 mixinKey
- `encWbi(params, mixinKey, nowSeconds?)`：会就地修改 `params`，设置 `wts` 与 `w_rid`
- `signQueryParams(paramsObj, mixinKey, nowSeconds?) -> { ...paramsObj, wts, w_rid }`

- [ ] **Step 1: Write the failing test**

```js
// tests/wbiSign.test.js
const crypto = require("crypto");
const { extractWbiMixinKey, encWbi } = require("../src/bilibili/wbiSign");

describe("wbiSign", () => {
  test("extractWbiMixinKey produces expected length and deterministic output", () => {
    const orig = "a".repeat(64) + "b".repeat(0); // must be exactly 64
    const mixin = extractWbiMixinKey(orig);
    expect(typeof mixin).toBe("string");
    expect(mixin.length).toBe(32);
  });

  test("encWbi sets wts and w_rid using md5(queryStr + mixinKey)", () => {
    const nowSeconds = 1700000000;
    const mixinKey = "0123456789abcdef0123456789abcdef"; // 32 chars
    const params = { b: "2", a: "1" };
    encWbi(params, mixinKey, nowSeconds);

    expect(params.wts).toBe(String(nowSeconds));
    // reproduce queryStr ordering logic
    const queryPairs = Object.keys({ b: "2", a: "1" }).sort().map((k) => {
      return (
        encodeURIComponent(k) +
        "=" +
        encodeURIComponent(String({ b: "2", a: "1" }[k]).replace(/[!'()*]/g, ""))
      );
    });
    const queryStr = queryPairs.join("&");
    const expected = crypto.createHash("md5").update(queryStr + mixinKey).digest("hex");
    expect(params.w_rid).toBe(expected);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL（因为 wbiSign 模块尚未实现）

- [ ] **Step 3: Write minimal implementation**

```js
// src/bilibili/wbiSign.js
const crypto = require("crypto");

// mixinKeyEncTab 来自本地 `maibotB站弹幕插件/.../info.go`
const mixinKeyEncTab = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61,
  26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
  36, 20, 34, 44, 52
];

const chrFilter = /[!'()*]/g;

function extractWbiMixinKey(imgKeyPlusSubKey) {
  if (typeof imgKeyPlusSubKey !== "string" || imgKeyPlusSubKey.length < 64) {
    throw new Error("imgKeyPlusSubKey must be a string with length >= 64");
  }
  const codeUnits = imgKeyPlusSubKey.split("");
  const mixed = mixinKeyEncTab.map((i) => {
    return codeUnits[i];
  });
  return mixed.slice(0, 32).join("");
}

function encWbi(params, mixinKey, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!params || typeof params !== "object") throw new Error("params must be an object");
  params.wts = String(nowSeconds);

  const keys = Object.keys(params).sort();
  const queryStr = keys
    .map((k) => {
      const v = String(params[k]).replace(chrFilter, "");
      return `${encodeURIComponent(k)}=${encodeURIComponent(v)}`;
    })
    .join("&");

  const w_rid = crypto.createHash("md5").update(queryStr + mixinKey).digest("hex");
  params.w_rid = w_rid;
  return params;
}

function signQueryParams(paramsObj, mixinKey, nowSeconds) {
  const params = { ...(paramsObj || {}) };
  encWbi(params, mixinKey, nowSeconds);
  return params;
}

module.exports = { extractWbiMixinKey, encWbi, signQueryParams };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

Run:
```bash
git add src/bilibili/wbiSign.js tests/wbiSign.test.js
git commit -m "feat: implement WBI signing"
```

---

### Task 3: 房间解析（resolve）+ 封面抽取（cover extraction）+ 单元测试

**Files:**
- Create: `src/bilibili/coverExtractor.js`
- Create: `src/bilibili/liveResolvers.js`
- Create: `tests/coverExtractor.test.js`
- Create: `tests/liveResolvers.unit.test.js`

**Interfaces:**
- `extractCoverUrlFromJSON(obj) -> string | null`
- `resolveRoomIdFromRoomInit(shortId) -> { room_id, uid?, live_status? }`（网络部分在集成测试里做 mock）
- `resolveUidByUserSearch(nickname, { wbi }) -> uid`
- `resolveRoomIdByUid(uid, { cookie,wbi }) -> room_id`

- [ ] **Step 1: Write the failing test**

```js
// tests/coverExtractor.test.js
const { extractCoverUrlFromJSON } = require("../src/bilibili/coverExtractor");

describe("coverExtractor", () => {
  test("extracts cover_url from nested object", () => {
    const sample = {
      data: {
        room_info: {
          title: "t",
          anchor_info: {
            base_info: {
              uname: "x"
            },
            cover_url: "https://i0.hdslb.com/bfs/live-cover/abc.jpg"
          }
        }
      }
    };
    const url = extractCoverUrlFromJSON(sample);
    expect(url).toBe("https://i0.hdslb.com/bfs/live-cover/abc.jpg");
  });

  test("returns null when no candidate url found", () => {
    const sample = { data: { room_info: { title: "t" } } };
    expect(extractCoverUrlFromJSON(sample)).toBeNull();
  });
});
```

```js
// tests/liveResolvers.unit.test.js
const { parseRoomIdFromLiveUrl } = require("../src/bilibili/liveResolvers");

describe("liveResolvers", () => {
  test("extracts digits from live URL", () => {
    const url = "https://live.bilibili.com/2930350?spm_id_from=333.999.0.0";
    expect(parseRoomIdFromLiveUrl(url)).toBe("2930350");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL（coverExtractor/liveResolvers 尚未实现）

- [ ] **Step 3: Write minimal implementation**

```js
// src/bilibili/coverExtractor.js
function looksLikeImageUrl(s) {
  if (typeof s !== "string") return false;
  const str = s.trim();
  if (!/^https?:\/\//i.test(str)) return false;
  if (/\.(jpg|jpeg|png|webp)(\?|#|$)/i.test(str)) return true;
  // fallback heuristic: hdslb/bfs/live-cover like path
  if (/hdslb\.com\/.*live-cover/i.test(str)) return true;
  return str.length >= 30 && /\/bfs\/.*\.(jpg|jpeg|png|webp)/i.test(str);
}

function keyMatchesCover(k) {
  return /(cover|cover_url|face|pic|image|avatar|liveCover|roomCover)/i.test(k);
}

function walk(obj, visit) {
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      visit(k, v);
      if (v && typeof v === "object") walk(v, visit);
    }
  }
}

function extractCoverUrlFromJSON(obj) {
  const candidates = [];
  const pushCandidate = (url, key) => {
    if (!looksLikeImageUrl(url)) return;
    let score = 0;
    const lower = key.toLowerCase();
    if (lower.includes("cover_url") || lower === "cover") score += 50;
    if (lower.includes("cover")) score += 30;
    if (lower.includes("face") || lower.includes("avatar")) score += 10;
    if (url.startsWith("https://")) score += 10;
    if (url.length > 40) score += 5;
    candidates.push({ url, score });
  };

  // Collect candidate urls
  const visit = (k, v) => {
    if (!keyMatchesCover(k)) return;
    if (typeof v === "string") pushCandidate(v, k);
    else if (Array.isArray(v)) {
      for (const item of v) {
        if (typeof item === "string") pushCandidate(item, k);
      }
    }
  };
  // eslint-disable-next-line no-constant-condition
  (function dfs(x) {
    if (!x || typeof x !== "object") return;
    for (const [k, v] of Object.entries(x)) {
      visit(k, v);
      if (v && typeof v === "object") dfs(v);
    }
  })(obj);

  candidates.sort((a, b) => b.score - a.score);
  return candidates.length ? candidates[0].url : null;
}

module.exports = { extractCoverUrlFromJSON };
```

```js
// src/bilibili/liveResolvers.js
function parseRoomIdFromLiveUrl(liveUrl) {
  if (typeof liveUrl !== "string") return null;
  const m = liveUrl.match(/live\.bilibili\.com\/(\d+)/);
  return m ? m[1] : null;
}

module.exports = { parseRoomIdFromLiveUrl };
```

> 注：网络相关 resolver（room_init/getInfoByUser/search/all/v2/getH5InfoByRoom）在 Task 4 与集成测试中实现/Mock。

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

Run:
```bash
git add src/bilibili/coverExtractor.js src/bilibili/liveResolvers.js tests/coverExtractor.test.js tests/liveResolvers.unit.test.js
git commit -m "feat: implement cover extraction + url parsing"
```

---

### Task 4: 后端 API 路由 `/api/resolve` + `/api/cover` + 前端接入 + 路由测试（mock 外部请求）

**Files:**
- Create: `src/bilibili/bilibiliClient.js`
- Create: `src/bilibili/resolveRoomIdNetwork.js`
- Modify: `src/server.js`
- Modify: `src/frontend/app.js`
- Create: `tests/routes.api.test.js`

**Interfaces:**
- `GET /api/resolve?q=...&kind=auto`
  - 返回：`{ room_id, uid?, title?, live_status?, strategy }`
- `GET /api/cover?room_id=...`
  - 返回：`{ cover_url }`（或 `{ cover_url, image_base64 }`，v1 先只返回 URL）

- [ ] **Step 1: Write the failing test**

```js
// tests/routes.api.test.js
const request = require("supertest");
const app = require("../src/server");

describe("api routes", () => {
  test("GET /api/resolve returns 400 when q missing", async () => {
    const res = await request(app).get("/api/resolve");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ type: "INVALID_INPUT", message: "missing q" });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL（真实 routes 尚未实现）

- [ ] **Step 3: Write minimal implementation**

实现要点（v1）：
1. `/api/resolve` 做输入识别：
   - 自动识别 `live_url`（包含 `live.bilibili.com/<digits>`）
   - 全数字短号/uid：用长度启发式（短号通常较短）
   - 其他当作 `nickname`
2. `getH5InfoByRoom` 取封面时：
   - 用 `BILI_COOKIE`（如存在）+ WBI signing 尝试必要接口
   - 如果失败，返回 SIGNING_FAILED 或 UPSTREAM_FAILED，并在 message 中提示用户补 cookie
3. cover 抽取：把 `getH5InfoByRoom` 返回 JSON 交给 `extractCoverUrlFromJSON`

在实现中实际使用的网络端点（后续提交已优化 `uid` 查询链路并补充图片代理）：
- `/room/v1/Room/room_init`（短号/房间号 -> `room_id` / `uid`）
- `/live_user/v1/Master/info`（`uid` -> `room_id`，无需 WBI 与 Cookie）
- `/x/web-interface/wbi/search/all/v2`（`nickname` -> 搜索结果 `uid`，需要 WBI）
- `/xlive/web-room/v1/index/getH5InfoByRoom`（`room_id` -> `room_info` / `anchor_info` -> 封面与标题/主播名）
- 内部端点 `GET /api/proxy-image?url=...`（服务端代拉 B 站图片并附带 `Referer: https://live.bilibili.com/` 绕过防盗链）

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

Run:
```bash
git add src tests
git commit -m "feat: implement /api/resolve and /api/cover (v1)"
```

---

### Task 5: 在本机手动验证（你给的测试用例）+ 轻量错误信息优化

**Files:**
- Modify: `src/frontend/app.js`（仅优化提示文本）

测试用例：
- nickname：`银荡星源呼呼大睡zzZ`
- uid：`59438377`
- room_id：`2930350`

验证点：
1. `room_id` 直连能看到封面预览/URL
2. `uid`/`nickname` 若需要 cookie/WBI，错误信息明确告诉如何设置 `BILI_COOKIE`

> 此任务以手动验证为主，不强制新自动化测试。

