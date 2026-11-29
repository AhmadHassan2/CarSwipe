import { GridSkeleton, PageHeaderSkeleton } from "@/components/shared/skeletons";

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageHeaderSkeleton />
      <GridSkeleton count={4} />
    </div>
  );
}
