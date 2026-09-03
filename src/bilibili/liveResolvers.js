function parseRoomIdFromLiveUrl(liveUrl) {
  if (liveUrl === null || liveUrl === undefined) return null;
  if (typeof liveUrl === "number") return String(liveUrl);
  if (typeof liveUrl !== "string") return null;

  const s = liveUrl.trim();
  if (/^\d+$/.test(s)) return s;

  const m = s.match(/live\.bilibili\.com\/(\d+)/i);
  return m ? m[1] : null;
}

module.exports = { parseRoomIdFromLiveUrl };

