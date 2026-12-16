/**
 * Helpers for the location the API stores on each ready photo.
 */
import type { PhotoLocation } from "./api/client";

/**
 * How a photo's location relates to the US map:
 * - "us": in a US state, DC or Puerto Rico, which the map can color
 * - "outside_us": located, but somewhere the US map doesn't show
 * - "failed": the API couldn't place it (out at sea, or at 0,0)
 * - "unlocated": no location yet (uploaded before locations were stored)
 */
export type LocationCategory = "us" | "outside_us" | "failed" | "unlocated";

export function categorize(
  location: PhotoLocation | undefined,
): LocationCategory {
  if (!location) return "unlocated";
  if (location.status === "no_match") return "failed";
  return usStateName(location) ? "us" : "outside_us";
}

/**
 * The name of the US state (or DC, or Puerto Rico) the location is in, as the US map's state
 * shapes name it, or null.
 */
export function usStateName(
  location: PhotoLocation | undefined,
): string | null {
  if (location?.status !== "ok" || !location.subdivision?.startsWith("US-")) {
    return null;
  }
  return location.subdivision_name ?? null;
}

/** A short label for the location: its state or province, else its country. */
export function locationLabel(location: PhotoLocation | undefined): string {
  switch (categorize(location)) {
    case "unlocated":
      return "Not located yet";
    case "failed":
      return "No location found";
    default:
      return (
        location?.subdivision_name ?? location?.country_name ?? "Unknown place"
      );
  }
}

/**
 * The full place, e.g. "Multnomah, Oregon, United States of America", noting how far
 * offshore it is if it was placed in the nearest region. Null if there's nothing to show.
 */
export function locationDetail(
  location: PhotoLocation | undefined,
): string | null {
  if (location?.status !== "ok") return null;
  const parts = [
    // Just the name: Louisiana has parishes, Alaska boroughs, Puerto Rico municipios.
    location.county_name,
    location.subdivision_name,
    location.country_name,
  ].filter((part): part is string => Boolean(part));
  // Natural Earth names some microstates' only subdivision after the country itself.
  const place = parts.filter((part, i) => part !== parts[i - 1]).join(", ");
  if (location.distance_km > 0) {
    return `${place} (${location.distance_km} km offshore)`;
  }
  return place || null;
}
