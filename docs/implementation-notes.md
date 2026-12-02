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
| 1. `docs(guide): put each template sentence on its own line` | not started |
| 2. `feat(guide): reorder template lines and reset the whole guide` | not started |
| 3. `feat(guide): add the prompt composer` | not started |
| 4. `feat(guide): save, load and export composer presets` | not started |

## Deviations
- **2026-12-02, records before the build.** The plan put the decision record and this file into commit 2. The
  session context became too large before the build started. Thus the records come first, in their own commit, so
  that a new session can start from them. The content of the plan did not change.
