# Changelog

## 0.4.0 — 2026-12-23

- Added **Pause all** and **Resume all** buttons to the effect section headers. Each click is a single request, however many effects there are.
- Paused effects now show their remaining time on Foundry 14, where the sheet itself has no duration to display.
- Realigned the pause button: it now uses the native control style of each sheet, has its own space in the controls column, and stays in one line across all rows and headers.
- Fixed the button being placed outside the controls column on Tidy 5e sheets, both current and classic.

## 0.2.3 — 2026-12-21

- Fixed paused effects losing their timer when enabled with the ordinary Disabled toggle or by another module: the timer now resumes automatically.
- Resuming an effect that was disabled before the pause keeps it disabled; only its timer continues.
- Resuming now takes a single document update instead of two.
- Fixed a stylesheet error that applied the fallback-row margin to every pause button.
- An unexpected effect row no longer interrupts adding controls to the remaining rows.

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
