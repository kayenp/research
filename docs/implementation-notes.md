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
| 2. `feat(guide): reorder template lines and reset the whole guide` | not started |
| 3. `feat(guide): add the prompt composer` | not started |
| 4. `feat(guide): save, load and export composer presets` | not started |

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
