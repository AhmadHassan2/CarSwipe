import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { assistantEnabled } from "@/server/assistant/config";
import { AskChat } from "@/components/assistant/ask-chat";

export const metadata: Metadata = {
  title: "Ask CarSwipe",
  description: "Describe the car you want and get a shortlist of real CarSwipe listings.",
};

export default async function AskPage() {
  if (!assistantEnabled()) notFound();
  if (!(await auth())?.user?.id) redirect("/login?callbackUrl=/ask");
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6">
      <AskChat />
    </div>
  );
}
