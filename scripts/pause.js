/** Effect Pause — duration handling for Foundry VTT 13 and 14. */
export const MODULE_ID = "effect-pause";

const UNIT_SECONDS = Object.freeze({ seconds: 1, minutes: 60, hours: 3600, days: 86400 });
const busy = new Set();

export function isV14() {
  return Number(String(game.version).split(".")[0]) >= 14;
}

export function savedSeconds(effect) {
  const value = Number(effect.getFlag(MODULE_ID, "remaining"));
  // The flag is authoritative only if present. Number(null) === 0, so check first.
  if (effect.getFlag(MODULE_ID, "remaining") == null) return null;
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Returns a usable, exact seconds balance or null if duration isn't world-time based. */
export function remainingSeconds(effect) {
  const saved = savedSeconds(effect);
  if (saved !== null) return saved;

  if (isV14()) {
    const d = effect.duration;
    if (!d || d.expired || d.value == null || !(d.units in UNIT_SECONDS)) return null;
    // Crucially, duration.expiry is NOT checked. In v14 it is an additional
    // expiration condition; effects with expiry=turnStart are still timed.
    const seconds = Number.isFinite(d.secondsRemaining)
      ? d.secondsRemaining
      : Number(d.remaining) * UNIT_SECONDS[d.units];
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  }

  const d = effect.updateDuration();
  if (d?.type !== "seconds") return null;
  const seconds = Number(d.remaining);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function getEffectState(effect) {
  const remaining = remainingSeconds(effect);
  const paused = savedSeconds(effect) !== null;
  return { remaining, paused, eligible: paused || remaining !== null };
}

function v13Duration(seconds, startTime) {
  // MidiActiveEffect validates combat as present (null) rather than undefined.
  return {
    seconds, startTime, combat: null, rounds: null, turns: null,
    startRound: null, startTurn: null
  };
}

async function locked(effect, task) {
  if (busy.has(effect.uuid)) return false;
  busy.add(effect.uuid);
  try { await task(); return true; }
  finally { busy.delete(effect.uuid); }
}

export async function pauseEffect(effect) {
  if (!effect?.parent || (!effect.parent.isOwner && !game.user.isGM)) {
    throw new Error("You do not have permission to edit this effect.");
  }
  if (savedSeconds(effect) !== null) return false;
  const remaining = remainingSeconds(effect);
  if (remaining == null) throw new Error("Effect has no world-time duration to pause.");

  return locked(effect, async () => {
    const flags = {
      [`flags.${MODULE_ID}.remaining`]: remaining,
      [`flags.${MODULE_ID}.pausedAt`]: game.time.worldTime
    };
    if (isV14()) {
      // Preserve the event because v14 expiration requires BOTH the time
      // balance and event; a paused effect must have neither active.
      const source = effect.toObject();
      flags[`flags.${MODULE_ID}.originalExpiry`] = source.duration?.expiry ?? null;
      flags[`flags.${MODULE_ID}.originalUnits`] = source.duration?.units ?? "seconds";
      await effect.update({
        disabled: true,
        "duration.value": null,
        "duration.expiry": null,
        "duration.expired": false,
        ...flags
      });
    } else {
      await effect.update({ disabled: true, duration: v13Duration(remaining, null), ...flags });
    }
  });
}

export async function resumeEffect(effect) {
  if (!effect?.parent || (!effect.parent.isOwner && !game.user.isGM)) {
    throw new Error("You do not have permission to edit this effect.");
  }
  const remaining = savedSeconds(effect);
  if (remaining === null) throw new Error("Effect is not paused by Effect Pause.");

  return locked(effect, async () => {
    if (isV14()) {
      // Keep all start fields valid and reset only the world-time origin.
      // Restore expiry in the same document update, so there is no interim
      // window during which the expiration registry can see stale metadata.
      const start = effect.toObject().start ?? {};
      const expiry = effect.getFlag(MODULE_ID, "originalExpiry") ?? null;
      await effect.update({
        disabled: false,
        duration: { value: remaining, units: "seconds", expiry, expired: false },
        start: { ...start, time: game.time.worldTime }
      });
    } else {
      await effect.update({
        disabled: false,
        duration: v13Duration(remaining, game.time.worldTime)
      });
    }
    // Do not discard the saved balance until update succeeds.
    await effect.unsetFlag(MODULE_ID, "remaining");
    await effect.unsetFlag(MODULE_ID, "pausedAt");
    if (isV14()) {
      await effect.unsetFlag(MODULE_ID, "originalExpiry");
      await effect.unsetFlag(MODULE_ID, "originalUnits");
    }
  });
}

export function formatRemaining(seconds) {
  if (!Number.isFinite(seconds)) return "—";
  let value = Math.ceil(Math.max(0, seconds));
  const days = Math.floor(value / 86400); value %= 86400;
  const hours = Math.floor(value / 3600); value %= 3600;
  const minutes = Math.floor(value / 60); value %= 60;
  const parts = [];
  if (days) parts.push(`${days}д`);
  if (hours) parts.push(`${hours}ч`);
  if (minutes) parts.push(`${minutes}м`);
  if (value || !parts.length) parts.push(`${value}с`);
  return parts.join(" ");
}
