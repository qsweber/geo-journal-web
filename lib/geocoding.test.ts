import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearGeocodeCache,
  isGeocodeFailure,
  parseGeocodingResponse,
  reverseGeocode,
} from "./geocoding";

const portland = {
  features: [
    {
      id: "address.1",
      place_name: "1 Main St, Portland, Oregon, United States",
    },
    { id: "place.1", text: "Portland" },
    { id: "region.1", text: "Oregon" },
    {
      id: "country.1",
      text: "United States",
      properties: { short_code: "us" },
    },
  ],
};

describe("parseGeocodingResponse", () => {
  it("returns the state for a US location", () => {
    expect(parseGeocodingResponse(portland)).toEqual({
      status: "state",
      state: "Oregon",
      place: "1 Main St, Portland, Oregon, United States",
    });
  });

  it("flags a region in another country as outside the US", () => {
    expect(
      parseGeocodingResponse({
        features: [
          {
            id: "place.1",
            text: "Toronto",
            place_name: "Toronto, Ontario, Canada",
          },
          { id: "region.1", text: "Ontario" },
          { id: "country.1", text: "Canada", properties: { short_code: "ca" } },
        ],
      }),
    ).toEqual({
      status: "outside_us",
      region: "Ontario",
      place: "Toronto, Ontario, Canada",
    });
  });

  it("flags a foreign country with no region as outside the US", () => {
    expect(
      parseGeocodingResponse({
        features: [
          {
            id: "country.1",
            text: "Monaco",
            place_name: "Monaco",
            properties: { short_code: "mc" },
          },
        ],
      }),
    ).toEqual({ status: "outside_us", region: null, place: "Monaco" });
  });

  it("reports no location when there are no features", () => {
    expect(parseGeocodingResponse({ features: [] })).toEqual({
      status: "not_found",
      place: null,
    });
    expect(parseGeocodingResponse({})).toEqual({
      status: "not_found",
      place: null,
    });
  });
});

describe("isGeocodeFailure", () => {
  it("counts only not_found and error as failures", () => {
    expect(isGeocodeFailure({ status: "not_found", place: null })).toBe(true);
    expect(isGeocodeFailure({ status: "error", message: "x" })).toBe(true);
    expect(
      isGeocodeFailure({ status: "outside_us", region: null, place: null }),
    ).toBe(false);
    expect(
      isGeocodeFailure({ status: "state", state: "Oregon", place: null }),
    ).toBe(false);
  });
});

describe("reverseGeocode", () => {
  beforeEach(() => clearGeocodeCache());

  it("caches successful lookups by coordinate", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(portland));

    const first = await reverseGeocode(45.5, -122.6, fetchImpl);
    const second = await reverseGeocode(45.5, -122.6, fetchImpl);

    expect(first).toEqual(second);
    expect(first.status).toBe("state");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("/-122.6,45.5.json");
  });

  it("returns an error result for a failed request and retries it next time", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("", { status: 429, statusText: "Too Many Requests" }),
      )
      .mockResolvedValueOnce(Response.json(portland));

    expect(await reverseGeocode(1, 2, fetchImpl)).toEqual({
      status: "error",
      message: "Geocoding failed: 429 Too Many Requests",
    });
    expect((await reverseGeocode(1, 2, fetchImpl)).status).toBe("state");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("returns an error result when fetch throws", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });

    expect(await reverseGeocode(3, 4, fetchImpl)).toEqual({
      status: "error",
      message: "offline",
    });
  });
});
