import "server-only";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { buildVehicleWhere } from "./vehicles";
import { rankVehicles } from "@/features/recommendations/score";
import {
  browseLink, compareNumbers, explainFacts, resolveLocation, toFilters, toProfile, type SearchInput,
} from "@/features/assistant/search";
import {
  BODY_STYLE_LABELS, CONDITION_LABELS, DRIVETRAIN_LABELS, FUEL_TYPE_LABELS, SELLER_TYPE_LABELS, TRANSMISSION_LABELS,
} from "@/features/vehicles/constants";
import { vehicleTitle } from "@/lib/format";

/**
 * Read-only inventory access for Ask CarSwipe. Only ACTIVE listings are
 * searched; nothing here touches messages, accounts or unpublished listings,
 * and no seller contact details are returned.
 */

export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

const candidateSelect = {
  id: true, make: true, model: true, year: true, trim: true, price: true, mileage: true, location: true,
  latitude: true, longitude: true, bodyStyle: true, transmission: true, fuelType: true, drivetrain: true,
  condition: true, horsepower: true, owners: true, publishedAt: true,
  images: { orderBy: { position: "asc" }, take: 1, select: { imageUrl: true } },
  seller: { select: { sellerType: true } },
  _count: { select: { saved: true } },
} satisfies Prisma.VehicleSelect;

type Candidate = Prisma.VehicleGetPayload<{ select: typeof candidateSelect }>;

const SORTERS: Record<Exclude<SearchInput["sort"], "recommended">, (a: Candidate, b: Candidate) => number> = {
  price_asc: (a, b) => a.price - b.price,
  mileage_asc: (a, b) => a.mileage - b.mileage,
  year_desc: (a, b) => b.year - a.year,
};

export async function searchListings(input: SearchInput) {
  const filters = toFilters(input.requirements, input.sort);
  const { location, unknownLocation } = resolveLocation(input.requirements);
  const where: Prisma.VehicleWhereInput = { status: "ACTIVE", ...buildVehicleWhere(filters) };

  // Hard filters run in the database before anything is limited; ranking
  // then sees every eligible car.
  const candidates = await db.vehicle.findMany({ where, select: candidateSelect, orderBy: { publishedAt: "desc" } });
  let ranked = rankVehicles(
    candidates.map((c) => ({ ...c, saveCount: c._count.saved })),
    toProfile(input.preferences, input.requirements),
  );
  if (input.sort !== "recommended") ranked = [...ranked].sort(SORTERS[input.sort]); // stable: ties keep fit order

  const top = ranked.slice(0, input.limit);
  const base = appUrl();
  const browse = browseLink(input, base);

  return {
    appliedRequirements: input.requirements,
    appliedPreferences: input.preferences,
    sort: input.sort,
    defaultsUsed: location?.radiusDefaulted ? [`Radius defaulted to ${location.radiusKm} km around ${location.label} (the Browse page default).`] : [],
    warnings: unknownLocation ? [`"${unknownLocation}" isn't a supported city; no location filter was applied.`] : [],
    totalMatches: candidates.length,
    orderedIds: top.map((c) => c.id),
    results: top.map((c, i) => ({
      rank: i + 1,
      id: c.id,
      title: vehicleTitle(c),
      trim: c.trim,
      price: c.price,
      year: c.year,
      mileage: c.mileage,
      location: c.location,
      bodyStyle: c.bodyStyle ? BODY_STYLE_LABELS[c.bodyStyle] : null,
      transmission: c.transmission ? TRANSMISSION_LABELS[c.transmission] : null,
      fuelType: c.fuelType ? FUEL_TYPE_LABELS[c.fuelType] : null,
      drivetrain: c.drivetrain ? DRIVETRAIN_LABELS[c.drivetrain] : null,
      horsepower: c.horsepower,
      owners: c.owners,
      condition: CONDITION_LABELS[c.condition],
      sellerType: SELLER_TYPE_LABELS[c.seller.sellerType],
      image: c.images[0]?.imageUrl ?? null,
      url: `${base}/vehicles/${c.id}`,
      facts: explainFacts(c, input),
    })),
    browse: { url: browse.url, caveats: browse.caveats },
  };
}
export type SearchResult = Awaited<ReturnType<typeof searchListings>>;

const compareSelect = {
  id: true, make: true, model: true, year: true, trim: true, price: true, mileage: true, location: true,
  status: true, bodyStyle: true, transmission: true, fuelType: true, drivetrain: true, engine: true,
  horsepower: true, owners: true, condition: true,
  images: { orderBy: { position: "asc" }, take: 1, select: { imageUrl: true } },
} satisfies Prisma.VehicleSelect;

export async function compareListings(ids: string[]) {
  const unique = [...new Set(ids)].slice(0, 4);
  const rows = await db.vehicle.findMany({ where: { id: { in: unique } }, select: compareSelect });
  const byId = new Map(rows.map((r) => [r.id, r]));

  const unavailable: { id: string; reason: string }[] = [];
  const cars = [];
  for (const id of unique) {
    const v = byId.get(id);
    if (!v || v.status === "DRAFT" || v.status === "REMOVED") {
      unavailable.push({ id, reason: "Listing not found or no longer published" });
      continue;
    }
    if (v.status !== "ACTIVE") unavailable.push({ id, reason: v.status === "SOLD" ? "Sold" : "Sale pending" });
    cars.push(v);
  }

  const base = appUrl();
  const numbers = compareNumbers(cars);
  const missingSpecs = Object.fromEntries(
    cars.map((c) => [
      c.id,
      [
        c.horsepower == null && "horsepower",
        c.owners == null && "number of owners",
        !c.engine && "engine",
        !c.drivetrain && "drivetrain",
      ].filter(Boolean),
    ]),
  );

  return {
    cars: cars.map((c) => ({
      id: c.id,
      title: vehicleTitle(c),
      trim: c.trim,
      status: c.status,
      price: c.price,
      year: c.year,
      mileage: c.mileage,
      horsepower: c.horsepower,
      owners: c.owners,
      engine: c.engine,
      bodyStyle: c.bodyStyle ? BODY_STYLE_LABELS[c.bodyStyle] : null,
      transmission: c.transmission ? TRANSMISSION_LABELS[c.transmission] : null,
      drivetrain: c.drivetrain ? DRIVETRAIN_LABELS[c.drivetrain] : null,
      fuelType: c.fuelType ? FUEL_TYPE_LABELS[c.fuelType] : null,
      condition: CONDITION_LABELS[c.condition],
      location: c.location,
      image: c.images[0]?.imageUrl ?? null,
      url: `${base}/vehicles/${c.id}`,
    })),
    differencesVsFirst: numbers.differences,
    best: numbers.best,
    missingSpecs,
    unavailable,
    compareUrl: cars.length ? `${base}/compare?ids=${cars.map((c) => c.id).join(",")}` : null,
  };
}
export type CompareResult = Awaited<ReturnType<typeof compareListings>>;
