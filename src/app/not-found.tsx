import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-6 py-10">
      <Logo />
      <div className="flex flex-1 flex-col justify-center py-16">
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">This page isn’t here</h1>
        <p className="mt-3 text-muted-foreground">
          The listing may have sold or been removed, or the link has a typo.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild><Link href="/browse">Browse cars</Link></Button>
          <Button asChild variant="outline"><Link href="/">Go home</Link></Button>
        </div>
      </div>
    </main>
  );
}
