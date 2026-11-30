import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");
const sql = read("supabase/migrations/20261014191500_khpos_edit_academic_drafts.sql");
const api = read("src/app/api/khpos/ops/academic-delivery/[id]/route.ts");
const service = read("src/lib/khpos/ops/academic-delivery.ts");
const academic = read("src/components/khpos/ops/AcademicDeliveryWorkspace.tsx");
const library = read("src/components/khpos/ops/InstitutionalLibrary.tsx");
const assurance = read("src/components/khpos/ops/AcademicAssuranceWorkspace.tsx");
const assuranceApi = read("src/app/api/khpos/ops/academic-assurance/[id]/route.ts");
const policy = read("src/components/khpos/ops/PolicyGovernance.tsx");
const process = read("src/components/khpos/ops/ProcessGovernance.tsx");

// All mutations use authenticated server routes and independently checked,
// school-scoped, privileged database functions.
for (const name of ["term", "stream"]) {
  assert.match(sql, new RegExp("khpos_ops_update_academic_draft_" + name + "_server"));
  assert.match(sql, /ops_academic_has_membership/);
  assert.match(sql, /ops_academic_can_plan/);
  assert.match(sql, /status<>'draft'/);
  assert.match(sql, /insert into public\.khpos_ops_academic_events/);
  assert.match(sql, /grant execute on function public\.khpos_ops_update_academic_draft_/);
  assert.match(api, new RegExp('mode === "update_' + name + '"'));
  assert.match(service, new RegExp("updateKhposOpsAcademicDraft" + (name === "term" ? "Term" : "Stream")));
}
assert.match(sql, /week_number>v_weeks/, "Saving must not invalidate existing weekly targets");
assert.match(sql, /existing weekly targets/, "Explain the blocked reduction");
assert.match(sql, /before',v_before,'after'/, "Term and stream changes must record before/after");
assert.match(sql, /from public,anon,authenticated/, "Only the server role may invoke edits");

// The teacher and school leaders must see an actual Edit action which reuses
// the existing record instead of creating a duplicate.
assert.match(academic, /mode: editingTermId \? "update_term" : "create_term"/);
assert.match(academic, /mode: editingStreamId \? "update_stream" : "create_stream"/);
assert.match(academic, /Save term changes/);
assert.match(academic, /Save curriculum changes/);
assert.match(academic, /Edit teaching stream draft/);
assert.match(academic, /Edit approved curriculum execution/);
assert.match(academic, /Edit approved term/);
assert.match(academic, /term\.status === "draft"/);
assert.match(academic, /stream\.status === "draft"/);

// Approved content must go through the versioned policy/process governance
// engine rather than direct mutation of the published document.
assert.match(library, /initialEditId=\{initialEditId\}/);
assert.match(library, /Edit \/ create approved revision/);
assert.match(library, /Edit \/ complete draft/);
assert.match(policy, /initialEditId/);
assert.match(process, /initialEditId/);
assert.match(policy, /current\.author_id === userId/);
assert.match(process, /current\.author_id === userId/);
assert.match(policy, /Approve and publish/);
assert.match(process, /Approve and publish/);
assert.match(assurance, /Edit assessment package/);
assert.match(assurance, /mode: "update_package"/);
assert.match(assurance, /Edit academic close-out draft/);
assert.match(assurance, /mode: "update_closeout"/);
assert.match(assurance, /item\.status === "draft" && item\.preparedBy === myUserId/);
assert.match(assuranceApi, /mode === "update_package"/);
assert.match(assuranceApi, /mode === "update_closeout"/);
console.log("Manual editing: school isolation, guarded edits, audit trail, direct actions and published revision safeguards passed.");

const operational = read("src/components/khpos/ops/OperationalRecordsWorkspace.tsx");
const recordService = read("src/lib/khpos/ops/records.ts");
const work = read("src/components/khpos/ops/MyWorkWorkspace.tsx");
const reports = read("src/components/khpos/ReportsWorkspace.tsx");
assert.match(operational, /useState<20 \| 50 \| 100>\(20\)/);
assert.match(operational, /\[20, 50, 100\]/);
for (const list of ["records","checklists","evidence"]) {
  assert.ok(operational.includes(list + ".slice(start, end).map"), list + " must be paginated");
}
assert.match(operational, /setQuery\(event.target.value\); setPage\(1\)/);
assert.match(operational, /setTab\(value\); setPage\(1\)/);
assert.match(operational, /setPageSize\(Number\(event.target.value\)/);
assert.match(recordService, /ownAssignments.has\(work.owner_assignment_id\)/);
assert.match(recordService, /record.status === "returned" && canCorrectWork/);
assert.match(operational, /Edit returned form in task/);
assert.match(operational, /Edit checklist responses/);
assert.match(work, /check.responseType === "choice"/);
assert.match(work, /note: check.note \?\? undefined/);
assert.match(reports, /disabled=\{lockedSchedule\}/);
assert.match(reports, /id: replacingSchedule \? undefined : t\?\.id/);
assert.match(reports, /previous.status === "active"/);
assert.match(reports, /Create revised schedule/);
console.log("Operational records: page sizes, all three tabs, correction links and history-safe report schedule revision contracts passed.");
