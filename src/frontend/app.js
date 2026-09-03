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
