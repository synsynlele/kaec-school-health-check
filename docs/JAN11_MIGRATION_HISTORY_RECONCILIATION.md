# January readiness: three already-applied historical migrations

This draft reconciles three source files with the existing KHP-OS production migration ledger. It does **not** introduce new production SQL. The production history was read on 24 December 2026; each stored statement array consisted of exactly one SQL string matching the corresponding PR, byte-for-byte.

| Original PR | Production ledger version and name (restored source file) | Earlier proposed source filename |
| --- | --- | --- |
| [#182](https://github.com/synsynlele/kaec-school-health-check/pull/182) | `20261116072454_active_timetable_period_uniqueness.sql` | `20261116123000_active_timetable_period_uniqueness.sql` |
| [#242](https://github.com/synsynlele/kaec-school-health-check/pull/242) | `20261203074209_waive_staff_acknowledgement_for_kns_policy_rollout.sql` | `20261203120000_waive_staff_acknowledgement_for_kns_policy_rollout.sql` |
| [#243](https://github.com/synsynlele/kaec-school-health-check/pull/243) | `20261204072213_align_live_teacher_lateness_with_attendance_history.sql` | `20261204100000_align_live_teacher_lateness_with_attendance_history.sql` |

Source SHA-256 digests are pinned in `scripts/test-attendance-history-payroll.mjs`. Do not retain the old filenames as duplicate migration files or reapply any of these on the live database. Do not use `supabase db push` or a migration-ledger repair on production from this draft: the older repository has many other historical source/ledger timestamp differences and some legacy dependencies outside this scope. A separate complete migration-history audit is needed before treating the whole chain as a fresh-install or bulk-push contract.

## Ordering and verification

- Timetable uniqueness depends on the existing October class-period table/constraint and preserves disabled records. It commutes with the November timetable-edit migration (which alters the stream-selection/update function, not the index). The regression runs the restored index before that later-named function edit, proving the repository lexical order, and confirms disabled slots become available without deleting history while active duplicates and unauthorised edits remain blocked.
- The policy waiver depends on the October role and library functions and the December 2 family policy functions. The separately named December 3 template-adoption migration introduces its own function, not a patched target. It therefore does not need to precede the restored waiver in the repository. The synthetic policy fixture replays the exact original definitions for patch hooks and checks the actual family maintenance/alert functions. Only the exact KNS rollout version is waived; a later version or another school with the same timestamp is not. No historical acknowledgement is fabricated.
- The lateness migration follows the November teacher-attendance function and December attendance history/gate. It changes the live function to the same minute boundary as history, not the payroll or role model. The synthetic test compares prior and restored live behavior in the same minute and next minute, checks role scope and repeat execution on a disposable database.

The first two source/ledger inversions are understood for these restored files; no existing source history was renamed or repaired. These focused replays supplement the existing regression suite, not an end-to-end clean install of every historic migration. Neither production SQL nor its ledger is changed by committing this source-only draft.

The waiver source contains the historical extra final blank line; it is retained deliberately so the exact stored SQL checksum remains unchanged.
