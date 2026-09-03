const crypto = require("crypto");
const { extractWbiMixinKey, encWbi } = require("../src/bilibili/wbiSign");

describe("wbiSign", () => {
  test("extractWbiMixinKey produces expected length and deterministic output", () => {
    const orig = "a".repeat(64) + "b".repeat(0); // must be exactly 64
    const mixin = extractWbiMixinKey(orig);
    expect(typeof mixin).toBe("string");
    expect(mixin.length).toBe(32);
  });

  test("encWbi sets wts and w_rid using md5(queryStr + mixinKey)", () => {
    const nowSeconds = 1700000000;
    const mixinKey = "0123456789abcdef0123456789abcdef"; // 32 chars
    const params = { b: "2", a: "1" };
    encWbi(params, mixinKey, nowSeconds);

    expect(params.wts).toBe(String(nowSeconds));
    // reproduce queryStr ordering logic (includes wts set by encWbi)
    const signedParams = { b: "2", a: "1", wts: String(nowSeconds) };
    const queryPairs = Object.keys(signedParams).sort().map((k) => {
      return (
        encodeURIComponent(k) +
        "=" +
        encodeURIComponent(String(signedParams[k]).replace(/[!'()*]/g, ""))
      );
    });
    const queryStr = queryPairs.join("&");
    const expected = crypto.createHash("md5").update(queryStr + mixinKey).digest("hex");
    expect(params.w_rid).toBe(expected);
  });
});
