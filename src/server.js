require("dotenv").config();

const path = require("path");
const express = require("express");
const { resolveQuery, getCoverByRoomId } = require("./bilibili/resolveRoomIdNetwork");

const app = express();
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.get("/api/resolve", async (req, res) => {
  const q = req.query.q;
  if (q === undefined || q === null || String(q).trim() === "") {
    return res.status(400).json({ type: "INVALID_INPUT", message: "missing q" });
  }

  const kind = req.query.kind || "auto";
  try {
    const result = await resolveQuery(String(q), kind);
    return res.json(result);
  } catch (err) {
    const type = err.type || "UPSTREAM_FAILED";
    const status = type === "INVALID_INPUT" ? 400 : type === "RESOLVE_FAILED" ? 404 : 502;
    let message = err.message || "upstream request failed";
    if (type === "SIGNING_FAILED" && !process.env.BILI_COOKIE) {
      message += " (hint: set BILI_COOKIE env var)";
    }
    return res.status(status).json({ type, message });
  }
});

app.get("/api/cover", async (req, res) => {
  const room_id = req.query.room_id;
  if (room_id === undefined || room_id === null || String(room_id).trim() === "") {
    return res.status(400).json({ type: "INVALID_INPUT", message: "missing room_id" });
  }

  try {
    const result = await getCoverByRoomId(String(room_id).trim());
    return res.json(result);
  } catch (err) {
    const type = err.type || "UPSTREAM_FAILED";
    const status = type === "INVALID_INPUT" ? 400 : 502;
    let message = err.message || "failed to fetch cover";
    if (type === "SIGNING_FAILED" && !process.env.BILI_COOKIE) {
      message += " (hint: set BILI_COOKIE env var)";
    }
    return res.status(status).json({ type, message });
  }
});

// Proxy Bilibili images to bypass Referer anti-hotlink
const axios = require("axios");
app.get("/api/proxy-image", async (req, res) => {
  const url = req.query.url;
  if (!url || !/^https?:\/\//i.test(url)) {
    return res.status(400).json({ type: "INVALID_INPUT", message: "missing or invalid url" });
  }
  try {
    const upstream = await axios.get(url, {
      responseType: "arraybuffer",
      headers: {
        Referer: "https://live.bilibili.com/",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
      timeout: 15000,
    });
    const ct = upstream.headers["content-type"] || "image/jpeg";
    res.set("Content-Type", ct);
    res.set("Cache-Control", "public, max-age=86400");
    res.send(upstream.data);
  } catch (e) {
    res.status(502).json({ type: "UPSTREAM_FAILED", message: "failed to proxy image" });
  }
});

// Serve static frontend assets
const frontendDir = path.join(__dirname, "frontend");
app.use("/", express.static(frontendDir));

const port = process.env.PORT ? Number(process.env.PORT) : 39527;
// Export app for tests; only listen when run directly.
module.exports = app;
if (require.main === module) {
  app.listen(port, () => {
    console.log(`[server] listening on http://localhost:${port}`);
  });
}
