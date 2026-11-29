"use client";

import { Heart } from "lucide-react";
import { useToggleSave } from "@/hooks/use-toggle-save";
import { cn } from "@/lib/utils";

export function SaveButton({ vehicleId, className, variant = "overlay" }: { vehicleId: string; className?: string; variant?: "overlay" | "outline" }) {
  const { saved, toggle } = useToggleSave(vehicleId);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }}
      aria-pressed={saved}
      aria-label={saved ? "Remove from My Garage" : "Save to My Garage"}
      className={cn(
        "flex items-center justify-center transition-[transform,background-color] duration-150 active:scale-95",
        variant === "overlay"
          ? "size-10 rounded-full bg-white/95 text-zinc-800 shadow-sm hover:bg-white"
          : "h-10 gap-2 rounded-lg border bg-surface px-4 text-sm font-medium hover:bg-muted",
        className,
      )}
    >
      <Heart className={cn("size-[18px]", saved && "fill-like text-like")} />
      {variant === "outline" && (saved ? "Saved" : "Save")}
    </button>
  );
}
