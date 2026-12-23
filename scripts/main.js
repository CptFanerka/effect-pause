import { MODULE_ID, resumeOnExternalEnable } from "./pause.js";
import { registerSheetHooks } from "./sheets.js";

Hooks.once("init", () => {
  console.log(`Effect Pause | Initializing v${game.modules.get(MODULE_ID)?.version}`);

  if (game.system.id !== "dnd5e") {
    console.warn("Effect Pause | This module is intended for the dnd5e system.");
  }

  registerSheetHooks();
  Hooks.on("preUpdateActiveEffect", resumeOnExternalEnable);
});
