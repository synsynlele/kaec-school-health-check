# Capital Allocation Desk — corporate screening v1

The Finance area now includes a corporate proposal register. It does not replace an authorised board decision, budget approval, legal ownership records, bank mandate or accounting transaction. Under the proposed Operation Compounding framework the screen is intentionally advisory.

## Workflow

1. A finance-authorised HQ member with MFA submits a costed incremental corporate request. Assign an active HQ accountable owner, business area, stage, case, alternative (including waiting), downside, milestone and stop/scale criteria. Provide evidence references for cost, gates and ratings. Do not include payment instructions or secrets.
2. Evidence, legal/contractual clearance and safeguarding/security/quality must be marked cleared with evidence; a reviewer must evaluate the declared information. The five comparative ratings are 1–5, weighted mission/quality 25%, return 25%, execution 20%, leverage 15%, resilience 15%. Proposed threshold 70/100 for comparative review, subject to governance adoption.
3. The server screens the requested incremental commitment against the latest independently verified, at most seven-day-old, corporate 13-week cash review; a newer unverified record blocks advancement. Reserve breaches and insufficient headroom hold the request. Unknown information remains input needed. An essential continuity or safety request routes to the authorised escalation process, not discretionary scoring.
4. Finance reviewer must be different from both submitter and owner, have MFA and record evidence and next action. Discretionary outcomes are advance for formal review, defer, or do not recommend; essential requests record escalation. The server rechecks the screen and the database rejects a stale or mismatched advancement basis. The review decision is immutable; corrections use a new proposal.
5. Advancement is not payment authority, a reserved amount or formal board approval. Compare all competing requests together within the aggregate approved budget, validate actual timing, refresh the forecast, and obtain appropriate approval outside this screening function. Individual requests may share the same headroom; the desk deliberately does not add or commit money. Campus funding and independent partner-school cash remain outside the corporate screen.

Read on demand, no automatic polling. The pending queue is paginated (25 items per page), sorted by escalation/readiness and score within each page. Recent decided items are separately displayed (up to 20). Compare all relevant queue pages rather than treating a page as the complete portfolio. Finance roles see the corporate cash screen; naming another active HQ member as owner does not grant them finance access.

## Release gate

Run the calculation tests, SQL fixtures, full CI, staging migrations and real role journeys. Verify stale or newly submitted cash review, score threshold, failed legal/safety gates, insufficient headroom, self-review denial, inactive owner, essential escalation and immutable decision. Confirm no change to cash records, guardian finance roles, ledger, equity, or payment permissions. Formal policy adoption and any actual investment approval remain separate.
