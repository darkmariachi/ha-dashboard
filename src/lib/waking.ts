import { useEffect, useSyncExternalStore } from "react";
import type { ComputerAction, CuratedComputer } from "../config/computers";
import { useHa } from "../ha/HaProvider";
import { useNow } from "./useNow";

/** Give up on a wake after this long; a cold boot takes about a minute. */
const TIMEOUT_MS = 2 * 60_000;
/** How long the "didn't wake" message stays up afterwards. */
const FAILED_MS = 5 * 60_000;
/** The wake_on_lan switch only pings its host every 30 s by itself. */
const PING_MS = 5_000;

/**
 * idle     nothing going on
 * waking   wake packet sent, no answer to pings yet
 * starting answers pings, but HASS.Agent isn't reporting yet
 * failed   not online within TIMEOUT_MS, or HA refused the command
 */
export type WakePhase = "idle" | "waking" | "starting" | "failed";

interface Attempt {
  startedAt: number;
  /** Home Assistant couldn't send the wake packet. */
  rejected?: boolean;
}

// Kept outside the components so it survives switching tabs, and so every
// card for the same computer agrees.
const attempts = new Map<string, Attempt>();
const listeners = new Set<() => void>();

function setAttempt(key: string, attempt: Attempt | undefined) {
  if (attempt) attempts.set(key, attempt);
  else attempts.delete(key);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Wakes a computer and follows it until it's really online. */
export function useWaking(computer: CuratedComputer, online: boolean) {
  const { entities, callService } = useHa();
  const { key, pingEntity } = computer;
  const attempt = useSyncExternalStore(subscribe, () => attempts.get(key));
  const now = useNow(attempt ? 1_000 : 60_000).getTime();
  const answering = !!pingEntity && entities[pingEntity]?.state === "on";

  // `now` can be a tick older than a wake that was only just sent.
  const elapsed = attempt ? Math.max(0, now - attempt.startedAt) : 0;
  let phase: WakePhase = "idle";
  if (attempt && !online && elapsed < TIMEOUT_MS + FAILED_MS) {
    if (attempt.rejected || elapsed >= TIMEOUT_MS) phase = "failed";
    else phase = answering ? "starting" : "waking";
  }

  const finished = !!attempt && phase === "idle";
  useEffect(() => {
    if (finished) setAttempt(key, undefined);
  }, [finished, key]);

  // Have HA ping more often while waiting, so the answer shows up promptly.
  const polling = phase === "waking" && !!pingEntity;
  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(() => {
      callService("homeassistant", "update_entity", { entity_id: pingEntity }).catch(() => {});
    }, PING_MS);
    return () => clearInterval(timer);
  }, [polling, pingEntity, callService]);

  function wake(action: ComputerAction) {
    const mine: Attempt = { startedAt: Date.now() };
    setAttempt(key, mine);
    callService(action.domain, action.service, {}, { entity_id: action.entityId }).catch(() => {
      if (attempts.get(key) === mine) setAttempt(key, { ...mine, rejected: true });
    });
  }

  const message =
    phase === "waking"
      ? "Wake signal sent, waiting for an answer"
      : phase === "starting"
        ? "It's on, waiting for it to finish starting up"
        : phase === "failed"
          ? attempt?.rejected
            ? "Home Assistant couldn't send the wake signal"
            : answering
              ? "It's on but not reporting yet. It may be at the sign-in screen"
              : "No answer after 2 minutes"
          : null;

  /** One or two words for a status pill. */
  const label =
    phase === "waking"
      ? "Waking"
      : phase === "starting"
        ? "Starting"
        : phase === "failed"
          ? attempt?.rejected
            ? "Wake failed"
            : answering
              ? "Not reporting"
              : "No response"
          : null;

  return { phase, label, busy: phase === "waking" || phase === "starting", seconds: Math.floor(elapsed / 1000), message, wake };
}
