const request = require("supertest");
const app = require("../src/server");

describe("api routes", () => {
  test("GET /api/resolve returns 400 when q missing", async () => {
    const res = await request(app).get("/api/resolve");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ type: "INVALID_INPUT", message: "missing q" });
  });

  test("GET /api/cover returns 400 when room_id missing", async () => {
    const res = await request(app).get("/api/cover");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ type: "INVALID_INPUT", message: "missing room_id" });
  });
});
