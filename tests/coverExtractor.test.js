const { extractCoverUrlFromJSON } = require("../src/bilibili/coverExtractor");

describe("coverExtractor", () => {
  test("extracts cover_url from nested object", () => {
    const sample = {
      data: {
        room_info: {
          title: "t",
          anchor_info: {
            base_info: {
              uname: "x",
            },
            cover_url: "https://i0.hdslb.com/bfs/live-cover/abc.jpg",
          },
        },
      },
    };
    const url = extractCoverUrlFromJSON(sample);
    expect(url).toBe("https://i0.hdslb.com/bfs/live-cover/abc.jpg");
  });

  test("returns null when no candidate url found", () => {
    const sample = { data: { room_info: { title: "t" } } };
    expect(extractCoverUrlFromJSON(sample)).toBeNull();
  });

  test("falls back to face/avatar-like keys", () => {
    const sample = {
      data: {
        room_info: {
          anchor_info: {
            face: "https://i0.hdslb.com/bfs/live-cover/face.png",
          },
        },
      },
    };
    const url = extractCoverUrlFromJSON(sample);
    expect(url).toBe("https://i0.hdslb.com/bfs/live-cover/face.png");
  });
});

