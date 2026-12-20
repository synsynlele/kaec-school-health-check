# Igando parent feedback pilot (draft, not deployed)

## Scope
KSI is the parent entry point. KHP-OS is the management case workspace. Igando only, default off, synthetic cases first. Leave the independent-teacher pilot, existing school communications, termly meetings, and Builders Summit unchanged. No scheduled sync or production changes.

## Workflow
1. Add Give Feedback and My Feedback to the existing KSI parent portal. Reuse verified parent access and active school/campus relationship. Separate Praise, Suggestion, and Concern from school announcements. Show a receipt after durable save; label it received, not reviewed. Tell parents how to contact their designated safeguarding lead directly for anything urgent. Do not enable urgent submission into the ordinary queue.
2. Add Sync Parent Feedback to KHP-OS Parent Feedback. School Guardian runs it daily for their campus; Vision Custodian may initiate it for authorised campuses. Verify current role and exact school/campus pairing on both sides. Reuse the manual directory sync pattern, not its credentials or payload. Use dedicated scoped server credentials, no cross-database keys or client credential exposure.
3. Import bounded pages of dedicated feedback submissions only; use source ID + campus for idempotent upserts. Use a durable cursor and advance it only after an atomic page write. Show last successful run, who ran it, new/updated/skipped counts and failures. Never overwrite assigned owner, status or internal notes on repeat sync. Keep source timestamps and an audit trail; no message text in technical logs.
4. Reuse existing campus concern handling for triage, owner, due date, escalation and closure. Protect restricted safeguarding data separately. Vision Custodian may see ordinary feedback only within authorised campuses; confidential cases are visible only to designated staff, with a route outside the normal line manager if implicated. No raw learner records, unrelated messages or attachments in phase one.
5. Add a distinct Send reply to parent action. Write only an approved parent-facing reply to the original source record; retry safely without double posting. Do not mark the reply delivered until the KSI write is confirmed. Show a generic update in KSI; never show internal notes or other parents' tickets. Use non-identifying themes and response/closure counts for term review.

## Acceptance
- Synthetic parent submits on a phone, receives a receipt, then sees an authorised reply after Guardian manual sync. No background polling.
- Same batch imported twice without duplicates; failed partial run is visible and retry completes; assignments and private notes remain unchanged.
- A different parent, unrelated campus, unauthorised staff member, revoked role and mismatched school pairing are denied.
- Vision Custodian can initiate only authorised campus sync; standard operator cannot access restricted safeguarding material.
- Urgent contact is available regardless of sync availability; do not enable collection where a verified local escalation route is missing.
- Validate with two test campuses and no real family records. No production release without separate permission.

## Code reuse verified on main
- KSI `components/student/parent-portal.tsx` already renders the authenticated ParentMessages section. That section reads announcements and meetings only. Add a sibling feature rather than repurposing its feed.
- KSI `app/api/learning/parent-messages/route.ts` resolves `get_my_parent_registry_context` from the signed-in parent's token; KHP-OS `src/app/api/khpos/ops/parent-messages/route.ts` separately offers scoped reads through `khpos_parent_messages_server`. Reuse the established identity and pairing patterns, not the roster-bridge credential or read endpoint for feedback writes. Resolve authoritative campus server-side; never accept a client-supplied campus without revalidation.
- KHP-OS already has a manual family sync route and issue ownership/resolution module. Keep feedback transfer distinct from family directory sync. Classify ordinary feedback before exposing it to the standard queue; test the dedicated safeguarding path separately.

## KSI implementation checkpoint
- Draft branch `feat/igando-parent-feedback` in KSI, checkpoint `db8d929bd6b6cd18b60ca6c29cb22a9f2b4942b6`. Give Feedback and My recent feedback added without changing announcements. The pilot table is empty and default-off; no branch migration applied to a hosted project.
- Isolated PGlite uses the actual KSI parent registry RPC over synthetic tables. Coverage includes verified receipt, same-request retries, mismatched retry content, other parent/campus, revoked access, anonymous denial and no direct table access.
- KHP-OS transfer and reply are not implemented. Before storing a run cursor, exercise a concurrent/late-commit case so a timestamp cursor cannot skip a just-committed submission. Consider bounded unacknowledged batches: commit inbound KHP-OS rows keyed by campus and source ID, then acknowledge only those IDs to KSI after the commit. Repeat import must preserve case state. Avoid forwarding learner records, and never include body text in sync receipts or technical logs.

## Manual transfer implementation checkpoint
- KSI draft `91c88fe6e1b34dbcc875f56b2dbb8a5c90e11a09` and KHP-OS draft `28e6fb1388a3e7f85077f49ead0434b21c3ba8b4` add the manual service bridge. Neither branch is merged or deployed. Nothing is seeded or scheduled.
- KHP-OS verifies the current School Guardian's exact campus assignment or the Vision Custodian's authorised school/campus scope before pull and again before insert. It commits the private inbox before acknowledging receipts to KSI. Replay never overwrites the original submission or local case state, and a conflicting batch is rejected.
- Dedicated Test/Preview bridge configuration uses `KSI_PARENT_FEEDBACK_BRIDGE_KEY` in each app and `KSI_PARENT_FEEDBACK_ORIGIN` on the KHP-OS side. Do not point staging at live systems. The dedicated pilot can bind one campus to a KSI workspace; do not use it for a multi-campus workspace without a verified source-routing model.
- Next use the existing `ParentPartnershipWorkspace.tsx` for the manual control and durable receipt. Keep inbox access restricted during triage; do not automatically copy free text into a wider concern queue. Finish explicit parent-facing reply, independent safeguarding route, and two-app preview tests before release.

## Restricted inbox and reply checkpoint
- KHP-OS Parent Partnership now has the restricted inbox and explicit parent-facing reply action. KSI shows the reply under the original submission only. Draft commits: KSI `8501aafe29ff67d6e387c779fc745405348b9aaa`; KHP-OS `24550f952a814e476efa72fa3d44d2dd30c2df97`.
- Local two-database rehearsal: `node scripts/test-parent-feedback-round-trip.mjs /path/to/ksi-draft`. It covers intake, import/retry, acknowledgement, reply, and isolation from a different parent. This is not a browser or preview service check.
- Still required before requesting release: a separate approved synthetic preview pair, exact campus plus KNS safeguarding lead and independent alternate contact verified (no waiting for feedback sync), a real signed-in two-app rehearsal including mobile, staff revocation and an acknowledgement interruption, and explicit go-live approval. No live pair or credentials have been seeded. Existing safeguarding records and offline parent concerns stay separate.

## Sign-in and safeguarding checkpoint
- KSI draft `63df560e47f5370833e905b26e8f2eea30818032` requires distinct primary and alternate safeguarding contacts plus a verification timestamp before enabling intake. The parent sees direct guidance, including what to do if the lead is involved or unavailable. This does not send alerts or transfer disclosures to the ordinary inbox.
- Synthetic tests confirm the form cannot be enabled without the complete route; the isolated reply round trip still passes. No actual contact has been confirmed or configured.
- A KSI branch build exists, but checking hosting metadata did not establish an isolated KSI database for this branch. KHP-OS has no matching branch deployment and its default preview variables also target production. Do not use those defaults for test writes. A private rehearsal must override all database and bridge settings on both apps and prove the targets are disposable before issuing users or submitting feedback. Do not use the independent-teacher pilot or real school credentials as a shortcut.
