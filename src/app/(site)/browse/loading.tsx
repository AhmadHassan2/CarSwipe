import { GridSkeleton, PageHeaderSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageHeaderSkeleton />
      <div className="grid gap-8 lg:grid-cols-[17rem_1fr]">
        <Skeleton className="hidden h-[32rem] rounded-xl lg:block" />
        <div className="space-y-5">
          <Skeleton className="h-10 w-full rounded-lg" />
          <GridSkeleton count={6} className="sm:grid-cols-2 xl:grid-cols-3" />
        </div>
      </div>
    </div>
  );
}
