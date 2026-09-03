function looksLikeImageUrl(s) {
  if (typeof s !== "string") return false;
  const str = s.trim();
  if (!/^https?:\/\//i.test(str)) return false;
  // Common image extensions
  if (/\.(jpg|jpeg|png|webp)(\?|#|$)/i.test(str)) return true;
  // Bilibili live cover paths often include "live-cover" + image file
  if (/hdslb\.com\/.*live-cover/i.test(str) && /\.(jpg|jpeg|png|webp)/i.test(str)) return true;
  return false;
}

function keyMatchesCover(k) {
  if (typeof k !== "string") return false;
  return /(cover|cover_url|face|pic|image|avatar|liveCover|roomCover)/i.test(k);
}

function scoreCandidate(url, key) {
  const lower = String(key || "").toLowerCase();
  let score = 0;

  if (lower.includes("cover_url")) score += 120;
  if (lower === "cover" || lower.includes("cover")) score += 80;
  if (lower.includes("face") || lower.includes("avatar")) score += 50;

  if (/\/live-cover/i.test(url)) score += 30;
  if (/\/bfs\//i.test(url)) score += 8;
  if (/^https:\/\//i.test(url)) score += 5;
  if (url.length > 45) score += 5;

  return score;
}

function extractCoverUrlFromJSON(obj) {
  if (!obj || typeof obj !== "object") return null;

  const candidates = [];
  const visited = new WeakSet();

  const maybeAdd = (key, value) => {
    if (!keyMatchesCover(key)) return;
    if (typeof value === "string") {
      if (!looksLikeImageUrl(value)) return;
      candidates.push({ url: value, score: scoreCandidate(value, key) });
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) maybeAdd(key, item);
    }
  };

  const dfs = (node) => {
    if (!node || typeof node !== "object") return;
    if (visited.has(node)) return;
    visited.add(node);

    for (const [k, v] of Object.entries(node)) {
      maybeAdd(k, v);
      if (v && typeof v === "object") dfs(v);
    }
  };

  dfs(obj);

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.url || "").length - (a.url || "").length;
  });

  return candidates.length ? candidates[0].url : null;
}

module.exports = { extractCoverUrlFromJSON };

