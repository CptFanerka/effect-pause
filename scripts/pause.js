export const MODULE_ID = "effect-pause";
export const FLAG_KEY = "pauseData";

const TIME_UNITS_V14 = new Set([
  "years",
  "months",
  "days",
  "hours",
  "minutes",
  "seconds"
]);

function getCoreGeneration() {
  return Number(game.release?.generation ?? String(game.version).split(".")[0]);
}

/** Build the v13 duration structure accepted by core and MidiActiveEffect. */
function makeDurationV13(seconds, startTime = null) {
  return {
    seconds: Number(seconds),
    startTime,
    combat: null,
    rounds: null,
    turns: null,
    startRound: null,
    startTurn: null
  };
}

/** Build a fresh time-based start structure for Foundry v14. */
function makeStartV14(effect) {
  // Capture the current combat context as well as world time. In v14,
  // expiry events such as turnStart may use the combatant/start information.
  const generated = effect?.constructor?.getEffectStart?.();
  if (generated) {
    // Store plain ids: the result may be merged into an update in progress.
    return {
      ...generated,
      combat: generated.combat?.id ?? generated.combat ?? null,
      combatant: generated.combatant?.id ?? generated.combatant ?? null
    };
  }

  return {
    combat: null,
    combatant: null,
    initiative: null,
    round: null,
    time: game.time.worldTime,
    turn: null
  };
}

/** Build an indefinite duration used while a v14 effect is paused. */
function makePausedDurationV14() {
  return {
    value: null,
    units: "seconds",
    expiry: null,
    expired: false
  };
}

/** Build a resumed time-based duration for Foundry v14. */
function makeRunningDurationV14(seconds) {
  return {
    value: Number(seconds),
    units: "seconds",
    expiry: null,
    expired: false
  };
}

export function getPauseData(effect) {
  return effect?.getFlag(MODULE_ID, FLAG_KEY) ?? null;
}

export function isPaused(effect) {
  const data = getPauseData(effect);
  return data?.remaining != null;
}

/**
 * Return remaining seconds for an effect that can be paused by this module.
 * Returns null for combat-duration, permanent, expired, or unsupported
 * effects. An expiry event does not disqualify a finite time duration in v14.
 */
export function getRemainingSeconds(effect) {
  const pauseData = getPauseData(effect);
  if (pauseData?.remaining != null) {
    const remaining = Number(pauseData.remaining);
    return Number.isFinite(remaining) && remaining > 0 ? remaining : null;
  }

  const duration = effect?.updateDuration?.();
  if (!duration) return null;

  const generation = getCoreGeneration();

  if (generation >= 14) {
    // In v14 the effect expires only after BOTH the duration and its expiry
    // event are reached. A time duration is pausable even with expiry set.
    if (!TIME_UNITS_V14.has(duration.units)) return null;
    if (duration.expired) return null;

    const remaining = Number(duration.secondsRemaining);
    return Number.isFinite(remaining) && remaining > 0 ? remaining : null;
  }

  // Foundry v13 derives world-time durations as type === "seconds".
  if (duration.type !== "seconds") return null;

  const remaining = Number(duration.remaining);
  return Number.isFinite(remaining) && remaining > 0 ? remaining : null;
}

/** Only Actor-embedded effects are modified. */
export function canManageEffect(effect, actor) {
  if (!effect || !actor) return false;
  if (effect.parent !== actor) return false;
  if (!actor.isOwner && !game.user?.isGM) return false;
  return getRemainingSeconds(effect) != null;
}

/** Build the update that freezes an effect at the given remaining time. */
function makePauseChanges(effect, remaining) {
  const generation = getCoreGeneration();
  const pauseData = {
    remaining,
    pausedAt: game.time.worldTime,
    wasDisabled: effect.disabled,
    generation,
    version: 3
  };

  if (generation >= 14) {
    // Do not lose the original expiry event (e.g. turnStart) when we make
    // the paused effect indefinite. Prefer persisted source over derived data.
    pauseData.expiry = effect.toObject().duration?.expiry ?? effect.duration?.expiry ?? null;
  }

  return {
    disabled: true,
    // v14 no longer stores startTime inside duration, so the paused effect is
    // made indefinite and its remaining seconds live only in our flag.
    // v13 can freeze a timer by keeping the duration and clearing startTime.
    duration: generation >= 14
      ? makePausedDurationV14()
      : makeDurationV13(remaining, null),
    flags: { [MODULE_ID]: { [FLAG_KEY]: pauseData } }
  };
}

export async function pauseEffect(effect) {
  if (!effect) throw new Error("No ActiveEffect supplied.");

  if (isPaused(effect)) return getPauseData(effect);

  const remaining = getRemainingSeconds(effect);
  if (!Number.isFinite(remaining) || remaining <= 0) {
    throw new Error("Effect has no supported remaining world-time duration.");
  }

  await effect.update(makePauseChanges(effect, remaining));

  effect.updateDuration();
  return getPauseData(effect);
}

/**
 * Build the timer part of a resume update: restore the saved duration, start
 * it from now, and clear the pause flag. The flag is set to null instead of
 * being deleted because deletion syntax differs between v13 and v14.
 */
function makeResumeChanges(effect, pauseData) {
  const remaining = Number(pauseData.remaining);
  const flags = { [MODULE_ID]: { [FLAG_KEY]: null } };

  if (getCoreGeneration() >= 14) {
    return {
      duration: {
        ...makeRunningDurationV14(remaining),
        expiry: pauseData.expiry ?? null
      },
      start: makeStartV14(effect),
      flags
    };
  }

  return {
    duration: makeDurationV13(remaining, game.time.worldTime),
    flags
  };
}

/** Effects paused before v0.2.3 have no wasDisabled and resume as enabled. */
function getDisabledAfterResume(pauseData) {
  return pauseData.wasDisabled ?? false;
}

export async function resumeEffect(effect) {
  if (!effect) throw new Error("No ActiveEffect supplied.");

  const pauseData = getPauseData(effect);
  const remaining = Number(pauseData?.remaining);

  if (!Number.isFinite(remaining) || remaining <= 0) {
    throw new Error("Effect has no saved paused duration.");
  }

  // One update, so the timer and the pause flag can never get out of sync.
  await effect.update({
    disabled: getDisabledAfterResume(pauseData),
    ...makeResumeChanges(effect, pauseData)
  });

  effect.updateDuration();
  return remaining;
}

/**
 * preUpdateActiveEffect handler. When a paused effect is enabled by anything
 * other than this module (native toggle, another module, a macro), resume its
 * timer within the same update. Runs only for the user making the update.
 */
export function resumeOnExternalEnable(effect, changes) {
  if (changes.disabled !== false || !isPaused(effect)) return;

  // Our own resume already carries the cleared flag.
  if (foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.${FLAG_KEY}`)) return;

  const resumeChanges = makeResumeChanges(effect, getPauseData(effect));

  // Values already in the update win, e.g. a new duration entered by the user.
  foundry.utils.mergeObject(changes, resumeChanges, { overwrite: false });
}

export async function toggleEffectPause(effect) {
  return isPaused(effect) ? resumeEffect(effect) : pauseEffect(effect);
}

/** Enabled effects on the actor whose timer can be paused right now. */
export function getPausableEffects(actor) {
  return actor.effects.filter(effect =>
    !effect.disabled && !isPaused(effect) && canManageEffect(effect, actor)
  );
}

/** Effects on the actor that are paused and can be resumed. */
export function getPausedEffects(actor) {
  return actor.effects.filter(effect =>
    isPaused(effect) && canManageEffect(effect, actor)
  );
}

/** Pause every running timed effect in one request. Returns their number. */
export async function pauseAllEffects(actor) {
  const updates = getPausableEffects(actor).map(effect => ({
    _id: effect.id,
    ...makePauseChanges(effect, getRemainingSeconds(effect))
  }));

  if (updates.length) await actor.updateEmbeddedDocuments("ActiveEffect", updates);
  return updates.length;
}

/** Resume every paused effect in one request. Returns their number. */
export async function resumeAllEffects(actor) {
  const updates = getPausedEffects(actor).map(effect => {
    const pauseData = getPauseData(effect);
    return {
      _id: effect.id,
      disabled: getDisabledAfterResume(pauseData),
      ...makeResumeChanges(effect, pauseData)
    };
  });

  if (updates.length) await actor.updateEmbeddedDocuments("ActiveEffect", updates);
  return updates.length;
}
