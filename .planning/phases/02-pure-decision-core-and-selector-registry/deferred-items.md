# Deferred Items — Phase 02

Out-of-scope discoveries logged during plan execution. Not fixed here per the
scope boundary rule (only auto-fix issues directly caused by the current
task's own changes).

## From Plan 02-02 execution

- **File:** `src/core/decide.ts` (owned by Plan 02-01, running in parallel in
  the same wave)
- **Issue:** `npx eslint src` reports one error in this file:
  `57:10  error  Unnecessary conditional, comparison is always true, since
  "ad-active" === "ad-active" is true  @typescript-eslint/no-unnecessary-condition`
- **Found during:** Task 1's post-probe `npx eslint src` run, proving the new
  selector-centralization boundary fires on a real violation.
- **Why deferred:** `src/core/decide.ts` is not in this plan's `files_modified`
  list; it belongs to the sibling plan 02-01, which committed it independently
  in this same parallel wave. Plan 02-02 did not introduce this error and does
  not own the file.
- **Status: RESOLVED**, no action needed. Plan 02-01's sibling agent fixed
  this independently in commit `e99e60b fix(02-01): remove redundant
  ad-active phase check flagged by ESLint`, observed during this plan's
  tracer feedback gate re-verification (`npx eslint src` now exits 0 on the
  whole `src` tree). Left here as a record that the cross-plan dependency
  was noticed and did not require Plan 02-02 to touch a file it does not
  own.
