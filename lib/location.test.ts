import { describe, expect, it } from "vitest";
import type { PhotoLocation } from "./api/client";
import {
  categorize,
  locationDetail,
  locationLabel,
  usStateName,
} from "./location";

const portland: PhotoLocation = {
  status: "ok",
  continent: "NA",
  country: "US",
  country_name: "United States of America",
  ne_country: "USA",
  subdivision: "US-OR",
  subdivision_name: "Oregon",
  ne_subdivision: "USA-3525",
  county: "41051",
  county_name: "Multnomah",
  distance_km: 0,
};

const toronto: PhotoLocation = {
  status: "ok",
  continent: "NA",
  country: "CA",
  country_name: "Canada",
  subdivision: "CA-ON",
  subdivision_name: "Ontario",
  distance_km: 0,
};

const vatican: PhotoLocation = {
  status: "ok",
  continent: "EU",
  country: "VA",
  country_name: "Vatican",
  subdivision_name: "Vatican",
  distance_km: 0,
};

const noMatch: PhotoLocation = { status: "no_match", distance_km: 0 };

describe("categorize", () => {
  it("sorts locations by how the US map can use them", () => {
    expect(categorize(portland)).toBe("us");
    expect(categorize({ ...portland, subdivision: "US-PR" })).toBe("us");
    expect(categorize(toronto)).toBe("outside_us");
    expect(categorize(vatican)).toBe("outside_us");
    expect(categorize(noMatch)).toBe("failed");
    expect(categorize(undefined)).toBe("unlocated");
  });
});

describe("usStateName", () => {
  it("names US states only", () => {
    expect(usStateName(portland)).toBe("Oregon");
    expect(usStateName(toronto)).toBeNull();
    expect(usStateName(noMatch)).toBeNull();
    expect(usStateName(undefined)).toBeNull();
  });
});

describe("locationLabel", () => {
  it("names the state or province, else the country", () => {
    expect(locationLabel(portland)).toBe("Oregon");
    expect(locationLabel({ ...toronto, subdivision_name: undefined })).toBe(
      "Canada",
    );
    expect(locationLabel(noMatch)).toBe("No location found");
    expect(locationLabel(undefined)).toBe("Not located yet");
  });
});

describe("locationDetail", () => {
  it("joins the county, state and country", () => {
    expect(locationDetail(portland)).toBe(
      "Multnomah, Oregon, United States of America",
    );
    expect(locationDetail(toronto)).toBe("Ontario, Canada");
  });

  it("doesn't repeat a name", () => {
    expect(locationDetail(vatican)).toBe("Vatican");
  });

  it("notes how far offshore a point was placed", () => {
    expect(locationDetail({ ...portland, distance_km: 1.8 })).toBe(
      "Multnomah, Oregon, United States of America (1.8 km offshore)",
    );
  });

  it("has nothing to say without a match", () => {
    expect(locationDetail(noMatch)).toBeNull();
    expect(locationDetail(undefined)).toBeNull();
  });
});
