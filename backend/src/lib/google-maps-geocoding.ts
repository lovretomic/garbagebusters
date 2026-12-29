export type AddressResolution = {
  address: string | null;
  address_available: boolean;
};

function parseCoordinates(GPSCoordinates: string): { latitude: number; longitude: number } | null {
  const parts = GPSCoordinates.split(",").map((part) => part.trim());

  if (parts.length !== 2 || parts.some((part) => part === "")) {
    return null;
  }

  const latitude = Number(parts[0]);
  const longitude = Number(parts[1]);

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

export async function resolveAddressFromCoordinates(
  GPSCoordinates: string,
): Promise<AddressResolution> {
  const coordinates = parseCoordinates(GPSCoordinates);
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;

  if (!coordinates || !apiKey) {
    return {
      address: null,
      address_available: false,
    };
  }

  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("latlng", `${coordinates.latitude},${coordinates.longitude}`);
  url.searchParams.set("key", apiKey);

  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), 5000);

  try {
    const response = await fetch(url, {
      signal: abortController.signal,
    });

    if (!response.ok) {
      return {
        address: null,
        address_available: false,
      };
    }

    const data = (await response.json()) as {
      status?: string;
      results?: Array<{ formatted_address?: string }>;
    };

    if (data.status !== "OK") {
      return {
        address: null,
        address_available: false,
      };
    }

    const address = data.results?.[0]?.formatted_address?.trim();

    if (!address) {
      return {
        address: null,
        address_available: false,
      };
    }

    return {
      address,
      address_available: true,
    };
  } catch {
    return {
      address: null,
      address_available: false,
    };
  } finally {
    clearTimeout(timeout);
  }
}
