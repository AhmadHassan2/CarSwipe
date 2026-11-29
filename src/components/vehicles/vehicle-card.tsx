import Link from "next/link";
import { VehicleImage } from "./vehicle-image";
import { SaveButton } from "./save-button";
import { formatKm, formatPrice, timeAgo, vehicleTitle } from "@/lib/format";
import { SELLER_TYPE_LABELS, TRANSMISSION_LABELS } from "@/features/vehicles/constants";
import type { VehicleCardData } from "@/server/services/vehicles";
import { cn } from "@/lib/utils";

type CardVehicle = Pick<
  VehicleCardData,
  "id" | "year" | "make" | "model" | "trim" | "price" | "mileage" | "location" | "transmission" | "condition" | "status" | "publishedAt" | "images" | "seller"
>;

export function VehicleCard({ vehicle, priority, className }: { vehicle: CardVehicle; priority?: boolean; className?: string }) {
  const title = vehicleTitle(vehicle);
  const unavailable = vehicle.status === "SOLD" || vehicle.status === "PENDING";
  const listed = vehicle.publishedAt ? timeAgo(vehicle.publishedAt) : null;
  const meta = [formatKm(vehicle.mileage), vehicle.transmission && TRANSMISSION_LABELS[vehicle.transmission], vehicle.location.split(",")[0]].filter(Boolean);
  return (
    <article className={cn("group relative flex flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/20", className)}>
      <div className="relative aspect-[3/2] overflow-hidden bg-muted">
        <VehicleImage
          src={vehicle.images[0]?.imageUrl}
          alt={vehicle.images[0]?.alt ?? title}
          sizes="(min-width: 1280px) 300px, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw"
          priority={priority}
          className="transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        />
        {unavailable && (
          <span className="absolute bottom-3 left-3 rounded-md bg-zinc-900/85 px-2 py-0.5 text-xs font-semibold text-white">
            {vehicle.status === "SOLD" ? "Sold" : "Sale pending"}
          </span>
        )}
        <SaveButton vehicleId={vehicle.id} className="absolute top-3 right-3 z-10" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="truncate font-sans font-semibold tracking-normal">
          <Link href={`/vehicles/${vehicle.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {title}
          </Link>
        </h3>
        <p className="truncate text-sm text-muted-foreground">
          {vehicle.trim ?? "\u00a0"}
          {vehicle.condition === "CERTIFIED" && <span> · Certified pre-owned</span>}
        </p>
        <p className="mt-3 font-heading text-xl font-semibold tabular-nums">{formatPrice(vehicle.price)}</p>
        <p className="mt-1 truncate text-sm text-muted-foreground">{meta.join(" · ")}</p>
        <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
          {SELLER_TYPE_LABELS[vehicle.seller.sellerType]}
          {listed && ` · Listed ${listed}`}
        </p>
      </div>
    </article>
  );
}

export function VehicleGrid({ vehicles, className }: { vehicles: CardVehicle[]; className?: string }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4", className)}>
      {vehicles.map((v, i) => (
        <VehicleCard key={v.id} vehicle={v} priority={i < 4} />
      ))}
    </div>
  );
}
