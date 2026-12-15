import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "./client";

function mockFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("ApiClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const client = (token: string | null = "id-token") =>
    new ApiClient({ baseUrl: "/api/v1", getIdToken: () => token });

  it("lists images with the user's ID token", async () => {
    const fetchMock = mockFetch({ images: [] });

    await expect(client().getImages()).resolves.toEqual({ images: [] });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/images");
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer id-token",
    );
  });

  it("sends presign requests as a form", async () => {
    const fetchMock = mockFetch({ url: "https://s3", data: {} });

    await client().presign({
      name: "photo.jpg",
      latitude: "45.5",
      longitude: "-122.6",
      taken_at: "1714000000",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/presign");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(new URLSearchParams(init.body).get("name")).toBe("photo.jpg");
  });

  it("pings without a token", async () => {
    const fetchMock = mockFetch({ text: "ok", timestamp: "now" });

    await expect(client(null).ping()).resolves.toEqual({
      text: "ok",
      timestamp: "now",
    });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/ping");
  });

  it("refuses authenticated calls when signed out", async () => {
    mockFetch({});
    await expect(client(null).getImages()).rejects.toThrow(
      "User is not authenticated",
    );
  });

  it("throws on error responses", async () => {
    mockFetch({ error: "nope" }, 500);
    await expect(client().getImages()).rejects.toThrow(
      "API request failed: 500",
    );
  });
});
