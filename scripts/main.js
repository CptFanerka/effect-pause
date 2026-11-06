import { injectEffectButtons } from './sheets.js';

function getActor(app) {
  for (const candidate of [app?.actor, app?.document, app?.object]) {
    if (candidate?.documentName === 'Actor') return candidate;
  }
  return null;
}

function onSheetRender(app, element) {
  const actor = getActor(app);
  if (!actor) return;
  try { injectEffectButtons(app, element, actor); }
  catch (error) { console.error('Effect Pause | Sheet integration:', error); }
}

Hooks.on('renderActorSheetV2', onSheetRender);
Hooks.on('renderApplicationV2', onSheetRender);
Hooks.on('renderActorSheet', onSheetRender);
Hooks.on('tidy5e-sheet.renderActorSheet', onSheetRender);
Hooks.once('ready', () => {
  const version = game.modules.get('effect-pause')?.version ?? '?';
  console.info(`Effect Pause | Ready (v${version}; Foundry ${game.version})`);
});
