const crypto = require("crypto");

// mixinKeyEncTab from maibotB站弹幕插件/.../blivedm-go/api/info.go
const mixinKeyEncTab = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
  61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
  36, 20, 34, 44, 52,
];

const chrFilter = /[!'()*]/g;

function extractWbiMixinKey(imgKeyPlusSubKey) {
  if (typeof imgKeyPlusSubKey !== "string" || imgKeyPlusSubKey.length < 64) {
    throw new Error("imgKeyPlusSubKey must be a string with length >= 64");
  }
  const codeUnits = imgKeyPlusSubKey.split("");
  const mixed = mixinKeyEncTab.map((i) => codeUnits[i]);
  return mixed.slice(0, 32).join("");
}

function encWbi(params, mixinKey, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!params || typeof params !== "object") {
    throw new Error("params must be an object");
  }
  params.wts = String(nowSeconds);

  const keys = Object.keys(params).sort();
  const queryStr = keys
    .map((k) => {
      const v = String(params[k]).replace(chrFilter, "");
      return `${encodeURIComponent(k)}=${encodeURIComponent(v)}`;
    })
    .join("&");

  const w_rid = crypto.createHash("md5").update(queryStr + mixinKey).digest("hex");
  params.w_rid = w_rid;
  return params;
}

function signQueryParams(paramsObj, mixinKey, nowSeconds) {
  const params = { ...(paramsObj || {}) };
  encWbi(params, mixinKey, nowSeconds);
  return params;
}

module.exports = { extractWbiMixinKey, encWbi, signQueryParams };
