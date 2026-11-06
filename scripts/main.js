import { registerSheetHooks } from "./sheets.js";

Hooks.once("init", () => {
  console.log("Effect Pause | Initializing v0.2.1");

  if (game.system.id !== "dnd5e") {
    console.warn("Effect Pause | This module is intended for the dnd5e system.");
  }

  registerSheetHooks();
});
