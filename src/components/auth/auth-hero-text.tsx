"use client";

import { usePathname } from "next/navigation";

const COPY: Record<string, { title: string; body: string }> = {
  "/login": { title: "Welcome back", body: "Your garage, saved searches and seller conversations are where you left them." },
  "/signup": { title: "Join CarSwipe", body: "Swipe through cars from dealers and private sellers across the Greater Toronto Area, and keep the ones you like." },
  "/onboarding": { title: "Set up your feed", body: "Four quick questions so the first cars you see fit your budget and the way you drive." },
};

/** Large headline over the photo. It changes with the auth step. */
export function AuthHeroText() {
  const pathname = usePathname();
  const copy = COPY[pathname] ?? COPY["/login"]!;
  return (
    <div className="max-w-md">
      <h1 className="text-5xl font-bold text-white sm:text-6xl">{copy.title}</h1>
      <p className="mt-5 text-lg text-white/80">{copy.body}</p>
    </div>
  );
}
