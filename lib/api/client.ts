/**
 * API Client for making authenticated requests to the backend
 */

export interface ApiClientConfig {
  baseUrl: string;
  getIdToken: () => string | null;
}

// --- Domain types ---

export type PhotoStatus = "pending" | "ready";

/**
 * Where a photo was taken, worked out by the API from its coordinates and Natural Earth's
 * boundaries when the photo became ready. Fields that don't apply, or have no code, are left out.
 */
export interface PhotoLocation {
  /** "no_match" if the point is more than 10 km from every country, e.g. at sea or at 0,0. */
  status: "ok" | "no_match";
  /** AF, AN, AS, EU, NA, OC or SA. */
  continent?: string;
  /** ISO 3166-1 alpha-2, e.g. "US". */
  country?: string;
  country_name?: string;
  /** Natural Earth's ADM0_A3 code, e.g. "USA". */
  ne_country?: string;
  /** ISO 3166-2, e.g. "US-OR". */
  subdivision?: string;
  subdivision_name?: string;
  /** Natural Earth's adm1_code, e.g. "USA-3525". */
  ne_subdivision?: string;
  /** US counties only: 5-digit FIPS code, e.g. "41051". */
  county?: string;
  county_name?: string;
  /** How far outside its region the point is, if it was placed in the nearest one; else 0. */
  distance_km: number;
}

export interface Photo {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  /** When the photo was taken, RFC 3339 in UTC. */
  taken_at: string;
  /** When the photo was created through the API, RFC 3339 in UTC. */
  created_at: string;
  /** "pending" until the photo's file has been uploaded, then "ready". */
  status: PhotoStatus;
  /** Ready photos only: a presigned download URL, valid for an hour. */
  url?: string;
  /**
   * Ready photos only: where the photo was taken. Missing on photos uploaded before locations
   * were stored, until the API's backfill reaches them.
   */
  location?: PhotoLocation;
}

export interface PhotosResponse {
  photos: Photo[];
}

export interface CreatePhotoRequest {
  name: string;
  latitude: number;
  longitude: number;
  /** RFC 3339 timestamp, e.g. `date.toISOString()`. */
  taken_at: string;
}

export interface PhotoUpload {
  /** POST the form here. */
  url: string;
  /** Form fields to send, in any order, before the file. */
  fields: Record<string, string>;
  max_bytes: number;
  /** The upload must start before this time (RFC 3339). */
  expires_at: string;
}

export interface CreatePhotoResponse {
  photo: Photo;
  upload: PhotoUpload;
}

export class ApiClient {
  private baseUrl: string;
  private getIdToken: () => string | null;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl;
    this.getIdToken = config.getIdToken;
  }

  /**
   * Make an authenticated request to the API
   */
  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<T> {
    const idToken = this.getIdToken();

    if (!idToken) {
      throw new Error("User is not authenticated");
    }

    const url = `${this.baseUrl}${endpoint}`;
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${idToken}`);

    if (options.body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      throw new Error(
        `API request failed: ${response.status} ${response.statusText}`,
      );
    }

    // Handle empty responses
    const contentType = response.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return response.json();
    }

    return response.text() as T;
  }

  /**
   * GET request
   */
  async get<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, {
      method: "GET",
    });
  }

  /**
   * POST request
   */
  async post<T>(endpoint: string, data?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: "POST",
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  /**
   * PUT request
   */
  async put<T>(endpoint: string, data?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: "PUT",
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  /**
   * DELETE request
   */
  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, {
      method: "DELETE",
    });
  }

  /**
   * PATCH request
   */
  async patch<T>(endpoint: string, data?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: "PATCH",
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  // --- Typed domain methods ---

  /** Health check — no authentication required. */
  async ping(): Promise<{ text: string; timestamp: string }> {
    const url = `${this.baseUrl}/ping`;
    const response = await fetch(url, { method: "GET" });
    if (!response.ok) {
      throw new Error(
        `API request failed: ${response.status} ${response.statusText}`,
      );
    }
    return response.json();
  }

  /** Returns the user's ready photos, most recently taken first. */
  async listPhotos(): Promise<PhotosResponse> {
    return this.get<PhotosResponse>("/photos");
  }

  /** Returns one of the user's photos, pending or ready. */
  async getPhoto(id: string): Promise<Photo> {
    return this.get<Photo>(`/photos/${encodeURIComponent(id)}`);
  }

  /**
   * Polls a photo until it is ready and returns it. That usually takes a second or two after
   * its upload, but if the API's first attempt fails it retries about a minute later, so this
   * keeps polling, more slowly, for up to `timeoutMs`. Then it returns the photo as it last was.
   */
  async waitForReady(
    id: string,
    { timeoutMs = 180_000, intervalMs = 1000, maxIntervalMs = 5000 } = {},
  ): Promise<Photo> {
    const deadline = Date.now() + timeoutMs;
    let photo = await this.getPhoto(id);
    let interval = intervalMs;
    while (photo.status !== "ready" && Date.now() + interval <= deadline) {
      await new Promise((resolve) => setTimeout(resolve, interval));
      photo = await this.getPhoto(id);
      interval = Math.min(interval * 1.5, maxIntervalMs);
    }
    return photo;
  }

  /**
   * Creates a pending photo and returns a presigned S3 POST form for its file. The photo
   * becomes ready once the file has been uploaded with `uploadFile`.
   */
  async createPhoto(req: CreatePhotoRequest): Promise<CreatePhotoResponse> {
    return this.post<CreatePhotoResponse>("/photos", req);
  }

  /** Deletes one of the user's photos. */
  async deletePhoto(id: string): Promise<void> {
    await this.delete<string>(`/photos/${encodeURIComponent(id)}`);
  }

  /**
   * Uploads a file directly to S3 with a form from `createPhoto`. S3 requires the file to be
   * the last field.
   */
  async uploadFile(upload: PhotoUpload, file: File): Promise<void> {
    if (file.size > upload.max_bytes) {
      throw new Error(
        `${file.name} is larger than the ${upload.max_bytes}-byte upload limit`,
      );
    }

    const form = new FormData();
    for (const [key, value] of Object.entries(upload.fields)) {
      form.append(key, value);
    }
    form.append("file", file);

    const response = await fetch(upload.url, { method: "POST", body: form });
    if (!response.ok) {
      throw new Error(
        `S3 upload failed: ${response.status} ${response.statusText}`,
      );
    }
  }

  /**
   * Convenience method: creates the photo and uploads its file in one call. Returns the photo,
   * which stays "pending" until the API has seen the file land; poll `getPhoto` if you need it
   * ready.
   */
  async uploadPhoto(req: CreatePhotoRequest, file: File): Promise<Photo> {
    const { photo, upload } = await this.createPhoto(req);
    await this.uploadFile(upload, file);
    return photo;
  }
}
