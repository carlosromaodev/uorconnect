import { createHmac } from "node:crypto";

type WindowEntry = { count: number; until: number };

const retry = (until: number, now: number) => Math.max(1, Math.ceil((until - now) / 1000));

export function privateAbuseKey(secret: string, scope: string, identifier: string) {
  return createHmac("sha256", secret).update(scope + "\0" + identifier).digest("hex");
}

export function createAttemptWindow(max: number, windowMs: number, capacity = 20_000, clock = Date.now) {
  const entries = new Map<string, WindowEntry>();
  let sweepAt = 0;
  return (key: string): number => {
    const now = clock();
    if (now >= sweepAt) {
      for (const [item, value] of entries) {
        if (value.until <= now) entries.delete(item);
      }
      sweepAt = now + Math.min(windowMs, 30_000);
    }

    let entry = entries.get(key);
    if (!entry || entry.until <= now) {
      if (!entry && entries.size >= capacity) return retry(sweepAt, now);
      entry = { count: 0, until: now + windowMs };
      entries.set(key, entry);
    }
    if (entry.count >= max) return retry(entry.until, now);
    entry.count++;
    return 0;
  };
}

type LoginOutcome = "invalid" | "success" | "unavailable";
type LoginStart = { allowed: false; retryAfter: number } | { allowed: true; finish: (outcome: LoginOutcome) => void };

export function createLoginAbuseGuard(clock = Date.now) {
  const takeAttempt = createAttemptWindow(8, 120_000, 20_000, clock);
  const failures = new Map<string, WindowEntry>();
  const inFlight = new Set<string>();
  let sweepAt = 0;

  return {
    start(key: string): LoginStart {
      const now = clock();
      if (now >= sweepAt) {
        for (const [item, value] of failures) {
          if (value.until <= now) failures.delete(item);
        }
        sweepAt = now + 30_000;
      }
      const failed = failures.get(key);
      if (failed && failed.until > now && failed.count >= 5) {
        return { allowed: false, retryAfter: retry(failed.until, now) };
      }
      if (inFlight.has(key)) return { allowed: false, retryAfter: 4 };
      const retryAfter = takeAttempt(key);
      if (retryAfter) return { allowed: false, retryAfter };

      inFlight.add(key);
      let settled = false;
      return {
        allowed: true,
        finish(outcome) {
          if (settled) return;
          settled = true;
          inFlight.delete(key);
          if (outcome === "success") {
            failures.delete(key);
            return;
          }
          if (outcome !== "invalid") return;
          const finished = clock();
          const old = failures.get(key);
          if (old && old.until > finished) {
            old.count++;
          } else if (old || failures.size < 20_000) {
            failures.set(key, { count: 1, until: finished + 10 * 60_000 });
          }
        },
      };
    },
  };
}

