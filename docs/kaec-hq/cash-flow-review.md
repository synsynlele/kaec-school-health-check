# HQ cash-flow review and business-unit contribution

Inside the existing Finance area, a Vision Custodian or appointed Finance Steward can read corporate KAEC-NG cash reviews. AAL2 MFA is required to submit and independently verify or return a submission. Additional HQ finance roles follow existing role rules. School roles never grant corporate access. No role is appointed or modified by this change.

## Record and verify

1. Reconcile KAEC-NG accounts independently from KNS and partners' own funds. Record the actuals period, actual cleared receipts/payments excluding internal transfers, and end-of-period unrestricted and restricted cash. Enter an approved reserve floor.
2. Provide a conservative 13-week series of expected receipts and payments from unrestricted cash only, including upcoming obligations. Week 1 begins after the snapshot date. Add evidence references, never bank credentials.
3. Submit for independent review. A different authorised corporate finance reviewer verifies the evidence or returns it. No self-verification; electronic approval does not authorise payments.
4. Cash screen is current only when the latest independently verified snapshot is at most seven days old. Minimum is the lower of opening unrestricted cash and the thirteen projected week-end balances, **not** an intra-week minimum. Headroom is screened against reserve; no balance is paid, reserved or transferred.
5. Corrections use a new snapshot. Submissions and decisions cannot be silently changed or deleted.

## Business-unit contribution

An optional cost-centre breakdown belongs to the same immutable cash snapshot. Allocate every actual corporate receipt/payment once across partner-school services, KHP-OS, KSI/HQLS, ẸMMANIFEST (including the Summit), PipuPath, Nortnspoil, shared HQ, non-operating/financing and unallocated flows. Each receipt total and payment total must exactly reconcile to corporate actuals. Use only corporate transactions; school or partner-owned accounts are outside scope. Keep unallocated amounts visible and do not claim accounting profitability from cash contribution. The same independent snapshot verification applies; historical snapshots without a breakdown remain valid.

## Read-only KNS campus financial intelligence

From Finance, explicitly load authorised active KNS portfolio campuses, then select a period of at most 93 days. The server requires active corporate finance permission AND the existing school custodian finance scope for that campus. No partner-client ledger, account names, student information, transactions, invoices or private categories leave the school finance summary. Reuse the canonical school finance calculations for recorded fee receipts, other income, expenses, net cash flow, overdue fee balances and closing ledger cash, with reconciliation and coverage flags. These figures do not become KAEC-NG corporate cash or verified unrestricted funds. No periodic polling or new ledger copies; authorised reports load on demand. If the intended account lacks campus access, verify its existing registration/roles through the authorised governance workflow; never bypass school access controls.

## Release gate

Review the additive migration on staging and run the SQL/role tests and full project CI. Apply migration before enabling the frontend in production. Verify signed-out, school-only, non-finance HQ, additional finance role, suspended role, AAL1, AAL2, self-review denial, independent verification, stale and negative forecast, refresh and history. Check the existing Guardian finance workflow and network financial reports are unchanged.

## Scope boundaries and next stages

This first phase is a manually reconciled corporate cash review, not a transactional ledger, bank integration, or consolidated school finance system. No campus transactions are copied, no estimates are actual receipts, and projected cash is not spending authority. The [Capital Allocation Desk](capital-allocation-review.md) uses the verified corporate cash review to screen investment proposals. Transaction-level cost-centre ledgers, recurring subscriptions and budget-versus-actual reports remain future scope, after reviewing existing source definitions, coverage and permissions. An actual separate reviewer is needed for verified status.
