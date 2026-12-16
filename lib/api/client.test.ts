import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient, type CreatePhotoResponse } from "./client";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse(body, status));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const pendingPhoto = {
  id: "photo-1",
  name: "photo.jpg",
  latitude: 45.5,
  longitude: -122.6,
  taken_at: "2024-04-24T22:13:20Z",
  created_at: "2024-04-25T08:00:00Z",
  status: "pending" as const,
};

const created: CreatePhotoResponse = {
  photo: pendingPhoto,
  upload: {
    url: "https://bucket.s3.amazonaws.com/",
    fields: { key: "user-1/photo-1", policy: "p" },
    max_bytes: 1024,
    expires_at: "2024-04-25T09:00:00Z",
  },
};

describe("ApiClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const client = (token: string | null = "id-token") =>
    new ApiClient({ baseUrl: "/api/v1", getIdToken: () => token });

  it("lists photos with the user's ID token", async () => {
    const fetchMock = mockFetch({ photos: [] });

    await expect(client().listPhotos()).resolves.toEqual({ photos: [] });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/photos");
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer id-token",
    );
  });

  it("gets one photo", async () => {
    const fetchMock = mockFetch(pendingPhoto);

    await expect(client().getPhoto("photo-1")).resolves.toEqual(pendingPhoto);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/photos/photo-1");
  });

  it("creates photos with a JSON body", async () => {
    const fetchMock = mockFetch(created, 201);

    await expect(
      client().createPhoto({
        name: "photo.jpg",
        latitude: 45.5,
        longitude: -122.6,
        taken_at: "2024-04-24T22:13:20Z",
      }),
    ).resolves.toEqual(created);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/photos");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(JSON.parse(init.body)).toEqual({
      name: "photo.jpg",
      latitude: 45.5,
      longitude: -122.6,
      taken_at: "2024-04-24T22:13:20Z",
    });
  });

  it("deletes photos", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(client().deletePhoto("photo-1")).resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/photos/photo-1");
    expect(init.method).toBe("DELETE");
  });

  it("creates a photo, then uploads its file to S3 with the file last", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(created, 201))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const file = new File(["jpeg"], "photo.jpg", { type: "image/jpeg" });

    await expect(
      client().uploadPhoto(
        {
          name: "photo.jpg",
          latitude: 45.5,
          longitude: -122.6,
          taken_at: "2024-04-24T22:13:20Z",
        },
        file,
      ),
    ).resolves.toEqual(pendingPhoto);

    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(created.upload.url);
    expect(init.method).toBe("POST");
    const form = init.body as FormData;
    expect(Array.from(form.keys())).toEqual(["key", "policy", "file"]);
    expect(form.get("key")).toBe("user-1/photo-1");
  });

  it("refuses files over the upload limit", async () => {
    const fetchMock = mockFetch({});
    const file = new File(["x".repeat(2048)], "big.jpg");

    await expect(client().uploadFile(created.upload, file)).rejects.toThrow(
      "upload limit",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws when the S3 upload fails", async () => {
    mockFetch({}, 403);
    const file = new File(["jpeg"], "photo.jpg");

    await expect(client().uploadFile(created.upload, file)).rejects.toThrow(
      "S3 upload failed: 403",
    );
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
    await expect(client(null).listPhotos()).rejects.toThrow(
      "User is not authenticated",
    );
  });

  it("throws on error responses", async () => {
    mockFetch({ error: "nope" }, 500);
    await expect(client().listPhotos()).rejects.toThrow(
      "API request failed: 500",
    );
  });

  it("polls a photo until it is ready", async () => {
    vi.useFakeTimers();
    const ready = { ...pendingPhoto, status: "ready" as const };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(pendingPhoto))
      .mockResolvedValueOnce(jsonResponse(pendingPhoto))
      .mockResolvedValueOnce(jsonResponse(ready));
    vi.stubGlobal("fetch", fetchMock);

    const result = client().waitForReady("photo-1", { intervalMs: 500 });
    await vi.runAllTimersAsync();

    await expect(result).resolves.toEqual(ready);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toBe("/api/v1/photos/photo-1");
  });

  it("polls more slowly over time, and gives up at the timeout", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => jsonResponse(pendingPhoto));
    vi.stubGlobal("fetch", fetchMock);

    const result = client().waitForReady("photo-1", {
      timeoutMs: 10_000,
      intervalMs: 1000,
      maxIntervalMs: 2000,
    });
    await vi.runAllTimersAsync();

    await expect(result).resolves.toEqual(pendingPhoto);
    // Polls at 0s, then after waits of 1s, 1.5s, 2s, 2s and 2s (8.5s); another 2s would pass
    // the timeout.
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
});
