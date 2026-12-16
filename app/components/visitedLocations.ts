import type { Photo } from "../../lib/api/client";
import { usStateName } from "../../lib/location";
import type { VisitedLocation } from "./MapStateContext";

/** The map's view of a photo from the API, or null if its coordinates aren't usable. */
export function toVisitedLocation(photo: Photo): VisitedLocation | null {
  const lat = photo.latitude;
  const lng = photo.longitude;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }

  return {
    id: photo.id,
    lat,
    lng,
    filename: photo.name,
    dataUrl: photo.url,
    stateName: usStateName(photo.location),
  };
}

/**
 * Replaces the map's locations with the API's photos, which are the source of truth, keeping
 * the local ones the API doesn't list yet: uploads still waiting to be ready, and photos added
 * without being uploaded (signed out, or the upload failed). Anything else the API no longer
 * lists, such as a photo deleted on the photos page, is dropped.
 */
export function mergeServerPhotos(
  current: VisitedLocation[],
  photos: Photo[],
): VisitedLocation[] {
  const fromServer = photos
    .map(toVisitedLocation)
    .filter((location): location is VisitedLocation => location !== null);
  const serverIds = new Set(fromServer.map((location) => location.id));
  const localOnly = current.filter((location) =>
    location.id ? location.uploading && !serverIds.has(location.id) : true,
  );
  return [...fromServer, ...localOnly];
}
