const axios = require("axios");
const { extractWbiMixinKey, signQueryParams } = require("./wbiSign");

const NAV_URL = "https://api.bilibili.com/x/web-interface/nav";

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: "https://www.bilibili.com/",
  Origin: "https://www.bilibili.com",
};

let cachedMixinKey = null;
let mixinKeyPromise = null;

function getCookie() {
  return process.env.BILI_COOKIE || "";
}

function extractKeyFromWbiUrl(url) {
  if (!url || typeof url !== "string") return "";
  let pathname = url;
  try {
    pathname = new URL(url).pathname;
  } catch {
    // keep raw string fallback
  }
  const base = pathname.split("/").pop() || "";
  return base.replace(/\.(png|jpg|jpeg|webp)$/i, "");
}

async function fetchMixinKeyFromNav() {
  const headers = { ...DEFAULT_HEADERS };
  const cookie = getCookie();
  if (cookie) headers.Cookie = cookie;

  const res = await axios.get(NAV_URL, { headers, validateStatus: () => true });
  if (res.status !== 200 || !res.data) {
    const msg =
      (res.data && (res.data.message || res.data.msg)) ||
      `nav request failed (HTTP ${res.status})`;
    const err = new Error(msg);
    err.type = "SIGNING_FAILED";
    throw err;
  }

  // nav returns code=-101 when not logged in, but wbi_img is still present
  const wbiImg = res.data.data && res.data.data.wbi_img;
  if (!wbiImg || !wbiImg.img_url || !wbiImg.sub_url) {
    const err = new Error("nav response missing wbi_img; set BILI_COOKIE if blocked");
    err.type = "SIGNING_FAILED";
    throw err;
  }

  const imgKey = extractKeyFromWbiUrl(wbiImg.img_url);
  const subKey = extractKeyFromWbiUrl(wbiImg.sub_url);
  const combined = imgKey + subKey;
  if (combined.length < 64) {
    const err = new Error("failed to extract wbi mixin key from nav");
    err.type = "SIGNING_FAILED";
    throw err;
  }

  return extractWbiMixinKey(combined);
}

async function getMixinKey() {
  if (cachedMixinKey) return cachedMixinKey;
  if (!mixinKeyPromise) {
    mixinKeyPromise = fetchMixinKeyFromNav()
      .then((key) => {
        cachedMixinKey = key;
        return key;
      })
      .catch((err) => {
        mixinKeyPromise = null;
        throw err;
      });
  }
  return mixinKeyPromise;
}

function clearMixinKeyCache() {
  cachedMixinKey = null;
  mixinKeyPromise = null;
}

async function bilibiliGet(url, { params = {}, wbi = false } = {}) {
  const headers = { ...DEFAULT_HEADERS };
  const cookie = getCookie();
  if (cookie) headers.Cookie = cookie;

  let finalParams = { ...(params || {}) };
  if (wbi) {
    const mixinKey = await getMixinKey();
    finalParams = signQueryParams(finalParams, mixinKey);
  }

  const res = await axios.get(url, {
    params: finalParams,
    headers,
    validateStatus: () => true,
  });
  return res;
}

function checkBilibiliResponse(res, context) {
  if (res.status !== 200) {
    const err = new Error(`${context}: HTTP ${res.status}`);
    err.type = "UPSTREAM_FAILED";
    throw err;
  }
  if (!res.data || typeof res.data.code !== "number") {
    const err = new Error(`${context}: invalid upstream response`);
    err.type = "UPSTREAM_FAILED";
    throw err;
  }
  if (res.data.code !== 0) {
    const msg = res.data.message || res.data.msg || `${context}: upstream code ${res.data.code}`;
    const err = new Error(msg);
    err.type = res.data.code === -352 || res.data.code === -412 ? "SIGNING_FAILED" : "UPSTREAM_FAILED";
    throw err;
  }
  return res.data;
}

module.exports = {
  bilibiliGet,
  getMixinKey,
  clearMixinKeyCache,
  checkBilibiliResponse,
  extractKeyFromWbiUrl,
  NAV_URL,
};
