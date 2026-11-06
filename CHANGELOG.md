# Changelog

## 0.2.2 — 2026-11-06

- Restored the exact v0.2.1 implementation verified locally in Foundry 13 and 14; the prior GitHub release inadvertently contained an alternate build.
- Retained the pause slot alignment fix and support for v14 effects with expiration events.
- No changes to the tested pause/resume behavior.

## 0.2.1 — 2026-11-06

- Fixed missing pause/play controls for Foundry 14 timed effects with an expiration event (`duration.expiry`).
- Saved and restored the original expiration event when pausing and resuming.
- Reserved a control slot on every row to align the default D&D5e and Tidy 5e sheet actions.
- Increased click-target spacing to avoid accidental activation of adjacent controls.
- Kept Foundry 13 duration handling compatible with MidiActiveEffect.

## 0.2.0 — 2026-09-14

- Added Foundry VTT v14 support with version-specific Active Effect duration handling.
- Kept support for Foundry v13 and D&D5e 5.2.5–5.3.3.
- Removed legacy macro compatibility; module operates independently.

## 0.1.2

- Increased pause button spacing and click area on the default D&D5e sheet.

## 0.1.1

- Improved default D&D5e sheet control alignment.

## 0.1.0

- Initial release of Effect Pause.
