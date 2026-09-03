const { parseRoomIdFromLiveUrl } = require("./liveResolvers");
const { extractCoverUrlFromJSON } = require("./coverExtractor");
const { bilibiliGet, checkBilibiliResponse } = require("./bilibiliClient");

const LIVE_BASE = "https://api.live.bilibili.com";
const API_BASE = "https://api.bilibili.com";

function extractRoomIdFromJSON(obj) {
  if (!obj || typeof obj !== "object") return null;
  const data = obj.data;
  if (!data || typeof data !== "object") return null;

  if (data.room_id != null && data.room_id !== 0) return String(data.room_id);
  if (data.room_info && data.room_info.room_id != null) {
    return String(data.room_info.room_id);
  }
  if (data.room_info && data.room_info.id != null) {
    return String(data.room_info.id);
  }
  return null;
}

function extractUidFromSearchJSON(obj) {
  if (!obj || typeof obj !== "object") return null;

  const result = obj.data && obj.data.result;
  if (!Array.isArray(result)) return null;

  for (const group of result) {
    const items = group && (group.data || group.items);
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      if (item.mid != null) return String(item.mid);
      if (item.uid != null) return String(item.uid);
    }
  }

  const visited = new WeakSet();
  const dfs = (node) => {
    if (!node || typeof node !== "object") return null;
    if (visited.has(node)) return null;
    visited.add(node);

    for (const [k, v] of Object.entries(node)) {
      if (/^(mid|uid)$/i.test(k) && (typeof v === "number" || /^\d+$/.test(String(v)))) {
        return String(v);
      }
      if (v && typeof v === "object") {
        const found = dfs(v);
        if (found) return found;
      }
    }
    return null;
  };

  return dfs(obj);
}

function pickTitle(data) {
  if (!data || typeof data !== "object") return undefined;
  const info = data.room_info || data;
  return (
    info.title ||
    info.room_title ||
    info.live_title ||
    info.name ||
    undefined
  );
}

function pickLiveStatus(data) {
  if (!data || typeof data !== "object") return undefined;
  const info = data.room_info || data;
  const status = info.live_status ?? info.liveStatus;
  return status === undefined ? undefined : Number(status);
}

async function resolveRoomByRoomInit(input) {
  const res = await bilibiliGet(`${LIVE_BASE}/room/v1/Room/room_init`, {
    params: { id: input },
  });
  const body = checkBilibiliResponse(res, "room_init");
  const room_id = body.data && body.data.room_id != null ? String(body.data.room_id) : null;
  if (!room_id) {
    const err = new Error("room_init did not return room_id");
    err.type = "UPSTREAM_FAILED";
    throw err;
  }
  return {
    room_id,
    uid: body.data.uid != null ? String(body.data.uid) : undefined,
    live_status:
      body.data.live_status != null ? Number(body.data.live_status) : undefined,
    title: pickTitle(body.data),
    strategy: "room_init",
  };
}

async function resolveRoomByUid(uid) {
  // Use xlive getInfoByUser — no WBI / no cookie needed
  const res = await bilibiliGet(
    `${LIVE_BASE}/xlive/web-room/v1/index/getInfoByUser`,
    { params: { uid } }
  );
  const body = checkBilibiliResponse(res, "getInfoByUser");
  const data = body.data || {};

  // Try multiple paths where room_id could live
  const info = data.info || {};
  const roomInfo = info.room_info || data.room_info || {};
  const room_id =
    (roomInfo.room_id != null && roomInfo.room_id !== 0 && String(roomInfo.room_id)) ||
    (roomInfo.id != null && roomInfo.id !== 0 && String(roomInfo.id)) ||
    (data.room_id != null && data.room_id !== 0 && String(data.room_id)) ||
    null;

  if (!room_id) {
    const err = new Error("该用户没有直播间");
    err.type = "RESOLVE_FAILED";
    throw err;
  }

  return {
    room_id,
    uid: String(uid),
    live_status: roomInfo.live_status != null ? Number(roomInfo.live_status) : undefined,
    title: pickTitle(roomInfo) || pickTitle(data) || undefined,
    strategy: "getInfoByUser",
  };
}

async function resolveRoomByNickname(nickname) {
  const res = await bilibiliGet(`${API_BASE}/x/web-interface/wbi/search/all/v2`, {
    params: { keyword: nickname, page: "1" },
    wbi: true,
  });
  const body = checkBilibiliResponse(res, "search/all/v2");
  const uid = extractUidFromSearchJSON(body);
  if (!uid) {
    const err = new Error(`no uid found for nickname: ${nickname}`);
    err.type = "UPSTREAM_FAILED";
    throw err;
  }
  const resolved = await resolveRoomByUid(uid);
  return { ...resolved, strategy: "search+getInfoByUser" };
}

async function getH5InfoByRoom(room_id) {
  const res = await bilibiliGet(`${LIVE_BASE}/xlive/web-room/v1/index/getH5InfoByRoom`, {
    params: { room_id },
  });
  return checkBilibiliResponse(res, "getH5InfoByRoom");
}

async function getCoverByRoomId(room_id) {
  const body = await getH5InfoByRoom(room_id);
  const cover_url = extractCoverUrlFromJSON(body);
  if (!cover_url) {
    const err = new Error(
      "cover not found in getH5InfoByRoom response; try setting BILI_COOKIE"
    );
    err.type = "UPSTREAM_FAILED";
    throw err;
  }

  const data = body.data || {};
  const title = pickTitle(data) || undefined;
  const anchorInfo = data.anchor_info || {};
  const baseInfo = anchorInfo.base_info || {};
  const anchor_name = baseInfo.uname || baseInfo.name || undefined;
  const live_status = pickLiveStatus(data);

  return { cover_url, title, anchor_name, live_status };
}

function detectKind(input) {
  const fromUrl = parseRoomIdFromLiveUrl(input);
  if (fromUrl) return { kind: "room_id", value: fromUrl };

  if (/^\d+$/.test(input)) {
    return input.length <= 7
      ? { kind: "room_id", value: input }
      : { kind: "uid", value: input };
  }

  return { kind: "nickname", value: input };
}

async function resolveQuery(q, kind = "auto") {
  const trimmed = String(q).trim();
  let effectiveKind = kind;
  let value = trimmed;

  if (kind === "auto") {
    const detected = detectKind(trimmed);
    effectiveKind = detected.kind;
    value = detected.value;
  } else if (kind === "room_id") {
    const fromUrl = parseRoomIdFromLiveUrl(trimmed);
    value = fromUrl || trimmed;
  }

  switch (effectiveKind) {
    case "room_id":
      return resolveRoomByRoomInit(value);
    case "uid":
      return resolveRoomByUid(value);
    case "nickname":
      return resolveRoomByNickname(trimmed);
    default: {
      const err = new Error(`unsupported kind: ${kind}`);
      err.type = "INVALID_INPUT";
      throw err;
    }
  }
}

module.exports = {
  resolveRoomByRoomInit,
  resolveRoomByUid,
  resolveRoomByNickname,
  getH5InfoByRoom,
  getCoverByRoomId,
  resolveQuery,
  extractRoomIdFromJSON,
  extractUidFromSearchJSON,
  detectKind,
};
