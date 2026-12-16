/**
 * Reverse geocoding of photo locations with the Mapbox Geocoding API, shared by the map (which
 * colors the states you've visited) and the photos page (which shows what each photo resolved
 * to, so photos that didn't resolve to a state can be cleaned up).
 */

export const MAPBOX_TOKEN =
  "pk.eyJ1IjoicXN3ZWJlciIsImEiOiJjam5nZTZuazgwMTlkM2twYXpjYmpqeTBjIn0.viU-jQrjmOf40aONFwjQdQ";

export type GeocodeResult =
  /** The location is in a US state (or DC), which the map counts as visited. */
  | { status: "state"; state: string; place: string | null }
  /** The location resolved to a region outside the US, which the map doesn't show. */
  | { status: "outside_us"; region: string | null; place: string | null }
  /** Mapbox found no region for the location, e.g. it's in the ocean. */
  | { status: "not_found"; place: string | null }
  /** The request to Mapbox failed. */
  | { status: "error"; message: string };

interface GeocodingFeature {
  id?: string;
  text?: string;
  place_name?: string;
  properties?: { short_code?: string };
}

interface GeocodingResponse {
  features?: GeocodingFeature[];
}

/** Whether a result means the photo couldn't be placed in a region at all. */
export function isGeocodeFailure(result: GeocodeResult): boolean {
  return result.status === "not_found" || result.status === "error";
}

/**
 * Interprets a Mapbox v5 reverse geocoding response. Its features run from the most specific
 * (an address) to the least (the country); the state is the `region.*` feature and the country
 * the `country.*` one.
 */
export function parseGeocodingResponse(data: GeocodingResponse): GeocodeResult {
  const features = data.features ?? [];
  const place = features[0]?.place_name ?? null;
  const region = features.find((f) => f.id?.startsWith("region."));
  const country = features.find((f) => f.id?.startsWith("country."));

  if (!region?.text) {
    // A country with no region is still somewhere, just nowhere the map can show.
    if (country && country.properties?.short_code?.toLowerCase() !== "us") {
      return { status: "outside_us", region: null, place };
    }
    return { status: "not_found", place };
  }

  // Without a country feature, trust the region: older responses for US locations had one.
  const countryCode = country?.properties?.short_code?.toLowerCase();
  if (countryCode && countryCode !== "us") {
    return { status: "outside_us", region: region.text, place };
  }

  return { status: "state", state: region.text, place };
}

// Results by coordinate, so the map and the photos page don't look up the same photo twice.
// Errors aren't cached, so they're retried on the next lookup.
const cache = new Map<string, Promise<GeocodeResult>>();

/** Looks up the state a location is in. Never rejects: failures are an "error" result. */
export function reverseGeocode(
  lat: number,
  lng: number,
  fetchImpl: typeof fetch = fetch,
): Promise<GeocodeResult> {
  const key = `${lat},${lng}`;
  const cached = cache.get(key);
  if (cached) {
    return cached;
  }

  const result = (async (): Promise<GeocodeResult> => {
    try {
      const response = await fetchImpl(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${MAPBOX_TOKEN}`,
      );
      if (!response.ok) {
        return {
          status: "error",
          message: `Geocoding failed: ${response.status} ${response.statusText}`,
        };
      }
      return parseGeocodingResponse(await response.json());
    } catch (error) {
      return {
        status: "error",
        message: error instanceof Error ? error.message : "Geocoding failed",
      };
    }
  })();

  cache.set(key, result);
  result.then((r) => {
    if (r.status === "error") {
      cache.delete(key);
    }
  });
  return result;
}

/** Clears cached results. For tests. */
export function clearGeocodeCache(): void {
  cache.clear();
}
