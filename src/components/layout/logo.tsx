import Link from "next/link";
import { cn } from "@/lib/utils";

/** Same artwork as src/app/icon.svg: a car on the brand gradient card. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <defs>
        <linearGradient id="cs-brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7B3FE4" />
          <stop offset="100%" stopColor="#D9549A" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="url(#cs-brand)" />
      <g transform="translate(0 -1.7)">
        <path fill="#fff" d="M5 21v-2.6c0-.9.6-1.6 1.4-1.8l3.2-.8 2.9-3.3c.5-.6 1.3-1 2.1-1h5.2c.8 0 1.6.4 2.1 1l2.7 3.3 2.2.6c.8.2 1.3.9 1.3 1.7V21c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1Z" />
        <path fill="url(#cs-brand)" d="M12.7 16.2l2-2.4c.2-.3.6-.4.9-.4h2.2v2.8Zm6.6 0v-2.8h1.5c.4 0 .7.1.9.4l1.9 2.4Z" />
        <circle cx="10.5" cy="22" r="2.7" fill="#1C1C1F" />
        <circle cx="10.5" cy="22" r="1" fill="#fff" />
        <circle cx="21.5" cy="22" r="2.7" fill="#1C1C1F" />
        <circle cx="21.5" cy="22" r="1" fill="#fff" />
      </g>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2 rounded-lg", className)} aria-label="CarSwipe home">
      <LogoMark />
      <span className="text-[1.15rem] font-semibold tracking-tight">
        CarSwipe
      </span>
    </Link>
  );
}
