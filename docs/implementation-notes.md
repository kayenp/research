# Implementation notes: prompt composer

This file records the progress of the build of decision 0001 (`docs/decisions/0001-prompt-composer.md`). The plan
is `~/claude-proposals/scratchpad/plan-prompt-composer.md`.

## Rule for deviations
If an edge case makes the build leave the plan, the session selects the conservative option. The session writes the
deviation below, and then continues.

## Progress
Branch: `feat/prompt-composer`, made from `a19e1af`.

| Commit of the plan | State |
|---|---|
| 1. `docs(guide): put each template sentence on its own line` | done |
| 2. `feat(guide): reorder template lines and reset the whole guide` | done |
| 3. `feat(guide): add the prompt composer` | done |
| 4. `feat(guide): save, load and export composer presets` | done |

## Deviations
- **2026-12-02, records before the build.** The plan put the decision record and this file into commit 2. The
  session context became too large before the build started. Thus the records come first, in their own commit, so
  that a new session can start from them. The content of the plan did not change.
- **2026-12-02, commit 1, a seventh block.** The plan named six blocks for the re-flow. The block of Step 3
  (`context`) also had two sentences on one line: "Act as a thought partner. If my plan looks wrong once you see the
  code, tell me." Choice 9 of decision 0001 requires one sentence on each line. Thus the session split this block
  too.
- **2026-12-02, commit 1, a stricter check.** The plan said that `tools/check` checks that each template line ends
  with `.`, `?` or `!`. That check accepts a line with two sentences. Thus `tools/check` also fails a line that has
  `.`, `?` or `!`, then a space, then a capital letter. A sentence with an abbreviation such as "e.g. Foo" will
  also fail. No template has such a sentence now.
- **2026-12-02, commit 2, one more state function.** The plan did not name `guideLines`. This function gives the
  lines of one block in the current order, with the values in the fields. The Copy button and the render code use
  it. Commit 3 will use it to copy a line into the composer.
- **2026-12-02, commit 2, the blank count.** `promptText` gives the text and the number of blank fields. Before
  this change, the Copy label counted the different hints that stayed blank. Now two blank fields with the same
  hint count as two blanks.
- **2026-12-02, commit 2, the template check.** The new script has comments that contain the text `<pre>`. Thus
  `tools/check` now reads only a `<pre>` that opens in a `class="tpl"` block.
- **2026-12-02, commit 3, one more state function.** The plan did not name `setComposerValue`. The composer lines
  keep their fields, and this function sets the value of one field of one composer line. It does not change the
  guide.
- **2026-12-02, commit 3, limits on the composer.** The plan gave limits only for import: 200 lines and 10,000
  characters in each piece. The composer now uses the same limits, so that a preset can always go through import.
  `copyToComposer` refuses a line when the composer has 200 lines. `editComposerLine` refuses text of more than
  10,000 characters. `migrate` skips each malformed saved composer line, and keeps a maximum of 200 lines.
- **2026-12-02, commit 3, Undo for remove and edit.** Choice 6 names Reset all, Clear and Delete. The plan gives
  Undo to the edit of a composer line. The remove button of a composer line also gets an Undo, because a remove
  cannot be reversed without it.
- **2026-12-02, commit 3, Undo and later changes.** An Undo puts back only its own part: the guide or the composer.
  If the owner changes that part after the action, the Undo button goes away. Thus an Undo never removes later
  work. Before this change, the Undo of Reset all put back the full state, with the composer.
- **2026-12-02, commit 3, the edit of a line.** Enter or a click outside the text box saves the edit. Escape
  cancels it. If the text did not change, the line keeps its fields. Empty text does not change the line, because
  the remove button does that work, with an Undo.
- **2026-12-02, commit 3, the drawer.** On a narrow screen, the drawer opens when a drag starts, and it stays open
  after the drop. The + button does not open the drawer. The bar shows the new line count.
- **2026-12-02, before commit 4, the size line.** Decision 0001 says to revisit the design if the page becomes
  larger than 60 KB. After commit 3, the page is 51.3 KB. The owner chose this rule for commit 4: if the page
  becomes larger than 60 KB, the commit message gives the size, and the build continues. The revisit line of
  decision 0001 does not change for work after this build. After the build, the owner did the revisit. Decision
  0001, section "Revisit of 2026-12-02", gives the result and the new line.
- **2026-12-02, commit 4, two more state functions.** The plan did not name `migratePresets` and `findPreset`.
  `migratePresets` reads the stored presets as untrusted data, as `migrate` does for the working state.
  `findPreset` finds a name with no difference between upper and lower case. The page uses it to tell why a save
  failed.
- **2026-12-02, commit 4, a save with a name that exists.** The plan says that names are unique. It does not say
  what Save does if the name exists. The page refuses the save and tells the owner. It does not replace the old
  preset. The owner confirmed this choice on 2026-12-02. To update a preset, the owner deletes or renames the old
  preset, and then saves the new preset with the name.
- **2026-12-02, commit 4, the length of a name.** The plan gave no limit. A name has a maximum of 100 characters
  after the trim. On import, the page cuts the base name, so that " (imported)" fits in the limit.
- **2026-12-02, commit 4, a repeated imported name.** The plan gives "Name (imported)". If that name also exists,
  the page uses "Name (imported 2)", then "Name (imported 3)", and so on. Thus a second import of one file adds a
  second copy of each preset, and replaces nothing.
- **2026-12-02, commit 4, a preset with a bad line.** The plan says that import skips each malformed preset. If
  one line of a preset is malformed, the page skips the full preset and counts it. A preset with more than 200
  lines is also skipped. The page does not import a part of a preset, because the owner cannot see that a part
  is missing.
- **2026-12-02, commit 4, the limit of 200 presets.** The limit applies to all presets in the browser, not to each
  file. Import counts each preset after the limit as skipped.
- **2026-12-02, commit 4, Rename.** The plan did not say how Rename works. The name changes to a text box in the
  list, as the edit of a composer line does. Enter or a click outside saves the name. Escape cancels it. The page
  uses no browser dialog, because a dialog blocks the page.
- **2026-12-02, after commit 4, a limit on field values.** The review found that a field took text of any
  length. But `cleanLine` refuses a field when its hint and its value have more than 10,000 characters together.
  Thus a preset with a longer value saved, and then went away at the next load, with no message. An import of the
  export of the page also skipped it. Now `setValue` and `setComposerValue` refuse a value of more than
  `MAX_VALUE` (9,800) characters. A hint has a maximum of `MAX_HINT` (200) characters, and a test checks each hint
  of the page. The proposal gave a limit for each hint, `fieldMax(hint)`. But `setValue` does not get the
  templates, so it cannot find the hint. One fixed limit needs no change to the saved data or to the function
  arguments. The field cuts longer text, puts the caret at the end, and shows a notice. Each guide block now has a
  notice next to its Copy button for this message. `migrate` cuts a stored guide value that is too long, and
  keeps the other values of the block.
- **2026-12-02, after commit 4, two tabs.** The plan did not say what occurs with two tabs of the page. Each tab
  read `localStorage` one time, at load. Each save then wrote the full value that the tab kept in memory. Thus a
  save in an older tab removed the presets that a newer tab saved. Headless Chrome showed this: after tab B saved,
  a new tab showed only the preset of tab B. Now each tab listens for the `storage` event. When another tab
  changes the presets or the working state, the tab reads the new value and draws the page again. It does not
  write back. Each Undo of the changed key goes away, because the Undo would put back the old value over the
  change. The working state is one key, so a change to it removes the Undo of the guide and the Undo of the
  composer, also when only one part changed. An open Rename is cancelled, with the notice "Presets changed in
  another tab." A drag or a keyboard pick-up stops. Headless Chrome showed that the `storage` event reaches a page
  that has a `file://` address. Firefox and Safari are not verified. Two saves in the same moment, in two tabs, can
  still lose one save. A person cannot do two saves so fast.
- **2026-12-02, after the build, an open line edit and two tabs.** A check in headless Chrome showed a gap. If
  another tab changes the working state while the owner edits a composer line, the edit goes away. Before this
  fix, the text was lost with no notice, and the focus went to the page body. Now the composer shows the notice
  "The composer changed in another tab." The edit still goes away, because a merge of the two states needs much
  more code for a rare case. In this case, the typed text does not go into the storage, so the change of the other
  tab stays.
- **2026-12-02, after the build, the real path of an open edit and two tabs.** The hand check in real Chrome showed
  no notice. A person must click or type in tab B to change the state. Thus tab A loses the focus first, and the
  `blur` of the edit box saves the edit. Tab B then gets the text through the `storage` event, and nothing is lost.
  Rename works in the same way. The check of the entry above never moves the focus, so it reaches a path that a
  person does not reach by hand. The notice stays, because a write while tab A keeps the focus is possible, for
  example by a script. `tabs.mjs` now also checks the real path with `Page.bringToFront`, for a line edit and for a
  Rename. In headless Chrome, `Page.bringToFront` on tab B fires `blur` on the edit box of tab A. Firefox and Safari
  are not verified.
- **2026-12-02, Export and the theme in the claude.ai artifact.** The viewer does not let a page download a file,
  and it sets `data-theme` on the root element. `docs/integrations/claude-artifacts.md` gives the facts. The owner
  chose the `downloads` capability. The other options were a copy of the JSON to the clipboard, and no Export in
  the viewer. The page uses the capability only when `window.claude` has `use`. Thus the page on a disk or on a
  site keeps the `blob:` link. If the viewer gives no namespace, or a save rejects with a code that a retry does
  not fix, the page hides Export. Import stays. The theme rules follow `data-theme` when it is set, and the system
  setting when it is not set. The CSS holds the dark colors two times, one time for each case. A change to one
  list must also change the other list. `drive.mjs` checks the two cases with a fake `window.claude`. The fake
  shows only the reading of the contract. Nobody tried the real viewer.
- **2026-12-02, the artifact is public.** The plan said to republish the private artifact `9da1698a-…`.
  `get_artifact` gave `"read": "public"` for it. `docs/integrations/claude-artifacts.md` recorded it as private. A
  publish to a public artifact sends the page to each person who has the link. Thus the session did not declare
  the capability and did not publish. The owner then told the session to publish to the public artifact. The
  owner made the artifact public.

## Checks
- `node --test tests/state.test.mjs` tests the state functions. `tools/check` runs these tests and checks the
  pages.
- `tests/browser/drive.mjs` and `tests/browser/tabs.mjs` drive headless Chrome with real input events. They need
  `google-chrome` on the `PATH` and Node 22 or newer. `tools/check` does not run them, because they need Chrome.
- `node tests/browser/drive.mjs` runs the checks at 1280 px, with the theme and fake-viewer checks at the end.
  `node tests/browser/drive.mjs 390` runs the checks of a narrow width. `node tests/browser/tabs.mjs` runs the
  checks with two tabs of the page.
- These checks do not replace the hand check of decision 0001, choice 10. A person still checks the drag in a real
  browser.
- **Hand checks of 2026-12-02 (the owner):** the drawer slides up on a real phone. In real Chrome, an edited
  composer line shows in both tabs after a tab switch.
