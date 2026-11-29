import Link from "next/link";
import { ArrowUpRight, Info, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VehicleImage } from "@/components/vehicles/vehicle-image";
import { formatKm, formatPrice } from "@/lib/format";
import type { CompareResult, SearchResult } from "@/server/services/assistant";
import { cn } from "@/lib/utils";

/** Tool URLs are absolute (for Claude); in the app, link by path. */
const toPath = (url: string) => {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
};

const signed = (n: number, fmt: (v: number) => string) => (n === 0 ? "same" : `${n > 0 ? "+" : "−"}${fmt(Math.abs(n))}`);

export function ShortlistBlock({ data }: { data: SearchResult }) {
  return (
    <section className="space-y-3" aria-label="Shortlist">
      <p className="text-xs text-muted-foreground">
        {data.totalMatches} {data.totalMatches === 1 ? "car matches" : "cars match"} your requirements
        {data.results.length > 0 && data.totalMatches > data.results.length ? ` · showing the top ${data.results.length}` : ""}
      </p>
      {data.results.length > 0 && (
        <ol className="grid gap-3">
          {data.results.map((r) => (
            <li key={r.id}>
              <Link href={toPath(r.url)} className="group flex gap-4 rounded-xl border bg-card p-3 transition-colors hover:border-foreground/20">
                <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-muted">
                  <VehicleImage src={r.image} alt={r.title} sizes="112px" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate font-medium">
                      <span className="mr-1.5 text-muted-foreground tabular-nums">{r.rank}.</span>
                      {r.title}
                    </p>
                    <p className="shrink-0 font-semibold tabular-nums">{formatPrice(r.price)}</p>
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{[r.trim, formatKm(r.mileage), r.transmission].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><MapPin className="size-3.5" />{r.location}{r.facts.distanceKm != null && ` · ${r.facts.distanceKm} km away`}</span>
                    {r.facts.underBudgetBy != null && r.facts.underBudgetBy > 0 && <span>{formatPrice(r.facts.underBudgetBy)} under budget</span>}
                    {r.facts.matchesPreferredMake && <span>Preferred brand</span>}
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
              </Link>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link href={toPath(data.browse.url)}>Open this search in CarSwipe <ArrowUpRight /></Link>
        </Button>
        {data.defaultsUsed.length > 0 && <p className="text-xs text-muted-foreground sm:text-right">{data.defaultsUsed.join(" ")}</p>}
      </div>
      {data.browse.caveats.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          {data.browse.caveats.map((c) => (
            <li key={c} className="flex gap-2"><Info className="mt-0.5 size-3.5 shrink-0" />{c}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CompareBlock({ data }: { data: CompareResult }) {
  const [base, ...rest] = data.cars;
  if (!base) return <p className="text-sm text-muted-foreground">None of those listings are available to compare.</p>;
  const diff = (id: string) => data.differencesVsFirst.find((d) => d.vs === id);
  const best = (key: keyof CompareResult["best"], id: string) => data.best[key]?.includes(id);

  const rows: { label: string; value: (c: (typeof data.cars)[number]) => string; delta?: (id: string) => string | null; bestKey?: keyof CompareResult["best"] }[] = [
    { label: "Price", value: (c) => formatPrice(c.price), delta: (id) => { const d = diff(id); return d ? signed(d.price, formatPrice) : null; }, bestKey: "lowestPrice" },
    { label: "Mileage", value: (c) => formatKm(c.mileage), delta: (id) => { const d = diff(id); return d ? signed(d.mileage, formatKm) : null; }, bestKey: "lowestMileage" },
    { label: "Year", value: (c) => String(c.year), delta: (id) => { const d = diff(id); return d ? signed(d.year, (v) => `${v} yr`) : null; }, bestKey: "newestYear" },
    { label: "Horsepower", value: (c) => (c.horsepower != null ? `${c.horsepower} hp` : "Not listed"), delta: (id) => { const d = diff(id); return d && d.horsepower != null ? signed(d.horsepower, (v) => `${v} hp`) : null; }, bestKey: "mostHorsepower" },
    { label: "Owners", value: (c) => (c.owners != null ? String(c.owners) : "Not listed"), bestKey: "fewestOwners" },
    { label: "Drivetrain", value: (c) => c.drivetrain ?? "Not listed" },
    { label: "Transmission", value: (c) => c.transmission ?? "Not listed" },
    { label: "Location", value: (c) => c.location },
  ];

  return (
    <section className="space-y-3" aria-label="Comparison">
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[480px] text-sm">
          <caption className="sr-only">Comparison of {data.cars.map((c) => c.title).join(", ")}</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="w-28 p-3 text-left font-medium text-muted-foreground"><span className="sr-only">Spec</span></th>
              {data.cars.map((c) => (
                <th key={c.id} scope="col" className="p-3 text-left align-top font-medium">
                  <Link href={toPath(c.url)} className="hover:underline">{c.title}</Link>
                  {c.status !== "ACTIVE" && <span className="ml-1.5 text-xs font-normal text-muted-foreground">({c.status === "SOLD" ? "sold" : "pending"})</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b last:border-0">
                <th scope="row" className="p-3 text-left font-normal text-muted-foreground">{row.label}</th>
                {data.cars.map((c) => {
                  const isBest = row.bestKey ? best(row.bestKey, c.id) : false;
                  const delta = c.id !== base.id ? row.delta?.(c.id) : null;
                  return (
                    <td key={c.id} className={cn("p-3 tabular-nums", isBest && "font-semibold")}>
                      {row.value(c)}
                      {delta && <span className="block text-xs font-normal text-muted-foreground">{delta} vs {base.title.split(" ").slice(1).join(" ")}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rest.length === 0 && <p className="text-xs text-muted-foreground">Only one of those listings is still available.</p>}
      {data.unavailable.length > 0 && (
        <p className="text-xs text-muted-foreground">{data.unavailable.map((u) => u.reason).join(" · ")}</p>
      )}
      {data.compareUrl && (
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link href={toPath(data.compareUrl)}>Open comparison in CarSwipe <ArrowUpRight /></Link>
        </Button>
      )}
    </section>
  );
}
