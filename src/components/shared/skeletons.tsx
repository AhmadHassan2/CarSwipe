import { Skeleton } from "@/components/ui/skeleton";

/** Matches VehicleCard's layout so the grid doesn't shift when listings arrive. */
export function VehicleCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card" aria-hidden="true">
      <Skeleton className="aspect-[3/2] rounded-none" />
      <div className="space-y-2 p-4">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="mt-4 h-6 w-1/3" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="mt-4 h-3 w-1/2" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 8, className = "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" }: { count?: number; className?: string }) {
  return (
    <div className={`grid gap-4 ${className}`} role="status" aria-label="Loading listings">
      {Array.from({ length: count }, (_, i) => <VehicleCardSkeleton key={i} />)}
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="mb-6 space-y-2" aria-hidden="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-40" />
    </div>
  );
}
