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

const roomInput = byId("room");
const uidInput = byId("uid");
const nicknameInput = byId("nickname");
const errEl = byId("err");
const cover = byId("cover");
const coverUrl = byId("coverUrl");
const btn = byId("btn");
const download = byId("download");
const copy = byId("copy");
const titleBar = byId("titleBar");

function setError(msg) {
  errEl.textContent = msg || "";
}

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

function showTitle(title, anchorName) {
  if (!title && !anchorName) {
    titleBar.style.display = "none";
    titleBar.innerHTML = "";
    return;
  }
  let html = "";
  if (title) html += `<span class="room-title">${escapeHtml(title)}</span>`;
  if (anchorName) html += `<span class="anchor-name">（${escapeHtml(anchorName)}）</span>`;
  titleBar.innerHTML = html;
  titleBar.style.display = "block";
}

function escapeHtml(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

function getQuery() {
  const room = roomInput.value.trim();
  if (room) return { q: room, kind: "room_id" };

  const uid = uidInput.value.trim();
  if (uid) return { q: uid, kind: "uid" };

  const nick = nicknameInput.value.trim();
  if (nick) return { q: nick, kind: "nickname" };

  return null;
}

async function doFetch() {
  setError("");
  showCover("");
  showTitle("", "");

  const query = getQuery();
  if (!query) return setError("请至少填写一个输入框");

  btn.disabled = true;
  btn.textContent = "加载中…";

  try {
    const resolved = await getJSON(
      `/api/resolve?q=${encodeURIComponent(query.q)}&kind=${query.kind}`
    );
    if (!resolved.room_id) throw new Error("未能解析 room_id");

    const coverData = await getJSON(
      `/api/cover?room_id=${encodeURIComponent(resolved.room_id)}`
    );
    if (!coverData.cover_url) throw new Error("未能获取封面 URL");

    showCover(coverData.cover_url);
    showTitle(coverData.title, coverData.anchor_name);
  } catch (e) {
    setError(String(e.message || e));
  } finally {
    btn.disabled = false;
    btn.textContent = "获取封面";
  }
}

btn.addEventListener("click", doFetch);

// Enter key in any input triggers fetch
[roomInput, uidInput, nicknameInput].forEach((el) => {
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      doFetch();
    }
  });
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

roomInput.focus();
