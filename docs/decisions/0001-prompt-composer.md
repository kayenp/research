# 0001: Prompt composer for the Fable guide

**Status:** accepted (2026-12-02). The four build commits are done. `docs/implementation-notes.md` gives the
deviations from the plan.
**Page:** `fable-unknowns-prompt-guide.html`.
**Plan:** `~/claude-proposals/scratchpad/plan-prompt-composer.md` (source) and `.html` (page). The plan is not a record.
This file is the record.

This record holds one design with twelve related choices. The owner made each choice in one interview. One record
keeps the reasons together, because the choices depend on each other.

## Problem
The owner builds a session prompt from lines of many templates. Before this change, the owner copied each block and
joined the lines by hand. The owner wants to drag lines into a new block and save the result as a preset.

## Options considered
The session listed ten approaches, from cheap to large:
- ↑/↓ buttons and a paste box, with no drag.
- The browser drag of selected text into a text box.
- Line rows with native HTML5 drag.
- Line rows with a custom pointer-event drag, plus buttons and keyboard.
- One state model that draws the page, with the custom drag. This option was chosen.
- A vendored SortableJS library.
- A side panel with a preset list and JSON export. This option was partly chosen.
- Presets as cards with share links.
- Full undo history and line search.
- Presets on a server.

The owner accepted the state model with the custom drag, and the JSON export of presets.

## Choices
1. **Field values.** A line that the owner drags into the composer is a copy. The copy keeps the field values of
   that time. A preset saves the values. The owner first chose a live link, then changed to a copy.
2. **Copy or move.** A drop from a guide block into the composer copies the line. A drop inside one block, or inside
   the composer, moves the line. The page blocks a drop from the composer into a guide block. The pointer and a
   "Copy" or "Move" label show the result before the drop. The page has no Alt-key switch.
3. **Reorder scope.** The step cards stay in the order of the guide. A line moves only inside its own block.
4. **Edit text mode.** The guide blocks lose the Edit text button. Each composer line gets an edit button. The edit
   changes the line to plain text, with the values written in.
5. **Reset all.** One button resets the field values and the line order of all guide blocks. It does not change the
   composer or the presets. The composer has its own Clear button.
6. **Misclick guard.** Reset all, Clear and Delete act immediately. Then an Undo button shows for 10 seconds. The
   page uses no browser dialog, because a `confirm()` dialog blocks the page.
7. **Per-block Reset.** The page removes the Reset button of each block.
8. **Presets.** The page keeps presets in `localStorage`. Export writes all presets to one JSON file. Import reads
   such a file.
9. **Line splits.** Each template line holds one full sentence. The words do not change. Before this choice, some
   lines ended in the middle of a sentence.
10. **Tests.** `node --test` tests the state functions through the Node `vm` module. The project adds no dependency.
    A person checks the drag by hand in Chrome.
11. **Drag.** A custom drag on pointer events works for mouse, pen and touch. Buttons and keys do each drag action
    too, because WCAG 2.2 criterion 2.5.7 requires an alternative to drag.
12. **Composer place.** On screens of 1200 px and wider, the composer is a side panel that stays in view. On narrow
    screens, it is a drawer at the bottom of the screen.

## Data model and formats
The plan, section "Proposed changes", parts 1 and 2, gives the full shapes. The main points:
- The working state uses the key `fable-guide:state:v1`. The presets use the key `fable-guide:presets:v1`. A fault
  in Reset or Clear cannot change the presets, because they have a different key.
- The state keeps field values by the original position of the field in its block. Thus a reorder of lines does not
  move a value to a different field.
- The export file has `"format": "fable-guide-presets"` and `"version": 1`. Import treats the file as untrusted. It
  refuses a file of more than 1 MB, and it puts text into the page only as text.
- The page ignores the old keys `fable-guide:<id>-<n>`.
- Two tabs of the page stay in step through the `storage` event. A tab that gets a change from another tab
  reads the new value and does not write back. `docs/implementation-notes.md` gives the details.

## Choices that the owner can still change
- Load of a preset replaces the composer, with Undo. The alternative adds the lines at the end.
- An edit of a composer line removes its fields.
- Import gives a name that exists the new name "Name (imported)".

## Revisit if
- The page becomes larger than 60 KB.
- The touch drag fails on a real phone.
- The owner uses the composer less than one time each week.
