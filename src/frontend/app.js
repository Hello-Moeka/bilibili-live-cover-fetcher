async function getJSON(url) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) {
    const msg = data.message || data.type || `HTTP ${res.status}`;
    throw new Error(msg);
  }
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

// Store the original Bilibili URL for copy; use proxy for display/download
let originalCoverUrl = "";

function proxyUrl(url) {
  return `/api/proxy-image?url=${encodeURIComponent(url)}`;
}

function showCover(url) {
  if (!url) {
    cover.style.display = "none";
    cover.removeAttribute("src");
    coverUrl.value = "";
    download.disabled = true;
    originalCoverUrl = "";
    return;
  }
  originalCoverUrl = url;
  cover.src = proxyUrl(url);
  cover.style.display = "block";
  coverUrl.value = url;
  download.disabled = false;
}

btn.addEventListener("click", async () => {
  setError("");
  showCover("");

  const query = q.value.trim();
  if (!query) return setError("请输入内容");

  try {
    const resolved = await getJSON(
      `/api/resolve?q=${encodeURIComponent(query)}&kind=auto`
    );
    if (!resolved.room_id) throw new Error("未能解析 room_id");

    const coverData = await getJSON(
      `/api/cover?room_id=${encodeURIComponent(resolved.room_id)}`
    );
    if (!coverData.cover_url) throw new Error("未能获取封面 URL");

    showCover(coverData.cover_url);
  } catch (e) {
    setError(String(e.message || e));
  }
});

copy.addEventListener("click", async () => {
  await navigator.clipboard.writeText(originalCoverUrl || coverUrl.value || "");
});

download.addEventListener("click", async () => {
  if (!originalCoverUrl) return;
  try {
    const resp = await fetch(proxyUrl(originalCoverUrl));
    const blob = await resp.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = "cover.jpg";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  } catch (e) {
    setError("下载失败: " + e.message);
  }
});
