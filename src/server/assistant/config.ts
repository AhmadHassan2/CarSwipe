import "server-only";

/**
 * Ask CarSwipe runs on the developer's own Claude Code login, which must not
 * be offered to other people, so it is off unless explicitly enabled locally.
 */
export function assistantEnabled() {
  return process.env.ASK_CARSWIPE_ENABLED === "true";
}
