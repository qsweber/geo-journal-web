"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import styled from "@emotion/styled";
import { useRequireAuth } from "@qsweber/auth-kit";
import { useApiClient } from "../../../lib/api/useApiClient";
import type { Photo } from "../../../lib/api/client";
import {
  isGeocodeFailure,
  reverseGeocode,
  type GeocodeResult,
} from "../../../lib/geocoding";

type Filter = "all" | "failed" | "outside_us" | "located";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "failed", label: "Failed" },
  { id: "outside_us", label: "Outside the US" },
  { id: "located", label: "In a state" },
];

const Page = styled.div(() => ({
  maxWidth: 1100,
  margin: "0 auto",
  padding: "24px 16px 48px",
}));

const Header = styled.div(() => ({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  marginBottom: 16,
}));

const Title = styled.h1(() => ({
  margin: 0,
  fontSize: 24,
}));

const Summary = styled.p(() => ({
  margin: "4px 0 0",
  color: "#666",
  fontSize: 14,
}));

const Toolbar = styled.div(() => ({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 8,
  marginBottom: 20,
}));

const FilterButton = styled.button<{ $isActive: boolean }>(({ $isActive }) => ({
  padding: "6px 12px",
  border: "1px solid #ccd3e6",
  borderRadius: 999,
  backgroundColor: $isActive ? "#627BC1" : "white",
  color: $isActive ? "white" : "#333",
  fontWeight: 600,
  fontSize: 13,
  cursor: "pointer",
}));

const Button = styled.button<{ $danger?: boolean }>(({ $danger }) => ({
  padding: "8px 14px",
  border: "none",
  borderRadius: 4,
  backgroundColor: $danger ? "#c0392b" : "#627BC1",
  color: "white",
  fontWeight: 600,
  fontSize: 13,
  cursor: "pointer",
  whiteSpace: "nowrap",
  "&:hover": {
    backgroundColor: $danger ? "#a93226" : "#526aa3",
  },
  "&:disabled": {
    backgroundColor: "#bbb",
    cursor: "not-allowed",
  },
}));

const Grid = styled.ul(() => ({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
  gap: 16,
}));

const Card = styled.li<{ $failed: boolean }>(({ $failed }) => ({
  display: "flex",
  flexDirection: "column",
  border: `1px solid ${$failed ? "#e6a8a1" : "#ddd"}`,
  borderRadius: 8,
  overflow: "hidden",
  backgroundColor: "white",
}));

const ThumbnailLink = styled.a(() => ({
  display: "block",
  aspectRatio: "4 / 3",
  backgroundColor: "#f0f2f5",
}));

const Thumbnail = styled.img(() => ({
  width: "100%",
  height: "100%",
  objectFit: "cover",
  display: "block",
}));

const CardBody = styled.div(() => ({
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: 12,
  flex: 1,
  fontSize: 13,
}));

const PhotoName = styled.div(() => ({
  fontWeight: 600,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
}));

const Meta = styled.div(() => ({
  color: "#666",
}));

const BADGE_COLORS: Record<GeocodeResult["status"] | "loading", string[]> = {
  state: ["#e3f4e8", "#1e6b3a"],
  outside_us: ["#fff4d6", "#7a5a00"],
  not_found: ["#fde5e2", "#a12a1c"],
  error: ["#fde5e2", "#a12a1c"],
  loading: ["#eef0f4", "#555"],
};

const Badge = styled.span<{ $status: GeocodeResult["status"] | "loading" }>(
  ({ $status }) => ({
    alignSelf: "flex-start",
    padding: "2px 8px",
    borderRadius: 999,
    fontWeight: 600,
    fontSize: 12,
    backgroundColor: BADGE_COLORS[$status][0],
    color: BADGE_COLORS[$status][1],
  }),
);

const CardFooter = styled.div(() => ({
  marginTop: "auto",
  paddingTop: 6,
}));

const Notice = styled.div<{ $error?: boolean }>(({ $error }) => ({
  padding: 12,
  marginBottom: 16,
  borderRadius: 6,
  backgroundColor: $error ? "#fde5e2" : "#f5f6f8",
  color: $error ? "#a12a1c" : "#555",
  fontSize: 14,
}));

function badgeLabel(result: GeocodeResult | undefined): string {
  switch (result?.status) {
    case undefined:
      return "Geocoding…";
    case "state":
      return result.state;
    case "outside_us":
      return result.region
        ? `Outside the US: ${result.region}`
        : "Outside the US";
    case "not_found":
      return "No location found";
    case "error":
      return "Geocoding failed";
  }
}

function detail(result: GeocodeResult | undefined): string | null {
  if (!result) return null;
  if (result.status === "error") return result.message;
  return result.place;
}

function matchesFilter(
  filter: Filter,
  result: GeocodeResult | undefined,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "failed":
      return result !== undefined && isGeocodeFailure(result);
    case "outside_us":
      return result?.status === "outside_us";
    case "located":
      return result?.status === "state";
  }
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function PhotosPage() {
  const { isAuthenticated, isLoading } = useRequireAuth();
  const apiClient = useApiClient();

  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, GeocodeResult>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [deleting, setDeleting] = useState<Set<string>>(new Set());
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;

    let isCancelled = false;
    apiClient
      .listPhotos()
      .then(({ photos }) => {
        if (isCancelled) return;
        setPhotos(photos);
        // Fill in each photo's result as it arrives, rather than waiting for all of them.
        for (const photo of photos) {
          reverseGeocode(photo.latitude, photo.longitude).then((result) => {
            if (isCancelled) return;
            setResults((prev) => ({ ...prev, [photo.id]: result }));
          });
        }
      })
      .catch((error) => {
        if (isCancelled) return;
        setLoadError(
          error instanceof Error ? error.message : "Failed to load photos",
        );
      });

    return () => {
      isCancelled = true;
    };
  }, [isAuthenticated, apiClient]);

  const counts = useMemo(() => {
    const all = photos ?? [];
    const count = (f: Filter) =>
      all.filter((p) => matchesFilter(f, results[p.id])).length;
    return {
      all: all.length,
      failed: count("failed"),
      outside_us: count("outside_us"),
      located: count("located"),
      pending: all.filter((p) => !results[p.id]).length,
    };
  }, [photos, results]);

  const visiblePhotos = useMemo(
    () => (photos ?? []).filter((p) => matchesFilter(filter, results[p.id])),
    [photos, results, filter],
  );

  const deletePhotos = useCallback(
    async (ids: string[]) => {
      setDeleteError(null);
      setDeleting((prev) => new Set([...Array.from(prev), ...ids]));

      const outcomes = await Promise.allSettled(
        ids.map((id) => apiClient.deletePhoto(id)),
      );
      const deleted = new Set(
        ids.filter((_, i) => outcomes[i].status === "fulfilled"),
      );
      const failedCount = ids.length - deleted.size;

      setPhotos((prev) => prev?.filter((p) => !deleted.has(p.id)) ?? prev);
      setDeleting((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      if (failedCount > 0) {
        setDeleteError(
          `Couldn't delete ${failedCount} photo${failedCount === 1 ? "" : "s"}. Try again.`,
        );
      }
    },
    [apiClient],
  );

  const handleDelete = (photo: Photo) => {
    if (window.confirm(`Delete ${photo.name}? This can't be undone.`)) {
      deletePhotos([photo.id]);
    }
  };

  const handleDeleteFailed = () => {
    const ids = (photos ?? [])
      .filter((p) => matchesFilter("failed", results[p.id]))
      .map((p) => p.id);
    if (ids.length === 0) return;
    const noun = ids.length === 1 ? "photo" : "photos";
    if (
      window.confirm(
        `Delete ${ids.length} ${noun} that failed to geocode? This can't be undone.`,
      )
    ) {
      deletePhotos(ids);
    }
  };

  if (isLoading || !isAuthenticated) {
    // useRequireAuth sends signed-out visitors to the login page.
    return isLoading ? (
      <Page>
        <Notice>Loading…</Notice>
      </Page>
    ) : null;
  }

  return (
    <Page>
      <Header>
        <div>
          <Title>Your photos</Title>
          {photos && (
            <Summary>
              {counts.all} photo{counts.all === 1 ? "" : "s"} · {counts.located}{" "}
              in a state · {counts.outside_us} outside the US · {counts.failed}{" "}
              failed
              {counts.pending > 0 && ` · ${counts.pending} still geocoding`}
            </Summary>
          )}
        </div>
        <Button
          $danger
          onClick={handleDeleteFailed}
          disabled={counts.failed === 0 || deleting.size > 0}
        >
          Delete {counts.failed} failed
        </Button>
      </Header>

      <Toolbar role="group" aria-label="Filter photos">
        {FILTERS.map(({ id, label }) => (
          <FilterButton
            key={id}
            $isActive={filter === id}
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {label} ({counts[id]})
          </FilterButton>
        ))}
      </Toolbar>

      {loadError && (
        <Notice $error>Couldn&apos;t load photos: {loadError}</Notice>
      )}
      {deleteError && <Notice $error>{deleteError}</Notice>}

      {!photos && !loadError && <Notice>Loading photos…</Notice>}
      {photos && photos.length === 0 && (
        <Notice>
          You haven&apos;t uploaded any photos yet. Add some from the map.
        </Notice>
      )}
      {photos && photos.length > 0 && visiblePhotos.length === 0 && (
        <Notice>No photos match this filter.</Notice>
      )}

      <Grid>
        {visiblePhotos.map((photo) => {
          const result = results[photo.id];
          const failed = result !== undefined && isGeocodeFailure(result);
          const placeDetail = detail(result);
          const isDeleting = deleting.has(photo.id);
          return (
            <Card key={photo.id} $failed={failed}>
              <ThumbnailLink
                href={photo.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {photo.url && (
                  <Thumbnail src={photo.url} alt={photo.name} loading="lazy" />
                )}
              </ThumbnailLink>
              <CardBody>
                <PhotoName title={photo.name}>{photo.name}</PhotoName>
                <Badge $status={result?.status ?? "loading"}>
                  {badgeLabel(result)}
                </Badge>
                {placeDetail && <Meta>{placeDetail}</Meta>}
                <Meta>
                  {photo.latitude.toFixed(5)}, {photo.longitude.toFixed(5)}
                </Meta>
                <Meta>Taken {formatDate(photo.taken_at)}</Meta>
                <CardFooter>
                  <Button
                    $danger
                    onClick={() => handleDelete(photo)}
                    disabled={isDeleting}
                  >
                    {isDeleting ? "Deleting…" : "Delete"}
                  </Button>
                </CardFooter>
              </CardBody>
            </Card>
          );
        })}
      </Grid>
    </Page>
  );
}
