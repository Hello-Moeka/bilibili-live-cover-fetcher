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

function showCover(url) {
  if (!url) {
    cover.style.display = "none";
    cover.removeAttribute("src");
    coverUrl.value = "";
    download.disabled = true;
    return;
  }
  cover.src = url;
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
  await navigator.clipboard.writeText(coverUrl.value || "");
});

download.addEventListener("click", async () => {
  const url = coverUrl.value;
  if (!url) return;
  const a = document.createElement("a");
  a.href = url;
  a.download = "cover.jpg";
  a.target = "_blank";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
});
