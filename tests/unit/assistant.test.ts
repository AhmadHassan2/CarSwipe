import { describe, expect, it } from "vitest";
import {
  browseLink, compareNumbers, explainFacts, searchInputSchema, toFilters, toProfile, type FactCar,
} from "@/features/assistant/search";
import { parseFilters } from "@/features/vehicles/filters";
import { rankVehicles, type ScoringCandidate } from "@/features/recommendations/score";

const parse = (raw: unknown) => searchInputSchema.parse(raw);

/** Mirrors buildVehicleWhere's price/body/make predicate for in-memory checks. */
function passes(car: { price: number; bodyStyle: string; make: string }, f: ReturnType<typeof toFilters>) {
  if (f.maxPrice !== undefined && car.price > f.maxPrice) return false;
  if (f.minPrice !== undefined && car.price < f.minPrice) return false;
  if (f.bodyStyles && !f.bodyStyles.includes(car.bodyStyle as never)) return false;
  if (f.makes && !f.makes.some((m) => m.toLowerCase() === car.make.toLowerCase())) return false;
  return true;
}

describe("budget boundaries", () => {
  const atBudget = { price: 25000, bodyStyle: "SUV", make: "Toyota" };
  const under = { price: 24999, bodyStyle: "SUV", make: "Toyota" };

  it('"under $25,000" excludes a car at exactly $25,000', () => {
    const f = toFilters(parse({ requirements: { maxPrice: 25000, maxPriceInclusive: false } }).requirements);
    expect(f.maxPrice).toBe(24999);
    expect(passes(atBudget, f)).toBe(false);
    expect(passes(under, f)).toBe(true);
  });

  it('"up to $25,000" includes it, and inclusive is the default', () => {
    const f = toFilters(parse({ requirements: { maxPrice: 25000, maxPriceInclusive: true } }).requirements);
    expect(passes(atBudget, f)).toBe(true);
    expect(toFilters(parse({ requirements: { maxPrice: 25000 } }).requirements).maxPrice).toBe(25000);
  });

  it("the Browse link reproduces the exclusive ceiling exactly", () => {
    const link = browseLink(parse({ requirements: { maxPrice: 25000, maxPriceInclusive: false, bodyStyles: ["SUV"] } }));
    const back = parseFilters(new URL(link.url, "http://x").searchParams);
    expect(back.maxPrice).toBe(24999);
    expect(back.bodyStyles).toEqual(["SUV"]);
  });
});

describe("requirements vs preferences", () => {
  const now = Date.now();
  const car = (id: string, make: string): ScoringCandidate => ({
    id, make, model: "X", year: 2020, price: 22000, mileage: 60000, bodyStyle: "SUV",
    latitude: 43.589, longitude: -79.6441, publishedAt: new Date(now), saveCount: 0,
  });

  it("preferred brands rank first, but other brands still appear", () => {
    const input = parse({ requirements: { maxPrice: 25000, bodyStyles: ["SUV"] }, preferences: { makes: ["toyota", "Honda"] } });
    const f = toFilters(input.requirements);
    expect(f.makes).toBeUndefined(); // a preference never becomes a filter
    const ranked = rankVehicles([car("a", "Mazda"), car("b", "Honda"), car("c", "Toyota")], toProfile(input.preferences, input.requirements));
    expect(ranked.map((c) => c.make).slice(0, 2).sort()).toEqual(["Honda", "Toyota"]);
    expect(ranked.map((c) => c.make)).toContain("Mazda");
  });

  it("required makes filter out every other brand", () => {
    const f = toFilters(parse({ requirements: { makes: ["toyota"] } }).requirements);
    expect(f.makes).toEqual(["Toyota"]);
    expect(passes({ price: 1, bodyStyle: "SUV", make: "Mazda" }, f)).toBe(false);
  });

  it("flags preferences the website can't reproduce", () => {
    const link = browseLink(parse({ preferences: { makes: ["Toyota"] } }));
    expect(link.url).not.toContain("makes=");
    expect(link.caveats.join(" ")).toMatch(/Brand preferences \(Toyota\)/);
  });

  it("defaults the radius to Browse's 50 km and keeps it in the link", () => {
    const f = toFilters(parse({ requirements: { location: "mississauga" } }).requirements);
    expect(f).toMatchObject({ location: "Mississauga, ON", radius: 50 });
  });

  it("rejects unknown requirement keys instead of silently ignoring them", () => {
    expect(() => parse({ requirements: { colour: "red" } })).toThrow();
  });
});

describe("facts", () => {
  const c: FactCar = {
    make: "Toyota", model: "RAV4", year: 2021, price: 22900, mileage: 48000, bodyStyle: "SUV",
    transmission: "AUTOMATIC", fuelType: "GASOLINE", horsepower: null, owners: 1, latitude: 43.6532, longitude: -79.3832,
  };
  it("uses listing values only and lists missing specs", () => {
    const facts = explainFacts(c, parse({ requirements: { maxPrice: 25000, location: "Mississauga" }, preferences: { makes: ["Toyota"] } }));
    expect(facts.underBudgetBy).toBe(2100);
    expect(facts.matchesPreferredMake).toBe(true);
    expect(facts.distanceKm).toBeGreaterThan(20);
    expect(facts.missing).toEqual(["horsepower"]);
  });
});

describe("compareNumbers", () => {
  const a = { id: "a", price: 24000, year: 2020, mileage: 50000, horsepower: 200, owners: 1 };
  const b = { id: "b", price: 22500, year: 2019, mileage: 68000, horsepower: null, owners: 2 };

  it("computes differences against the first car", () => {
    const r = compareNumbers([a, b]);
    expect(r.differences).toEqual([{ vs: "b", price: -1500, mileage: 18000, year: -1, horsepower: null, owners: 1 }]);
  });

  it("picks the best per field and skips fields with one known value or a tie", () => {
    const r = compareNumbers([a, b]);
    expect(r.best.lowestPrice).toEqual(["b"]);
    expect(r.best.lowestMileage).toEqual(["a"]);
    expect(r.best.mostHorsepower).toEqual([]);
    expect(compareNumbers([a, { ...a, id: "c" }]).best.lowestPrice).toEqual([]);
  });

  it("handles an empty list", () => {
    expect(compareNumbers([]).differences).toEqual([]);
  });
});
