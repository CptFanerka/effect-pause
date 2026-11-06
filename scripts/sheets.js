/** Display integration for D&D5e native and Tidy 5e actor sheets. */
import {
  getEffectState, pauseEffect, resumeEffect, formatRemaining
} from "./pause.js";

const PART = '[data-tidy-sheet-part="effect-table-row"]';
const ROW_SELECTOR = [
  PART,
  'li.effect[data-effect-id]',
  'li.effect[data-id]',
  '.effect-row[data-effect-id]',
  '.effect-row[data-id]',
  '.effects-list [data-effect-id]',
  '.effects-list [data-id]',
  '[data-effect-id].item',
  '[data-effect-id].effect'
].join(", ");

const CONTROL_SELECTOR = [
  '.effect-controls',
  '.item-controls',
  '.effect-actions',
  '.row-actions',
  '.table-row-actions',
  '[data-tidy-sheet-part="effect-row-actions"]',
  '.controls'
].join(", ");

const observers = new WeakMap();

function effectIdFromRow(row, actor) {
  const ids = [
    row.dataset.effectId, row.dataset.id, row.dataset.documentId,
    row.querySelector('[data-effect-id]')?.dataset.effectId,
    row.querySelector('[data-id]')?.dataset.id
  ];
  return ids.find(id => id && actor.effects.get(id)) ?? null;
}

function findRowControls(row) {
  const known = row.querySelector(CONTROL_SELECTOR);
  if (known) return known;

  // Fallback for Tidy Svelte layouts where the action-bar class differs.
  const actions = [...row.querySelectorAll(
    'a[data-action], button[data-action], a[title], button[title], a[data-tooltip], button[data-tooltip], a[aria-label], button[aria-label]'
  )].filter(el => !el.closest('.effect-pause-slot'));
  for (let i = actions.length - 1; i >= 0; i--) {
    const parent = actions[i].parentElement;
    if (parent && parent !== row && parent.querySelectorAll('button, a').length >= 2) {
      return parent;
    }
  }
  return null;
}

function label(key, fallback) {
  const full = `EFFECT_PAUSE.${key}`;
  const text = game.i18n.localize(full);
  if (text !== full) return text;
  const isRu = game.i18n.lang?.toLowerCase().startsWith('ru');
  return ({Pause: isRu ? 'Пауза' : 'Pause',
           Resume: isRu ? 'Продолжить' : 'Resume',
           Error: isRu ? 'Не удалось изменить эффект' : 'Could not update effect'})[key] ?? fallback;
}

function createSlot(effect) {
  const slot = document.createElement('span');
  slot.className = 'effect-pause-slot';
  slot.dataset.effectPauseId = effect.id;
  slot.setAttribute('data-effect-pause', 'slot');
  return slot;
}

function refreshSlot(slot, effect, app) {
  const state = getEffectState(effect);
  slot.replaceChildren();
  slot.classList.toggle('effect-pause-is-paused', state.paused);

  // Reserve the same footprint for every row, including timeless effects.
  if (!state.eligible || (!effect.parent?.isOwner && !game.user.isGM)) {
    const blank = document.createElement('span');
    blank.className = 'effect-pause-placeholder';
    blank.setAttribute('aria-hidden', 'true');
    slot.append(blank);
    return;
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'effect-pause-button';
  const verb = state.paused ? label('Resume', 'Продолжить') : label('Pause', 'Пауза');
  const remain = formatRemaining(state.remaining);
  button.title = `${verb}: ${effect.name} (${remain})`;
  button.setAttribute('aria-label', button.title);
  button.innerHTML = state.paused
    ? '<i class="fas fa-play" aria-hidden="true"></i>'
    : '<i class="fas fa-pause" aria-hidden="true"></i>';

  button.addEventListener('click', async event => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    button.disabled = true;
    try {
      if (state.paused) await resumeEffect(effect);
      else await pauseEffect(effect);
      if (effect.parent?.effects?.get(effect.id)) refreshSlot(slot, effect, app);
      // The normal Actor update re-renders the sheet and moves the effect row
      // between active/inactive sections as needed.
    } catch (err) {
      console.error('Effect Pause | Failed to toggle effect:', effect, err);
      ui.notifications.error(`${label('Error', 'Ошибка изменения эффекта')}: ${err.message}`);
      button.disabled = false;
    }
  });
  slot.append(button);
}

function injectRows(app, root, actor) {
  const processed = new Set();
  for (const candidate of root.querySelectorAll(ROW_SELECTOR)) {
    const row = candidate.closest(PART) ?? candidate.closest('li.effect, .effect-row') ?? candidate;
    if (processed.has(row)) continue;
    processed.add(row);
    const id = effectIdFromRow(row, actor);
    if (!id) continue;
    const effect = actor.effects.get(id);
    const controls = findRowControls(row);
    if (!controls) continue; // never risk changing a sheet's column layout
    row.classList.add('effect-pause-row');
    controls.classList.add('effect-pause-controls');

    let slot = [...controls.children].find(el => el.classList?.contains('effect-pause-slot'));
    if (!slot) {
      slot = createSlot(effect);
      controls.insertBefore(slot, controls.firstElementChild);
    }
    // Recompute when the original sheet re-renders, including timed events.
    if (slot.dataset.effectPauseSignature !== `${effect.id}|${getEffectState(effect).paused}|${getEffectState(effect).eligible}`) {
      refreshSlot(slot, effect, app);
      const st = getEffectState(effect);
      slot.dataset.effectPauseSignature = `${effect.id}|${st.paused}|${st.eligible}`;
    }
  }
}

export function injectEffectButtons(app, element, actor) {
  const root = element?.jquery ? element[0] : (element?.[0] ?? element);
  if (!root?.querySelectorAll || !actor?.effects) return;
  injectRows(app, root, actor);

  // Tidy replaces portions of Svelte DOM without always emitting the same
  // Foundry sheet hook. Reinsert the buttons after these partial updates.
  if (typeof MutationObserver !== 'undefined' && !observers.has(root)) {
    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled || !root.isConnected) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        if (root.isConnected) injectRows(app, root, actor);
      });
    });
    observer.observe(root, { childList: true, subtree: true });
    observers.set(root, observer);
  }
}
