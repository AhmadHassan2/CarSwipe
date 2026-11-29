import { z } from "zod";
import {
  BODY_STYLES, CONDITIONS, DRIVETRAINS, FUEL_TYPES, MAKES, SELLER_TYPES, TRANSMISSIONS,
} from "@/features/vehicles/constants";
import { filtersToSearchParams, type VehicleFilters } from "@/features/vehicles/filters";
import { EMPTY_PROFILE, type PreferenceProfile } from "@/features/recommendations/score";
import { CITIES, distanceKm, findCity } from "@/lib/locations";

/**
 * Pure logic behind Ask CarSwipe: turns a structured search (hard
 * requirements + soft preferences) into the same `VehicleFilters` the Browse
 * page uses, a ranking profile, a Browse link, and fact lists for each result.
 */

/** Browse's default radius when a city is picked without one (filter-panel.tsx). */
export const DEFAULT_RADIUS_KM = 50;

const enumList = <T extends string>(values: readonly T[]) => z.array(z.enum(values as [T, ...T[]])).max(values.length).optional();
const makeList = z.array(z.string().trim().min(1).max(60)).max(20).optional();
const money = z.number().int().min(0).max(10_000_000);

export const requirementsSchema = z
  .object({
    maxPrice: money.optional().describe("Budget ceiling in CAD, whole dollars"),
    maxPriceInclusive: z
      .boolean()
      .optional()
      .describe('false for "under $X" / "less than $X" (a car at exactly $X is excluded); true for "up to $X" / "at most $X" / "$X or less". Defaults to true.'),
    minPrice: money.optional(),
    makes: makeList.describe("Only these makes. Use only when the buyer insists on a brand; otherwise put brands in preferences."),
    bodyStyles: enumList(BODY_STYLES),
    minYear: z.number().int().min(1950).max(2100).optional(),
    maxYear: z.number().int().min(1950).max(2100).optional(),
    maxMileage: z.number().int().min(0).max(2_000_000).optional().describe("Kilometres"),
    transmissions: enumList(TRANSMISSIONS),
    fuelTypes: enumList(FUEL_TYPES),
    drivetrains: enumList(DRIVETRAINS),
    conditions: enumList(CONDITIONS),
    sellerType: z.enum(SELLER_TYPES as [string, ...string[]]).optional(),
    location: z
      .string()
      .trim()
      .max(80)
      .optional()
      .describe(`A supported city: ${CITIES.map((c) => c.name).join(", ")}`),
    radiusKm: z.number().int().min(10).max(500).optional().describe(`Search radius around location. Defaults to ${DEFAULT_RADIUS_KM} km.`),
  })
  .strict();

export const preferencesSchema = z
  .object({
    makes: makeList.describe("Preferred brands: ranked higher, but other brands can still appear"),
    bodyStyles: enumList(BODY_STYLES),
    maxMileage: z.number().int().min(0).max(2_000_000).optional(),
    minYear: z.number().int().min(1950).max(2100).optional(),
  })
  .strict();

export const SORTS = ["recommended", "price_asc", "mileage_asc", "year_desc"] as const;
export type AssistantSort = (typeof SORTS)[number];

export const searchInputSchema = z.object({
  requirements: requirementsSchema.default({}),
  preferences: preferencesSchema.default({}),
  sort: z.enum(SORTS).default("recommended"),
  limit: z.number().int().min(1).max(10).default(3),
});

export type SearchInput = z.output<typeof searchInputSchema>;
export type Requirements = SearchInput["requirements"];
export type Preferences = SearchInput["preferences"];

/** Canonical make spelling ("toyota" → "Toyota") so DB matches and links stay tidy. */
function canonicalMakes(makes: string[] | undefined) {
  if (!makes?.length) return undefined;
  return [...new Set(makes.map((m) => MAKES.find((k) => k.toLowerCase() === m.toLowerCase()) ?? m))];
}

/** Prices are whole dollars, so an exclusive ceiling of $X is exactly maxPrice X − 1. */
export function effectiveMaxPrice(r: Pick<Requirements, "maxPrice" | "maxPriceInclusive">) {
  if (r.maxPrice === undefined) return undefined;
  return r.maxPriceInclusive === false ? r.maxPrice - 1 : r.maxPrice;
}

export type LocationResult = { label: string; lat: number; lng: number; radiusKm: number; radiusDefaulted: boolean } | null;

export function resolveLocation(r: Requirements): { location: LocationResult; unknownLocation?: string } {
  if (!r.location) return { location: null };
  const city = findCity(r.location);
  if (!city) return { location: null, unknownLocation: r.location };
  return {
    location: {
      label: `${city.name}, ${city.province}`,
      lat: city.lat,
      lng: city.lng,
      radiusKm: r.radiusKm ?? DEFAULT_RADIUS_KM,
      radiusDefaulted: r.radiusKm === undefined,
    },
  };
}

/** Hard requirements as the shared Browse filter shape. */
export function toFilters(r: Requirements, sort: AssistantSort = "recommended"): VehicleFilters {
  const { location } = resolveLocation(r);
  const f: VehicleFilters = {
    minPrice: r.minPrice,
    maxPrice: effectiveMaxPrice(r),
    makes: canonicalMakes(r.makes),
    bodyStyles: r.bodyStyles?.length ? r.bodyStyles : undefined,
    minYear: r.minYear,
    maxYear: r.maxYear,
    maxMileage: r.maxMileage,
    transmissions: r.transmissions?.length ? r.transmissions : undefined,
    fuelTypes: r.fuelTypes?.length ? r.fuelTypes : undefined,
    drivetrains: r.drivetrains?.length ? r.drivetrains : undefined,
    conditions: r.conditions?.length ? r.conditions : undefined,
    sellerType: r.sellerType,
    location: location?.label,
    radius: location?.radiusKm,
    sort: sort === "recommended" ? undefined : sort,
  };
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as VehicleFilters;
}

/** Ranking profile: preferences first, falling back to the matching requirement. */
export function toProfile(p: Preferences, r: Requirements): PreferenceProfile {
  const { location } = resolveLocation(r);
  return {
    ...EMPTY_PROFILE,
    passedMakes: new Map(),
    minPrice: r.minPrice,
    maxPrice: effectiveMaxPrice(r),
    makes: canonicalMakes(p.makes) ?? canonicalMakes(r.makes) ?? [],
    bodyStyles: p.bodyStyles ?? r.bodyStyles ?? [],
    minYear: p.minYear ?? r.minYear,
    maxYear: r.maxYear,
    maxMileage: p.maxMileage ?? r.maxMileage,
    latitude: location?.lat,
    longitude: location?.lng,
    radiusKm: location?.radiusKm,
  };
}

export type FactCar = {
  make: string;
  model: string;
  year: number;
  price: number;
  mileage: number;
  bodyStyle: string | null;
  transmission: string | null;
  fuelType: string | null;
  horsepower?: number | null;
  owners?: number | null;
  latitude: number | null;
  longitude: number | null;
};

export type Facts = {
  /** Positive = this many dollars under the stated budget. */
  underBudgetBy: number | null;
  matchesPreferredMake: boolean | null;
  matchesPreferredBodyStyle: boolean | null;
  withinPreferredMileage: boolean | null;
  distanceKm: number | null;
  missing: string[];
};

/** Facts from listing values only — no guesses about reliability, history or condition. */
export function explainFacts(car: FactCar, input: Pick<SearchInput, "requirements" | "preferences">): Facts {
  const { requirements: r, preferences: p } = input;
  const { location } = resolveLocation(r);
  const prefMakes = canonicalMakes(p.makes);
  const missing: string[] = [];
  if (!car.transmission) missing.push("transmission");
  if (!car.fuelType) missing.push("fuel type");
  if (car.horsepower == null) missing.push("horsepower");
  if (car.owners == null) missing.push("number of owners");
  return {
    underBudgetBy: r.maxPrice !== undefined ? r.maxPrice - car.price : null,
    matchesPreferredMake: prefMakes ? prefMakes.some((m) => m.toLowerCase() === car.make.toLowerCase()) : null,
    matchesPreferredBodyStyle: p.bodyStyles?.length ? Boolean(car.bodyStyle && p.bodyStyles.includes(car.bodyStyle as never)) : null,
    withinPreferredMileage: p.maxMileage !== undefined ? car.mileage <= p.maxMileage : null,
    distanceKm:
      location && car.latitude != null && car.longitude != null
        ? Math.round(distanceKm(location.lat, location.lng, car.latitude, car.longitude))
        : null,
    missing,
  };
}

/**
 * Browse link for the hard requirements, plus caveats for anything the
 * website can't reproduce. Every requirement maps to a Browse filter exactly
 * (including exclusive price ceilings), so only soft preferences and the
 * recommended ordering need a caveat.
 */
export function browseLink(input: Pick<SearchInput, "requirements" | "preferences" | "sort">, appUrl = "") {
  const filters = toFilters(input.requirements, input.sort);
  const qs = filtersToSearchParams(filters).toString();
  const caveats: string[] = [];
  const p = input.preferences;
  if (p.makes?.length) caveats.push(`Brand preferences (${canonicalMakes(p.makes)!.join(", ")}) aren't applied on the website; it shows every brand that meets your requirements.`);
  if (p.bodyStyles?.length) caveats.push("Body-style preferences aren't applied on the website.");
  if (p.maxMileage !== undefined || p.minYear !== undefined) caveats.push("Mileage and year preferences aren't applied on the website.");
  if (input.sort === "recommended") caveats.push("The website sorts by newest listing rather than by how well each car fits you.");
  const { unknownLocation } = resolveLocation(input.requirements);
  if (unknownLocation) caveats.push(`"${unknownLocation}" isn't a supported city, so no location filter was applied.`);
  return { url: `${appUrl}/browse${qs ? `?${qs}` : ""}`, filters, caveats };
}

// ---- Comparison ----------------------------------------------------------

export type CompareCar = { id: string; price: number; year: number; mileage: number; horsepower: number | null; owners: number | null };

export type Diff = { vs: string; price: number; mileage: number; year: number; horsepower: number | null; owners: number | null };

/**
 * Differences of every car relative to the first one (positive = more than
 * the first car), plus which car is best on each numeric field.
 */
export function compareNumbers(cars: CompareCar[]) {
  const [base, ...rest] = cars;
  if (!base) return { baseId: null, differences: [], best: {} as Record<string, string[]> };
  const differences: Diff[] = rest.map((c) => ({
    vs: c.id,
    price: c.price - base.price,
    mileage: c.mileage - base.mileage,
    year: c.year - base.year,
    horsepower: c.horsepower != null && base.horsepower != null ? c.horsepower - base.horsepower : null,
    owners: c.owners != null && base.owners != null ? c.owners - base.owners : null,
  }));
  const pick = (get: (c: CompareCar) => number | null, dir: "min" | "max") => {
    const vals = cars.map((c) => ({ id: c.id, v: get(c) })).filter((x): x is { id: string; v: number } => x.v != null);
    if (vals.length < 2) return [];
    const target = dir === "min" ? Math.min(...vals.map((x) => x.v)) : Math.max(...vals.map((x) => x.v));
    if (vals.every((x) => x.v === target)) return [];
    return vals.filter((x) => x.v === target).map((x) => x.id);
  };
  return {
    baseId: base.id,
    differences,
    best: {
      lowestPrice: pick((c) => c.price, "min"),
      lowestMileage: pick((c) => c.mileage, "min"),
      newestYear: pick((c) => c.year, "max"),
      mostHorsepower: pick((c) => c.horsepower, "max"),
      fewestOwners: pick((c) => c.owners, "min"),
    },
  };
}
