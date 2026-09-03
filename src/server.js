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
