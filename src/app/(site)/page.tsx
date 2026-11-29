import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VehicleGrid } from "@/components/vehicles/vehicle-card";
import { HeroSwipeDemo } from "@/components/landing/hero-swipe-demo";
import { getFeaturedVehicles, getMarketStats } from "@/server/services/vehicles";
import { BODY_STYLE_LABELS } from "@/features/vehicles/constants";
import { formatKm, formatNumber, formatPrice, vehicleTitle } from "@/lib/format";

export default async function HomePage() {
  const [featured, stats] = await Promise.all([getFeaturedVehicles(8), getMarketStats()]);

  return (
    <>
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-12 pb-16 sm:px-6 md:pt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{formatNumber(stats.active)} cars for sale across the Greater Toronto Area</p>
          <h1 className="mt-4 text-4xl font-bold sm:text-5xl lg:text-6xl">Find your next car, one swipe at a time.</h1>
          <p className="mt-5 max-w-lg text-lg text-muted-foreground">
            Swipe right to save a car and left to pass. Each swipe reorders what comes next by your budget, the brands you like and how far you’ll drive.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="brand" className="h-12 px-6 text-base">
              <Link href="/swipe">Start swiping <ArrowRight /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
              <Link href="/browse">Browse all cars</Link>
            </Button>
          </div>
          <dl className="mt-10 grid max-w-md grid-cols-3 divide-x border-y py-4">
            {[
              [formatNumber(stats.active), "cars listed"],
              [formatNumber(stats.sellers), "sellers"],
              [formatNumber(stats.cities), "cities"],
            ].map(([value, label]) => (
              <div key={label} className="px-4 first:pl-0">
                <dt className="sr-only">{label}</dt>
                <dd className="font-heading text-2xl font-semibold tabular-nums">{value}</dd>
                <dd className="text-sm text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <HeroSwipeDemo
          cars={featured.slice(0, 8).map((v) => ({
            id: v.id,
            title: vehicleTitle(v),
            trim: v.trim,
            price: formatPrice(v.price),
            km: formatKm(v.mileage),
            image: v.images[0]?.imageUrl ?? null,
          }))}
        />
      </section>

      {stats.bodyStyles.length > 0 && (
        <section className="border-t">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <h2 className="text-2xl font-bold sm:text-3xl">Shop by body style</h2>
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
              {stats.bodyStyles.map((b) => (
                <li key={b.bodyStyle}>
                  <Link
                    href={`/browse?bodyStyles=${b.bodyStyle}`}
                    className="block h-full rounded-xl border bg-card p-4 transition-colors hover:border-foreground/25"
                  >
                    <span className="block font-semibold">{BODY_STYLE_LABELS[b.bodyStyle]}</span>
                    <span className="mt-1 block text-sm text-muted-foreground tabular-nums">{b.count} {b.count === 1 ? "car" : "cars"}</span>
                    <span className="block text-sm text-muted-foreground tabular-nums">from {formatPrice(b.fromPrice)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">Most saved this week</h2>
              <p className="mt-1 text-muted-foreground">The cars buyers on CarSwipe are hearting most.</p>
            </div>
            <Button asChild variant="ghost">
              <Link href="/browse">See all {formatNumber(stats.active)} <ArrowRight /></Link>
            </Button>
          </div>
          <VehicleGrid vehicles={featured} />
        </section>
      )}

      <section className="border-t">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">Selling a car?</h2>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Listing is free. Add up to 20 photos, set your price, and buyers whose budget and style match your car see it in their swipe deck. They message you in the app, so your number stays private.
            </p>
          </div>
          <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
            <Link href="/sell">List your car <ArrowRight /></Link>
          </Button>
        </div>
      </section>
    </>
  );
}
