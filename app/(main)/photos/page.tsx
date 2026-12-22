"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import styled from "@emotion/styled";
import { useRequireAuth } from "../../../lib/auth";
import { useApiClient } from "../../../lib/api/useApiClient";
import type { Photo } from "../../../lib/api/client";
import {
  categorize,
  locationDetail,
  locationLabel,
  type LocationCategory,
} from "../../../lib/location";

type Filter = "all" | LocationCategory;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "failed", label: "Failed" },
  { id: "outside_us", label: "Outside the US" },
  { id: "us", label: "In the US" },
  { id: "unlocated", label: "Not located yet" },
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

const BADGE_COLORS: Record<LocationCategory, string[]> = {
  us: ["#e3f4e8", "#1e6b3a"],
  outside_us: ["#fff4d6", "#7a5a00"],
  failed: ["#fde5e2", "#a12a1c"],
  unlocated: ["#eef0f4", "#555"],
};

const Badge = styled.span<{ $status: LocationCategory }>(({ $status }) => ({
  alignSelf: "flex-start",
  padding: "2px 8px",
  borderRadius: 999,
  fontWeight: 600,
  fontSize: 12,
  backgroundColor: BADGE_COLORS[$status][0],
  color: BADGE_COLORS[$status][1],
}));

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

function matchesFilter(filter: Filter, photo: Photo): boolean {
  return filter === "all" || categorize(photo.location) === filter;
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
    const counts: Record<Filter, number> = {
      all: all.length,
      us: 0,
      outside_us: 0,
      failed: 0,
      unlocated: 0,
    };
    for (const photo of all) {
      counts[categorize(photo.location)]++;
    }
    return counts;
  }, [photos]);

  const visiblePhotos = useMemo(
    () => (photos ?? []).filter((p) => matchesFilter(filter, p)),
    [photos, filter],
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
      .filter((p) => matchesFilter("failed", p))
      .map((p) => p.id);
    if (ids.length === 0) return;
    const noun = ids.length === 1 ? "photo" : "photos";
    if (
      window.confirm(
        `Delete ${ids.length} ${noun} with no location? This can't be undone.`,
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
              {counts.all} photo{counts.all === 1 ? "" : "s"} · {counts.us} in
              the US · {counts.outside_us} outside the US · {counts.failed}{" "}
              failed
              {counts.unlocated > 0 && ` · ${counts.unlocated} not located yet`}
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
        {FILTERS.filter(
          // Only photos from before locations were stored lack one; hide the filter once
          // they've all been located.
          ({ id }) => id !== "unlocated" || counts.unlocated > 0,
        ).map(({ id, label }) => (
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
          const category = categorize(photo.location);
          const placeDetail = locationDetail(photo.location);
          const isDeleting = deleting.has(photo.id);
          return (
            <Card key={photo.id} $failed={category === "failed"}>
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
                <Badge $status={category}>
                  {locationLabel(photo.location)}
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
