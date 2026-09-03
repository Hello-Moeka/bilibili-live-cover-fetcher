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
    const status = type === "INVALID_INPUT" ? 400 : 502;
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
