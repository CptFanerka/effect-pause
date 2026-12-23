import {
  canManageEffect,
  getPausableEffects,
  getPauseData,
  getPausedEffects,
  isPaused,
  pauseAllEffects,
  resumeAllEffects,
  toggleEffectPause
} from "./pause.js";

const SLOT_CLASS = "effect-pause-slot";
const BUTTON_CLASS = "effect-pause-button";
const REMAINING_CLASS = "effect-pause-remaining";
const HEADER_BUTTON_CLASS = "effect-pause-all";

/**
 * Where each supported sheet keeps its effect row controls, the matching
 * header cell and the effect name. "button" is the markup of the sheet's own
 * controls: using it gives our button the native size, color and hover.
 */
const LAYOUTS = [
  {
    // Default D&D5e sheet
    controls: ".effect-controls",
    section: ".items-section",
    headerControls: ".items-header .effect-controls",
    name: ".effect-name",
    button: { tag: "a", classes: ["effect-control", "item-control", "always-interactive"] },
    remainingClasses: ["duration"]
  },
  {
    // Tidy 5e, current sheets
    controls: ".tidy-table-actions",
    section: ".tidy-table",
    headerControls: ".tidy-table-header-row .header-cell-actions",
    name: ".tidy-table-cell.primary",
    button: { tag: "a", classes: ["tidy-table-button"] },
    remainingClasses: []
  },
  {
    // Tidy 5e, classic sheets
    controls: ".tidy5e-classic-controls",
    section: ".item-table",
    headerControls: ".item-table-header-row .item-table-column:last-child",
    name: "[data-tidy-effect-name-container]",
    button: { tag: "button", classes: ["item-list-button"] },
    remainingClasses: []
  }
];

/** Used when a sheet shows an effect row without any known controls. */
const FALLBACK_LAYOUT = {
  button: { tag: "button", classes: ["effect-pause-fallback"] }
};

const DURATION_UNITS = [
  { unit: "day", seconds: 86400 },
  { unit: "hour", seconds: 3600 },
  { unit: "minute", seconds: 60 },
  { unit: "second", seconds: 1 }
];

function normalizeRoot(element) {
  if (!element) return null;
  if (element instanceof HTMLElement) return element;
  if (element?.[0] instanceof HTMLElement) return element[0];
  return null;
}

function resolveActor(app) {
  return app?.actor ?? app?.document ?? app?.object ?? null;
}

function resolveEffect(actor, row) {
  const effectId = row.dataset.effectId
    ?? row.querySelector("[data-effect-id]")?.dataset.effectId;

  // Only effects embedded directly on the Actor are supported. Sheets can also
  // render effects transferred from items; those are skipped.
  return effectId ? actor.effects.get(effectId) ?? null : null;
}

function findEffectRows(root) {
  return root.querySelectorAll(
    '.effects-list li[data-effect-id], [data-tidy-sheet-part="effect-table-row"]'
  );
}

/** Format seconds as the two largest units, e.g. "5 hr 12 min". */
function formatRemaining(totalSeconds) {
  let rest = Math.floor(totalSeconds);
  const parts = [];

  for (const { unit, seconds } of DURATION_UNITS) {
    const value = Math.floor(rest / seconds);
    rest %= seconds;
    if (value > 0) {
      parts.push(new Intl.NumberFormat(game.i18n.lang, {
        style: "unit",
        unit,
        unitDisplay: "short"
      }).format(value));
    }
  }

  return parts.slice(0, 2).join(" ");
}

function makeButton(layout, { icon, title, onClick }) {
  const { tag, classes } = layout.button;
  const button = document.createElement(tag);
  button.classList.add(...classes, SLOT_CLASS, BUTTON_CLASS);

  if (tag === "a") {
    // No href, like the native controls: sheets color a[href] as text links.
    button.setAttribute("role", "button");
    button.tabIndex = 0;
    button.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      button.click();
    });
  } else {
    button.type = "button";
  }

  button.title = title;
  button.setAttribute("aria-label", title);

  const iconElement = document.createElement("i");
  iconElement.classList.add("fa-solid", icon);
  iconElement.setAttribute("aria-hidden", "true");
  button.append(iconElement);

  button.addEventListener("click", async event => {
    event.preventDefault();
    event.stopPropagation();

    if (button.classList.contains("is-busy")) return;
    button.classList.add("is-busy");
    button.setAttribute("aria-disabled", "true");

    try {
      await onClick();
    } finally {
      button.classList.remove("is-busy");
      button.removeAttribute("aria-disabled");
    }
  });

  return button;
}

/** Invisible slot that keeps controls aligned in rows that cannot be paused. */
function makePlaceholder(layout) {
  const placeholder = document.createElement("span");
  placeholder.classList.add(...layout.button.classes, SLOT_CLASS, "effect-pause-placeholder");
  placeholder.setAttribute("aria-hidden", "true");
  return placeholder;
}

/** Put a slot first in its container, replacing the one from an earlier render. */
function placeSlot(container, slot) {
  container.querySelector(`:scope > .${SLOT_CLASS}`)?.remove();
  container.prepend(slot);
}

/** Refresh in case the sheet did not re-render its rows after the update. */
function refreshSheet(app, row) {
  setTimeout(() => {
    const root = normalizeRoot(app?.element) ?? row.closest(".window-content");
    if (root) decorateActorSheet(app, root);
  }, 50);
}

function makeRowButton(app, row, layout, effect) {
  const paused = isPaused(effect);

  let titleKey = effect.disabled ? "EFFECTPAUSE.FreezeDisabled" : "EFFECTPAUSE.Pause";
  if (paused) {
    titleKey = getPauseData(effect).wasDisabled
      ? "EFFECTPAUSE.ResumeDisabled"
      : "EFFECTPAUSE.Resume";
  }

  return makeButton(layout, {
    icon: paused ? "fa-play" : "fa-pause",
    title: game.i18n.localize(titleKey),
    onClick: async () => {
      try {
        await toggleEffectPause(effect);
        const notice = game.i18n.localize(
          paused ? "EFFECTPAUSE.ResumedNotice" : "EFFECTPAUSE.PausedNotice"
        );
        ui.notifications.info(`${notice}: ${effect.name}`);
        refreshSheet(app, row);
      } catch (error) {
        console.error("Effect Pause | Failed to toggle effect", effect, error);
        ui.notifications.error(`${game.i18n.localize("EFFECTPAUSE.Error")}: ${effect.name}`);
      }
    }
  });
}

/** Header button: resume all in sections with paused effects, else pause all. */
function makeHeaderButton(app, header, layout, actor, { resume, count }) {
  return makeButton(layout, {
    icon: resume ? "fa-play" : "fa-pause",
    title: game.i18n.format(
      resume ? "EFFECTPAUSE.ResumeAll" : "EFFECTPAUSE.PauseAll",
      { count }
    ),
    onClick: async () => {
      try {
        const changed = resume
          ? await resumeAllEffects(actor)
          : await pauseAllEffects(actor);
        ui.notifications.info(game.i18n.format(
          resume ? "EFFECTPAUSE.ResumedAllNotice" : "EFFECTPAUSE.PausedAllNotice",
          { count: changed }
        ));
        refreshSheet(app, header);
      } catch (error) {
        console.error("Effect Pause | Failed to change effects", actor, error);
        ui.notifications.error(game.i18n.localize("EFFECTPAUSE.ErrorAll"));
      }
    }
  });
}

function updateRemainingLabel(row, layout, effect) {
  const nameCell = layout.name ? row.querySelector(layout.name) : null;
  if (!nameCell) return;

  nameCell.querySelector(`:scope > .${REMAINING_CLASS}`)?.remove();

  // A paused v13 effect keeps its duration, so the sheet already shows it.
  if (!effect || !isPaused(effect) || Number.isFinite(effect.duration?.remaining)) return;

  const label = document.createElement("span");
  label.classList.add(REMAINING_CLASS, ...layout.remainingClasses);
  label.textContent = formatRemaining(getPauseData(effect).remaining);
  label.title = game.i18n.localize("EFFECTPAUSE.Remaining");
  nameCell.append(label);
}

function decorateRow(app, actor, row) {
  const effect = resolveEffect(actor, row);
  const layout = LAYOUTS.find(({ controls }) => row.querySelector(controls)) ?? FALLBACK_LAYOUT;

  const container = layout.controls
    ? row.querySelector(layout.controls)
    : row.querySelector(".effect-table-row") ?? row;

  const slot = canManageEffect(effect, actor)
    ? makeRowButton(app, row, layout, effect)
    : makePlaceholder(layout);

  placeSlot(container, slot);
  if (layout === FALLBACK_LAYOUT) container.append(slot);

  updateRemainingLabel(row, layout, effect);

  return { layout, effect };
}

function decorateHeader(app, actor, section, { layout, effects }) {
  const header = section.querySelector(layout.headerControls);
  if (!header) return;

  const pausable = getPausableEffects(actor);
  const paused = getPausedEffects(actor);
  const resume = effects.some(effect => paused.includes(effect));
  const targets = resume ? paused : pausable;

  // A single effect is handled by its own row button.
  const needed = targets.length > 1 && effects.some(effect => targets.includes(effect));

  if (!needed) return;

  const button = makeHeaderButton(app, header, layout, actor, { resume, count: targets.length });
  button.classList.add(HEADER_BUTTON_CLASS);
  header.prepend(button);
}

export function decorateActorSheet(app, element) {
  const root = normalizeRoot(element);
  const actor = resolveActor(app);

  if (!root || actor?.documentName !== "Actor") return;

  // Tidy keeps header elements between renders. Clear all of them first, as a
  // section that has just lost its last effect is not visited below.
  root.querySelectorAll(`.${HEADER_BUTTON_CLASS}`).forEach(button => button.remove());

  const sections = new Map();

  // Anything we cannot decorate is left as is and must not break the sheet.
  for (const row of findEffectRows(root)) {
    try {
      const { layout, effect } = decorateRow(app, actor, row);
      const section = layout.section ? row.closest(layout.section) : null;
      if (!section) continue;

      if (!sections.has(section)) sections.set(section, { layout, effects: [] });
      if (effect) sections.get(section).effects.push(effect);
    } catch (error) {
      console.warn("Effect Pause | Could not add the control to an effect row", row, error);
    }
  }

  for (const [section, contents] of sections) {
    try {
      decorateHeader(app, actor, section, contents);
    } catch (error) {
      console.warn("Effect Pause | Could not add the control to a section header", section, error);
    }
  }
}

export function registerSheetHooks() {
  // D&D5e 5.2/5.3 modern actor sheets, and Tidy modern sheets.
  Hooks.on("renderActorSheetV2", (app, element) => decorateActorSheet(app, element));

  // Legacy/default compatibility where a v1 ActorSheet render hook is still emitted.
  Hooks.on("renderActorSheet", (app, html) => decorateActorSheet(app, html));

  // Tidy 5e Classic sheets. Tidy documents this hook for every full/partial render.
  Hooks.on("tidy5e-sheet.renderActorSheet", (app, element) => decorateActorSheet(app, element));
}
