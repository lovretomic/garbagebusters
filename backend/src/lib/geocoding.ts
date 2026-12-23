export async function getRegionFromCoordinates(coordinates: string): Promise<string | null> {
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

  const apiKey = process.env.OPENWEATHER_API_KEY;

  if (!apiKey) {
    return null;
  }

  const url = new URL("https://api.openweathermap.org/geo/1.0/reverse");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  url.searchParams.set("limit", "1");
  url.searchParams.set("appid", apiKey);

  try {
    const response = await fetch(url);

    if (!response.ok) {
      return null;
    }

    const locations: unknown = await response.json();

    if (!Array.isArray(locations) || locations.length === 0) {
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

    if (record.local_names && typeof record.local_names === "object") {
      const croatianName = (record.local_names as { hr?: unknown }).hr;

      if (typeof croatianName === "string" && croatianName.trim()) {
        return croatianName.trim();
      }
    }

    if (typeof record.name === "string" && record.name.trim()) {
      return record.name.trim();
    }

    return null;
  } catch {
    return null;
  }
}
