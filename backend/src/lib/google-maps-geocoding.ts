import { AppError } from "../error-handling/app.error";

export type AddressResolution = {
  address: string | null;
  address_available: boolean;
};

export type GeographicCoordinates = {
  lat: number;
  lng: number;
};

export type AddressComponent = {
  long_name: string;
  short_name: string;
  types: string[];
};

export type GoogleGeocodingResult = {
  formatted_address: string;
  address_components: AddressComponent[];
  geometry: {
    location: GeographicCoordinates;
    location_type?: string;
  };
  partial_match?: boolean;
};

export type GoogleGeocodingResponse = {
  status: string;
  results: GoogleGeocodingResult[];
};

export type NormalizedGeocodingResult = {
  lat: number;
  lng: number;
  address: string;
  region: string | null;
  countryCode: string | null;
  partialMatch: boolean;
};

const GOOGLE_GEOCODING_ENDPOINT = "https://maps.googleapis.com/maps/api/geocode/json";
const REQUEST_TIMEOUT_MS = 5000;
const DECIMAL_NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

function isAddressComponent(value: unknown): value is AddressComponent {
  if (!value || typeof value !== "object") return false;

  const component = value as Record<string, unknown>;

  return (
    typeof component.long_name === "string" &&
    typeof component.short_name === "string" &&
    Array.isArray(component.types) &&
    component.types.every((type) => typeof type === "string")
  );
}

function isGoogleGeocodingResult(value: unknown): value is GoogleGeocodingResult {
  if (!value || typeof value !== "object") return false;

  const result = value as Record<string, unknown>;

  if (
    typeof result.formatted_address !== "string" ||
    !Array.isArray(result.address_components) ||
    !result.address_components.every(isAddressComponent)
  ) {
    return false;
  }

  if (!result.geometry || typeof result.geometry !== "object") return false;

  const geometry = result.geometry as Record<string, unknown>;
  if (!geometry.location || typeof geometry.location !== "object") return false;

  const location = geometry.location as Record<string, unknown>;

  return (
    typeof location.lat === "number" &&
    Number.isFinite(location.lat) &&
    typeof location.lng === "number" &&
    Number.isFinite(location.lng) &&
    (geometry.location_type === undefined || typeof geometry.location_type === "string") &&
    (result.partial_match === undefined || typeof result.partial_match === "boolean")
  );
}

function isGoogleGeocodingResponse(value: unknown): value is GoogleGeocodingResponse {
  if (!value || typeof value !== "object") return false;

  const response = value as Record<string, unknown>;
  if (typeof response.status !== "string") return false;

  if (response.status === "OK") {
    return Array.isArray(response.results) && response.results.every(isGoogleGeocodingResult);
  }

  return [
    "ZERO_RESULTS",
    "OVER_QUERY_LIMIT",
    "OVER_DAILY_LIMIT",
    "REQUEST_DENIED",
    "INVALID_REQUEST",
    "UNKNOWN_ERROR",
  ].includes(response.status);
}

function validateUserCoordinate(lat: number, lng: number): void {
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    throw new AppError("Invalid geographic coordinates.", 400);
  }
}

function validateProviderCoordinate(lat: number, lng: number): void {
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    throw new AppError("Geocoding service returned invalid coordinates.", 502);
  }
}

function isTimeoutAbort(error: unknown, abortController: AbortController): boolean {
  return (
    abortController.signal.aborted ||
    (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError"))
  );
}

export function parseCoordinates(
  GPSCoordinates: string,
): { latitude: number; longitude: number } | null {
  if (typeof GPSCoordinates !== "string") return null;

  const parts = GPSCoordinates.split(",");
  if (parts.length !== 2) return null;

  const latitudeText = parts[0].trim();
  const longitudeText = parts[1].trim();

  if (
    !latitudeText ||
    !longitudeText ||
    !DECIMAL_NUMBER_PATTERN.test(latitudeText) ||
    !DECIMAL_NUMBER_PATTERN.test(longitudeText)
  ) {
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

function extractAddressComponents(components: AddressComponent[]): {
  region: string | null;
  countryCode: string | null;
} {
  const findComponent = (types: string[]) =>
    components.find((component) => types.some((type) => component.types.includes(type)));

  const municipality =
    findComponent(["locality"]) ??
    findComponent(["postal_town"]) ??
    findComponent(["administrative_area_level_3"]);

  const country = findComponent(["country"]);

  return {
    region: municipality?.long_name?.trim() || null,
    countryCode: country?.short_name?.trim().toUpperCase() || null,
  };
}

async function requestGoogleGeocoding(params: URLSearchParams): Promise<GoogleGeocodingResponse> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;

  if (!apiKey) {
    throw new AppError("Geocoding service configuration unavailable.", 503);
  }

  const url = new URL(GOOGLE_GEOCODING_ENDPOINT);
  params.forEach((value, key) => url.searchParams.set(key, value));
  url.searchParams.set("key", apiKey);

  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), REQUEST_TIMEOUT_MS);

  try {
    let response: globalThis.Response;

    try {
      response = await fetch(url, { signal: abortController.signal });
    } catch (error) {
      if (isTimeoutAbort(error, abortController)) {
        throw new AppError("Geocoding request timed out.", 504);
      }

      throw new AppError("Geocoding service unavailable.", 503);
    }

    if (!response.ok) {
      throw new AppError("Geocoding service returned an invalid response.", 502);
    }

    let data: unknown;

    try {
      const jsonPromise = response.json() as Promise<unknown>;
      const abortPromise = new Promise<never>((_resolve, reject) => {
        if (abortController.signal.aborted) {
          const error = new Error("Aborted");
          error.name = "AbortError";
          reject(error);
          return;
        }

        abortController.signal.addEventListener(
          "abort",
          () => {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          },
          { once: true },
        );
      });

      data = await Promise.race([jsonPromise, abortPromise]);
    } catch (error) {
      if (isTimeoutAbort(error, abortController)) {
        throw new AppError("Geocoding request timed out.", 504);
      }

      throw new AppError("Geocoding service returned an invalid response.", 502);
    }

    if (!isGoogleGeocodingResponse(data)) {
      throw new AppError("Geocoding service returned an invalid response.", 502);
    }

    switch (data.status) {
      case "ZERO_RESULTS":
        throw new AppError("No geocoding result found.", 404);
      case "INVALID_REQUEST":
        throw new AppError("Geocoding service returned an invalid response.", 502);
      case "OVER_QUERY_LIMIT":
      case "OVER_DAILY_LIMIT":
      case "REQUEST_DENIED":
      case "UNKNOWN_ERROR":
        throw new AppError("Geocoding service unavailable.", 503);
    }

    if (data.results.length === 0) {
      throw new AppError("Geocoding service returned an invalid response.", 502);
    }

    return data;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeGoogleResult(
  result: GoogleGeocodingResult,
  originalCoordinates?: GeographicCoordinates,
): NormalizedGeocodingResult {
  const lat = result.geometry.location.lat;
  const lng = result.geometry.location.lng;
  validateProviderCoordinate(lat, lng);

  const address = result.formatted_address.trim();
  if (!address) {
    throw new AppError("Geocoding service returned an invalid response.", 502);
  }

  const { region, countryCode } = extractAddressComponents(result.address_components);
  const approximateLocationType =
    result.geometry.location_type === "APPROXIMATE" ||
    result.geometry.location_type === "GEOMETRIC_CENTER";

  return {
    lat: originalCoordinates?.lat ?? lat,
    lng: originalCoordinates?.lng ?? lng,
    address,
    region,
    countryCode,
    partialMatch: result.partial_match === true || approximateLocationType,
  };
}

export async function forwardGeocode(address: string): Promise<NormalizedGeocodingResult> {
  if (typeof address !== "string") {
    throw new AppError("Invalid address.", 400);
  }

  const trimmedAddress = address.trim();

  if (!trimmedAddress || trimmedAddress.length > 250) {
    throw new AppError("Invalid address.", 400);
  }

  const params = new URLSearchParams({
    address: trimmedAddress,
    language: "hr",
    region: "hr",
  });

  const response = await requestGoogleGeocoding(params);
  const candidates = response.results.map((result) => normalizeGoogleResult(result));

  for (const candidate of candidates) {
    if (candidate.countryCode === null) {
      throw new AppError("The address country could not be confirmed.", 400);
    }

    if (candidate.countryCode !== "HR") {
      throw new AppError("The address could not be confirmed as a Croatian location.", 400);
    }

    if (candidate.partialMatch) {
      throw new AppError(
        "The address could not be confirmed. Please provide a more specific address.",
        400,
      );
    }
  }

  const distinctCandidates = new Map<string, NormalizedGeocodingResult>();

  for (const candidate of candidates) {
    const locationKey = `${candidate.lat.toFixed(6)},${candidate.lng.toFixed(6)}`;
    if (!distinctCandidates.has(locationKey)) {
      distinctCandidates.set(locationKey, candidate);
    }
  }

  if (distinctCandidates.size > 1) {
    throw new AppError(
      "Multiple locations match this address. Please provide a more specific address.",
      400,
    );
  }

  const normalized = distinctCandidates.values().next().value;
  if (!normalized) {
    throw new AppError("Geocoding service returned an invalid response.", 502);
  }

  return normalized;
}

export async function reverseGeocode(
  latitude: number,
  longitude: number,
): Promise<NormalizedGeocodingResult> {
  validateUserCoordinate(latitude, longitude);
  const params = new URLSearchParams({
    latlng: `${latitude},${longitude}`,
    language: "hr",
  });

  const response = await requestGoogleGeocoding(params);
  return normalizeGoogleResult(response.results[0], { lat: latitude, lng: longitude });
}

export async function resolveAddressFromCoordinates(
  GPSCoordinates: string,
): Promise<AddressResolution> {
  const coordinates = parseCoordinates(GPSCoordinates);

  if (!coordinates) {
    return {
      address: null,
      address_available: false,
    };
  }

  try {
    const result = await reverseGeocode(coordinates.latitude, coordinates.longitude);

    return {
      address: result.address,
      address_available: true,
    };
  } catch {
    return {
      address: null,
      address_available: false,
    };
  }
}
