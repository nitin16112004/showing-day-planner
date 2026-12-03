// https://open-meteo.com/en/docs#weather_variable_documentation
// Entries are ordered from mildest to most disruptive for property viewings.
const weatherCodes = [
  [0, "Clear"],
  [1, "Mostly clear"],
  [2, "Partly cloudy"],
  [3, "Overcast"],
  [51, "Light drizzle"],
  [53, "Moderate drizzle"],
  [55, "Heavy drizzle"],
  [61, "Light rain"],
  [80, "Light rain showers"],
  [45, "Fog"],
  [63, "Moderate rain"],
  [81, "Moderate rain showers"],
  [48, "Freezing fog"],
  [77, "Snow grains"],
  [71, "Light snow"],
  [85, "Light snow showers"],
  [73, "Moderate snow"],
  [65, "Heavy rain"],
  [82, "Intense rain showers"],
  [75, "Heavy snow"],
  [86, "Heavy snow showers"],
  [56, "Light freezing drizzle"],
  [57, "Heavy freezing drizzle"],
  [66, "Light freezing rain"],
  [67, "Heavy freezing rain"],
  [95, "Thunderstorm"],
  [96, "Thunderstorm with small hail"],
  [97, "Heavy thunderstorm"],
  [99, "Thunderstorm with large hail"],
] as const;

const descriptions = new Map<number, string>(weatherCodes);
const severity = new Map<number, number>(weatherCodes.map(([code], rank) => [code, rank]));
const severeCodes = new Set([65, 82, 75, 86, 56, 57, 66, 67, 95, 96, 97, 99]);

export function isWeatherCode(code: number): boolean {
  return descriptions.has(code);
}

export function isFog(code: number): boolean {
  return code === 45 || code === 48;
}

export function isInstantWeatherCode(code: number): boolean {
  return code <= 3 || isFog(code);
}

export function isSevereWeather(code: number): boolean {
  return severeCodes.has(code);
}

export function weatherDescription(code: number): string {
  return descriptions.get(code) ?? "Conditions unavailable";
}

export function mostSevereWeatherCode(codes: number[]): number {
  return codes.reduce((worst, code) =>
    (severity.get(code) ?? -1) > (severity.get(worst) ?? -1) ? code : worst, 0);
}
