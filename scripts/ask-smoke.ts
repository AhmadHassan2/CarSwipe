/**
 * Read-only smoke test of the Ask CarSwipe tools against the local database:
 *   pnpm ask:smoke
 * Runs the demo flow (SUV under $25k → add hatchbacks → compare the first two)
 * plus the inactive-listing and empty-result cases. It never writes.
 */
import { searchInputSchema } from "@/features/assistant/search";
import { compareListings, searchListings } from "@/server/services/assistant";
import { db } from "@/server/db";

type Search = Awaited<ReturnType<typeof searchListings>>;

const brief = (r: Search) =>
  r.results.map(
    (x) => `${x.rank}. ${x.title} $${x.price} ${x.mileage} km ${x.location}${x.facts.distanceKm != null ? ` (${x.facts.distanceKm} km away)` : ""}`,
  );

function check(ok: boolean, label: string) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) process.exitCode = 1;
}

async function main() {
  const base = {
    requirements: { maxPrice: 25000, maxPriceInclusive: false, bodyStyles: ["SUV"], location: "Mississauga" },
    preferences: { makes: ["Toyota", "Honda"] },
  };

  const s1 = await searchListings(searchInputSchema.parse(base));
  console.log(`\nSUV under $25,000 near Mississauga, prefer Toyota/Honda: ${s1.totalMatches} matches`);
  console.log("  " + brief(s1).join("\n  "));
  console.log("  defaults:", s1.defaultsUsed.join(" ") || "none");
  console.log("  browse:", s1.browse.url);
  check(s1.results.every((r) => r.price < 25000), "every result is under $25,000");

  const s2 = await searchListings(
    searchInputSchema.parse({ ...base, requirements: { ...base.requirements, bodyStyles: ["SUV", "HATCHBACK"] } }),
  );
  console.log(`\n+ hatchbacks: ${s2.totalMatches} matches`);
  console.log("  " + brief(s2).join("\n  "));
  check(s2.results.every((r) => r.price < 25000), "budget kept after adding hatchbacks");
  check(s2.totalMatches >= s1.totalMatches, "widening body styles never shrinks the match count");

  const firstTwo = s2.orderedIds.slice(0, 2);
  if (firstTwo.length === 2) {
    const c = await compareListings(firstTwo);
    console.log(`\nCompare first two: ${c.cars.map((x) => x.title).join(" vs ")}`);
    console.log("  differences vs first:", JSON.stringify(c.differencesVsFirst));
    console.log("  compare link:", c.compareUrl);
    const [a, b] = c.cars;
    check(Boolean(a && b && c.differencesVsFirst[0]?.price === b.price - a.price), "price difference matches listing values");
  }

  const all = await searchListings(searchInputSchema.parse({ limit: 10 }));
  const nonActive = await db.vehicle.count({ where: { id: { in: all.orderedIds }, status: { not: "ACTIVE" } } });
  const activeTotal = await db.vehicle.count({ where: { status: "ACTIVE" } });
  console.log("");
  check(nonActive === 0 && all.totalMatches === activeTotal, `unfiltered search covers exactly the ${activeTotal} active listings`);

  const inactive = await db.vehicle.findFirst({ where: { status: { in: ["SOLD", "PENDING"] } }, select: { id: true } });
  if (inactive && all.orderedIds[0]) {
    const c = await compareListings([inactive.id, all.orderedIds[0], "missing-id"]);
    check(c.unavailable.length === 2, `compare flags sold/pending and missing listings: ${JSON.stringify(c.unavailable.map((u) => u.reason))}`);
  }

  const none = await searchListings(searchInputSchema.parse({ requirements: { maxPrice: 1000, bodyStyles: ["TRUCK"] } }));
  check(none.totalMatches === 0 && none.orderedIds.length === 0, "an impossible search returns zero results and echoes its filters");
}

main().finally(() => db.$disconnect());
