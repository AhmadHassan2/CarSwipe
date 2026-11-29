import Image from "next/image";
import { Logo } from "@/components/layout/logo";
import { AuthHeroText } from "@/components/auth/auth-hero-text";

// Real photo (Unsplash License): a Porsche 911 GT3 RS at golden hour.
const PHOTO = "https://images.unsplash.com/photo-1580274455191-1c62238fa333?auto=format&fit=crop&w=2400&q=85";

/**
 * Full-bleed photo with the headline on the left and the form on the right.
 * The `dark` class switches every token inside to the dark theme so the
 * form stays readable on the photo in both colour schemes.
 */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main id="main" className="auth-screen dark relative isolate flex min-h-dvh flex-1 flex-col text-foreground">
      {/* Fixed to the viewport so the photo stays put on scroll and overscroll never reveals the page background. */}
      <div className="fixed inset-0 -z-10 bg-zinc-950" aria-hidden="true">
        <Image src={PHOTO} alt="" fill loading="eager" fetchPriority="high" sizes="100vw" className="object-cover object-[65%_35%]" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-black/10" />
      </div>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-8 sm:px-10">
        <Logo className="text-white" />
        <div className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1fr_minmax(0,26rem)] lg:gap-20">
          <AuthHeroText />
          <div className="w-full rounded-xl border border-white/10 bg-zinc-950/80 p-6 sm:p-8">{children}</div>
        </div>
      </div>
    </main>
  );
}
