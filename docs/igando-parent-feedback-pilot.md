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
