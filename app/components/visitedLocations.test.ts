import { describe, expect, it } from "vitest";
import type { Photo } from "../../lib/api/client";
import type { VisitedLocation } from "./MapStateContext";
import { mergeServerPhotos, toVisitedLocation } from "./visitedLocations";

function photo(id: string, subdivision?: string): Photo {
  return {
    id,
    name: `${id}.jpg`,
    latitude: 45.5,
    longitude: -122.6,
    taken_at: "2026-01-01T00:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    status: "ready",
    url: `https://download/${id}`,
    location: subdivision
      ? {
          status: "ok",
          country: "US",
          subdivision,
          subdivision_name: subdivision === "US-OR" ? "Oregon" : "Other",
          distance_km: 0,
        }
      : undefined,
  };
}

function local(
  id: string | undefined,
  extra: Partial<VisitedLocation> = {},
): VisitedLocation {
  return { id, lat: 45.5, lng: -122.6, filename: `${id}.jpg`, ...extra };
}

describe("toVisitedLocation", () => {
  it("takes the state from the stored location", () => {
    expect(toVisitedLocation(photo("a", "US-OR"))?.stateName).toBe("Oregon");
    expect(toVisitedLocation(photo("b"))?.stateName).toBeNull();
  });

  it("drops unusable coordinates", () => {
    expect(toVisitedLocation({ ...photo("a"), latitude: 91 })).toBeNull();
  });
});

describe("mergeServerPhotos", () => {
  it("replaces an upload with the API's photo once the API lists it", () => {
    const merged = mergeServerPhotos(
      [local("a", { uploading: true, dataUrl: "data:local" })],
      [photo("a", "US-OR")],
    );
    expect(merged).toEqual([toVisitedLocation(photo("a", "US-OR"))]);
  });

  it("keeps uploads the API doesn't list yet", () => {
    const uploading = local("new", { uploading: true });
    expect(mergeServerPhotos([uploading], [photo("a")])).toEqual([
      toVisitedLocation(photo("a")),
      uploading,
    ]);
  });

  it("keeps photos that were never uploaded", () => {
    const notUploaded = local(undefined, { dataUrl: "data:local" });
    expect(mergeServerPhotos([notUploaded], [])).toEqual([notUploaded]);
  });

  it("drops photos the API no longer lists", () => {
    expect(mergeServerPhotos([local("deleted")], [photo("a")])).toEqual([
      toVisitedLocation(photo("a")),
    ]);
  });
});
