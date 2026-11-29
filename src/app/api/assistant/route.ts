import { z } from "zod";
import { enforceLimit, jsonError, readJson, requireUserId, route } from "@/server/api";
import { assistantEnabled } from "@/server/assistant/config";
import { runAssistant, type AssistantEvent } from "@/server/assistant/agent";

const bodySchema = z.object({
  message: z.string().trim().min(1, "Type a question").max(2000, "Keep it under 2,000 characters"),
  sessionId: z.string().uuid().optional(),
});

/**
 * Streams one Ask CarSwipe turn as Server-Sent Events. Local-only: returns
 * 404 unless ASK_CARSWIPE_ENABLED=true, because it runs on the developer's
 * own Claude Code login.
 */
export const POST = route(async (req: Request) => {
  if (!assistantEnabled()) return jsonError(404, "Not found");
  const userId = await requireUserId();
  enforceLimit("assistant", userId);
  const { message, sessionId } = bodySchema.parse(await readJson(req));

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: AssistantEvent) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          /* client went away */
        }
      };
      try {
        await runAssistant({ message, sessionId, signal: req.signal, emit });
      } catch (err) {
        if (!req.signal.aborted) {
          const text = err instanceof Error ? err.message : String(err);
          console.error("[assistant] failed:", text);
          emit({
            type: "error",
            message: /auth|login|credential|401/i.test(text)
              ? "Claude Code isn't signed in on this computer. Run `claude` in a terminal and log in, then try again."
              : "Ask CarSwipe couldn't reach Claude. Check that Claude Code is installed and signed in.",
          });
          emit({ type: "done", sessionId: sessionId ?? null });
        }
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
});
