const { parseRoomIdFromLiveUrl } = require("../src/bilibili/liveResolvers");

describe("liveResolvers", () => {
  test("extracts digits from live URL", () => {
    const url = "https://live.bilibili.com/2930350?spm_id_from=333.999.0.0";
    expect(parseRoomIdFromLiveUrl(url)).toBe("2930350");
  });

  test("accepts pure room id string", () => {
    expect(parseRoomIdFromLiveUrl("2930350")).toBe("2930350");
  });

  test("returns null for invalid input", () => {
    expect(parseRoomIdFromLiveUrl("not-a-room")).toBeNull();
  });
});

