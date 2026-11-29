import { SiteHeader } from "@/components/layout/site-header";
import { assistantEnabled } from "@/server/assistant/config";
import { auth } from "@/server/auth";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileNav } from "@/components/layout/mobile-nav";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader askEnabled={assistantEnabled()} />
      <main id="main" className="flex-1 pb-16 md:pb-0">
        {children}
      </main>
      <SiteFooter signedIn={Boolean((await auth())?.user?.id)} />
      <MobileNav />
    </>
  );
}
