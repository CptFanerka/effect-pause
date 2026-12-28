# Effect Pause

A small Foundry VTT module that truly pauses timed Active Effects instead of merely disabling them. It adds a **Pause / Resume** control directly to the Effects list in the default D&D5e and Tidy 5e actor sheets.

## Features

- **Pause** an effect with a remaining world-time duration; **Resume** from the exact saved balance.
- **Pause all / Resume all** for the whole actor from the effect section headers.
- See how much time a paused effect has left.
- Keep the controls aligned in every effect row, even when an effect cannot be paused.
- Support Foundry VTT **v13 and v14**, including v14 timed effects that also have an **expiration event** (`duration.expiry`, e.g. `turnStart`). The original event is restored on resume.
- Keep Foundry's normal **Disabled** toggle separate from true timer pause.
- English and Russian translations. No macro required.

## Compatibility

- Foundry VTT: **13–14**.
- D&D5e: **5.2.5–5.3.3**; 5.2.x is a Foundry 13 target. D&D5e 6.x is not covered by this release.
- Default D&D5e character/NPC sheets and Tidy 5e Sheets.
- World-time effects embedded on an Actor; only elapsed world-time durations can be paused. Effects measured purely by combat rounds/turns, indefinite effects without a timed duration, and item-owned/transferred effects are excluded.

## Installation

Install through Foundry's **Add-on Modules → Install Module → Manifest URL**:

`https://github.com/trpg-archive/effect-pause/releases/latest/download/module.json`

Or extract the release archive so that `Data/modules/effect-pause/module.json` exists, then enable **Effect Pause** in your world.

## Usage

In an Actor's **Effects** tab, click **⏸** beside a timed effect to freeze its remaining duration; click **▶** to resume it. The button is available for timed v14 effects with an expiration event such as Start of Turn as well. Rows with no supported duration still reserve space for the control to prevent misalignment.

An effect turned off with the ordinary Disabled control is **not** automatically paused: use the module's pause button to stop its timer.

When an actor has two or more running or paused timed effects, the matching section header shows a button that pauses or resumes all of them at once. Effects that were already disabled are not included in **Pause all**.

Enabling a paused effect with the ordinary control resumes its timer. If the effect was already disabled when you paused it, **▶** continues the timer but leaves the effect disabled.

Before disabling or uninstalling the module, resume all paused effects: their remaining time is stored by the module.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE) © 2026 SnowKorshun, Nerka
