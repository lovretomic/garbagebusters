import { AppError } from "../error-handling/app.error";

const REGION_ALIASES: Readonly<Record<string, string>> = {
  zagreb: "zagreb",
  "grad zagreb": "zagreb",
};

export function normalizeRegion(region: string): string {
  const normalized = region.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("hr");

  return REGION_ALIASES[normalized] ?? normalized;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const REQUEST_TIMEOUT_MS = 5000;

type CacheEntry = {
  region: string;
  expiresAt: number;
};

const regionCache = new Map<string, CacheEntry>();
const inFlightLookups = new Map<string, Promise<string | null>>();

export function clearGeocodingCache(): void {
  regionCache.clear();
  inFlightLookups.clear();
}

function coordinateCacheKey(coordinates: string): string {
  const [latitude, longitude] = coordinates.split(",").map((value) => value.trim());
  return `${Number(latitude)},${Number(longitude)}`;
}

function parseCoordinates(coordinates: string): { latitude: number; longitude: number } | null {
  const parts = coordinates.split(",");

  if (parts.length !== 2) {
    return null;
  }

  const latitudeText = parts[0].trim();
  const longitudeText = parts[1].trim();
  const decimalPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

  if (!decimalPattern.test(latitudeText) || !decimalPattern.test(longitudeText)) {
    return null;
  }

  const latitude = Number(latitudeText);
  const longitude = Number(longitudeText);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

async function lookupRegion(
  coordinates: string,
  latitude: number,
  longitude: number,
): Promise<string | null> {
  const cacheKey = coordinateCacheKey(coordinates);
  const cachedRegion = regionCache.get(cacheKey);

  if (cachedRegion && cachedRegion.expiresAt > Date.now()) {
    return cachedRegion.region;
  }

  if (cachedRegion) {
    regionCache.delete(cacheKey);
  }

  const apiKey = process.env.OPENWEATHER_API_KEY;

  if (!apiKey) {
    throw new AppError("Geocoding service configuration is missing.", 500);
  }

  const url = new URL("https://api.openweathermap.org/geo/1.0/reverse");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  url.searchParams.set("limit", "1");
  url.searchParams.set("appid", apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });

    if (response.status === 429) {
      throw new AppError("Geocoding service is rate limited.", 503);
    }

    if (response.status >= 500) {
      throw new AppError("Geocoding service is unavailable.", 503);
    }

    if (!response.ok) {
      throw new AppError("Geocoding request failed.", 503);
    }

    const locations: unknown = await response.json();

    if (!Array.isArray(locations)) {
      throw new AppError("Geocoding service returned invalid data.", 503);
    }

    if (locations.length === 0) {
      return null;
    }

    const location = locations[0];

    if (!location || typeof location !== "object") {
      return null;
    }

    const record = location as {
      country?: unknown;
      name?: unknown;
      local_names?: unknown;
    };

    if (record.country !== "HR") {
      return null;
    }

    let region: string | null = null;

    if (record.local_names && typeof record.local_names === "object") {
      const croatianName = (record.local_names as { hr?: unknown }).hr;

      if (typeof croatianName === "string" && croatianName.trim()) {
        region = croatianName.trim();
      }
    }

    if (!region && typeof record.name === "string" && record.name.trim()) {
      region = record.name.trim();
    }

    if (!region) {
      return null;
    }

    regionCache.delete(cacheKey);
    regionCache.set(cacheKey, { region, expiresAt: Date.now() + CACHE_TTL_MS });

    while (regionCache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = regionCache.keys().next().value;
      if (oldestKey === undefined) break;
      regionCache.delete(oldestKey);
    }

    return region;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      throw new AppError("Geocoding request timed out.", 503);
    }

    throw new AppError("Geocoding service is unavailable.", 503);
  } finally {
    clearTimeout(timeout);
  }
}

export async function getRegionFromCoordinates(coordinates: string): Promise<string | null> {
  const parsed = parseCoordinates(coordinates);

  if (!parsed) {
    throw new AppError("Invalid coordinates.", 400);
  }

  const cacheKey = coordinateCacheKey(coordinates);

  const existing = inFlightLookups.get(cacheKey);
  if (existing) {
    return existing;
  }

  const lookup = lookupRegion(coordinates, parsed.latitude, parsed.longitude).finally(() => {
    inFlightLookups.delete(cacheKey);
  });
  inFlightLookups.set(cacheKey, lookup);

  return lookup;
}
