import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { retryFutureIssuedJwtRead } from "@/lib/khpos/ops/retry-transient-auth";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

let adminClient: SupabaseClient | null = null;

export interface KhposOpsChecklistItem {
  id: string;
  position: number;
  label: string;
  guidance: string | null;
  responseType: "boolean" | "text" | "number" | "choice";
  required: boolean;
  options: unknown[];
  response: unknown | null;
  note: string | null;
  completedAt: string | null;
}

export interface KhposOpsWorkChecklist {
  code: string;
  name: string;
  items: KhposOpsChecklistItem[];
}

export interface KhposOpsEvidenceRecord {
  id: string;
  evidenceType: "note" | "link" | "file_reference" | "system_record";
  note: string | null;
  externalUrl: string | null;
  storageReference: string | null;
  verificationStatus: "unverified" | "verified" | "rejected";
  submittedAt: string;
}

export interface KhposOpsWorkRecord {
  id: string;
  requirementId: string;
  toolCode: string;
  toolName: string;
  toolType: string;
  payload: Record<string, unknown>;
  status: "submitted" | "returned" | "verified";
  submittedAt: string;
  reviewNote: string | null;
  reviewedAt: string | null;
}

export interface KhposOpsWorkRecordRequirement {
  id: string;
  label: string;
  required: boolean;
  minimumEntries: number;
  verificationRequired: boolean;
  toolCode: string;
  toolName: string;
  toolType: string;
  schemaDefinition: Record<string, unknown>;
  records: KhposOpsWorkRecord[];
}

export interface KhposOpsWorkItem {
  id: string;
  title: string;
  description: string | null;
  status:
    | "pending"
    | "in_progress"
    | "blocked"
    | "awaiting_verification"
    | "completed";
  priority: "critical" | "high" | "standard" | "planned";
  dueAt: string | null;
  startedAt: string | null;
  submittedForVerificationAt: string | null;
  completedAt: string | null;
  blockedReason: string | null;
  evidenceRequired: boolean;
  verificationRequired: boolean;
  processCode: string | null;
  processTitle: string | null;
  roleTitle: string;
  campusName: string | null;
  unitName: string | null;
  checklist: KhposOpsWorkChecklist | null;
  evidenceCount: number;
  evidenceRecords: KhposOpsEvidenceRecord[];
  recordRequirements: KhposOpsWorkRecordRequirement[];
}

export interface KhposOpsVerificationItem extends KhposOpsWorkItem {
  ownerUserId: string;
  reviewerRoleTitle: string;
}

export interface KhposOpsAvailableProcess {
  processId: string;
  code: string;
  title: string;
  criticality: "P0" | "P1" | "P2";
  ownerRoleTitle: string;
  campusId: string | null;
  campusName: string | null;
  unitId: string | null;
  unitName: string | null;
  triggerSummary: string | null;
  evidenceRequired: boolean;
  verificationRequired: boolean;
}

export interface KhposOpsMyWork {
  organisation: { id: string; name: string };
  membershipRole: string;
  generatedAt: string;
  summary: {
    total: number;
    dueToday: number;
    overdue: number;
    blocked: number;
    completed: number;
  };
  items: KhposOpsWorkItem[];
  availableProcesses: KhposOpsAvailableProcess[];
  verificationQueue: KhposOpsVerificationItem[];
}

export class KhposOpsWorkError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
    this.name = "KhposOpsWorkError";
  }
}

function admin(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new KhposOpsWorkError("KHP-OS Operations is not configured.", 503);
  }

  if (!adminClient) {
    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return adminClient;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function statusFor(message: string | undefined) {
  return /membership|partnership|required|owned work item|authorised|cannot verify/i.test(
    message ?? "",
  )
    ? 403
    : /does not exist|not configured/i.test(message ?? "")
      ? 503
      : 400;
}

function unique(values: Array<string | null | undefined>) {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value))));
}

async function hydrateArtifacts<T extends KhposOpsWorkItem>(
  organisationId: string,
  items: T[],
): Promise<T[]> {
  if (!items.length) return items;

  const client = admin();
  const workIds = items.map((item) => item.id);

  const [requirementsResult, recordsResult, evidenceResult, workStateResult] =
    await Promise.all([
      client
        .from("khpos_ops_work_record_requirements")
        .select(
          "id,work_item_id,label,required,minimum_entries,verification_required,tool_code_snapshot,tool_name_snapshot,tool_type_snapshot,schema_snapshot",
        )
        .eq("organisation_id", organisationId)
        .in("work_item_id", workIds),
      client
        .from("khpos_ops_work_records")
        .select(
          "id,work_item_id,requirement_id,tool_code_snapshot,tool_name_snapshot,tool_type_snapshot,payload,status,submitted_at,review_note,reviewed_at",
        )
        .eq("organisation_id", organisationId)
        .in("work_item_id", workIds)
        .order("submitted_at", { ascending: false }),
      client
        .from("khpos_ops_evidence")
        .select(
          "id,work_item_id,evidence_type,note,external_url,storage_reference,verification_status,submitted_at",
        )
        .eq("organisation_id", organisationId)
        .in("work_item_id", workIds)
        .order("submitted_at", { ascending: false }),
      client
        .from("khpos_ops_work_items")
        .select("id,submitted_for_verification_at")
        .eq("organisation_id", organisationId)
        .in("id", workIds),
    ]);

  const firstError = [
    requirementsResult.error,
    recordsResult.error,
    evidenceResult.error,
    workStateResult.error,
  ].find(Boolean);
  if (firstError) {
    throw new KhposOpsWorkError(
      firstError?.message ?? "Operating records could not be loaded.",
      500,
    );
  }

  const recordsByRequirement = new Map<string, KhposOpsWorkRecord[]>();
  for (const row of recordsResult.data ?? []) {
    const list = recordsByRequirement.get(row.requirement_id) ?? [];
    list.push({
      id: row.id,
      requirementId: row.requirement_id,
      toolCode: row.tool_code_snapshot,
      toolName: row.tool_name_snapshot,
      toolType: row.tool_type_snapshot,
      payload: isObject(row.payload) ? row.payload : {},
      status: row.status,
      submittedAt: row.submitted_at,
      reviewNote: row.review_note,
      reviewedAt: row.reviewed_at,
    });
    recordsByRequirement.set(row.requirement_id, list);
  }

  const requirementsByWork = new Map<string, KhposOpsWorkRecordRequirement[]>();
  for (const row of requirementsResult.data ?? []) {
    const list = requirementsByWork.get(row.work_item_id) ?? [];
    list.push({
      id: row.id,
      label: row.label,
      required: row.required,
      minimumEntries: row.minimum_entries,
      verificationRequired: row.verification_required,
      toolCode: row.tool_code_snapshot,
      toolName: row.tool_name_snapshot,
      toolType: row.tool_type_snapshot,
      schemaDefinition: isObject(row.schema_snapshot) ? row.schema_snapshot : {},
      records: recordsByRequirement.get(row.id) ?? [],
    });
    requirementsByWork.set(row.work_item_id, list);
  }

  const evidenceByWork = new Map<string, KhposOpsEvidenceRecord[]>();
  for (const row of evidenceResult.data ?? []) {
    const list = evidenceByWork.get(row.work_item_id) ?? [];
    list.push({
      id: row.id,
      evidenceType: row.evidence_type,
      note: row.note,
      externalUrl: row.external_url,
      storageReference: row.storage_reference,
      verificationStatus: row.verification_status,
      submittedAt: row.submitted_at,
    });
    evidenceByWork.set(row.work_item_id, list);
  }

  const verificationAtByWork = new Map(
    (workStateResult.data ?? []).map((row) => [
      row.id,
      row.submitted_for_verification_at,
    ]),
  );

  return items.map((item) => ({
    ...item,
    submittedForVerificationAt:
      verificationAtByWork.get(item.id) ?? item.submittedForVerificationAt ?? null,
    recordRequirements: requirementsByWork.get(item.id) ?? [],
    evidenceRecords: evidenceByWork.get(item.id) ?? [],
  }));
}

async function getAvailableManualProcesses(
  organisationId: string,
  userId: string,
): Promise<KhposOpsAvailableProcess[]> {
  const client = admin();

  const { data: assignments, error: assignmentError } = await client
    .from("khpos_ops_role_assignments")
    .select("id,role_id,campus_id,unit_id")
    .eq("user_id", userId)
    .eq("status", "active");

  if (assignmentError) {
    throw new KhposOpsWorkError(assignmentError.message, 500);
  }
  if (!assignments?.length) return [];

  const assignmentRoleIds = unique(assignments.map((item) => item.role_id));
  const { data: roles, error: rolesError } = await client
    .from("khpos_ops_roles")
    .select("id,title")
    .eq("organisation_id", organisationId)
    .eq("status", "active")
    .in("id", assignmentRoleIds);

  if (rolesError) throw new KhposOpsWorkError(rolesError.message, 500);
  if (!roles?.length) return [];

  const roleById = new Map(roles.map((role) => [role.id, role]));
  const roleIds = roles.map((role) => role.id);

  const { data: profiles, error: profileError } = await client
    .from("khpos_ops_process_execution_profiles")
    .select(
      "process_id,owner_role_id,trigger_summary,evidence_required,verification_required",
    )
    .eq("organisation_id", organisationId)
    .eq("status", "configured")
    .eq("activation_mode", "manual_on_demand")
    .in("owner_role_id", roleIds);

  if (profileError) throw new KhposOpsWorkError(profileError.message, 500);
  if (!profiles?.length) return [];

  const processIds = unique(profiles.map((profile) => profile.process_id));
  const campusIds = unique(assignments.map((assignment) => assignment.campus_id));
  const unitIds = unique(assignments.map((assignment) => assignment.unit_id));
  const [
    { data: processes, error: processError },
    { data: versions, error: versionError },
    { data: campuses, error: campusError },
    { data: units, error: unitError },
  ] = await Promise.all([
    client
      .from("khpos_ops_processes")
      .select("id,code,title,criticality,status")
      .eq("organisation_id", organisationId)
      .in("id", processIds)
      .neq("status", "retired"),
    client
      .from("khpos_ops_process_versions")
      .select("process_id")
      .in("process_id", processIds)
      .eq("status", "active"),
    campusIds.length
      ? client
          .from("khpos_ops_campuses")
          .select("id,name")
          .eq("organisation_id", organisationId)
          .in("id", campusIds)
      : Promise.resolve({ data: [], error: null }),
    unitIds.length
      ? client
          .from("khpos_ops_units")
          .select("id,name")
          .eq("organisation_id", organisationId)
          .in("id", unitIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (processError || versionError || campusError || unitError) {
    throw new KhposOpsWorkError(
      processError?.message ??
        versionError?.message ??
        campusError?.message ??
        unitError?.message ??
        "Available processes could not be loaded.",
      500,
    );
  }

  const activeProcessIds = new Set(
    (versions ?? []).map((version) => version.process_id),
  );
  const processById = new Map(
    (processes ?? [])
      .filter((process) => activeProcessIds.has(process.id))
      .map((process) => [process.id, process]),
  );

  const campusById = new Map(
    (campuses ?? []).map((campus) => [campus.id, campus.name]),
  );
  const unitById = new Map(
    (units ?? []).map((unit) => [unit.id, unit.name]),
  );

  const items: KhposOpsAvailableProcess[] = [];
  for (const profile of profiles) {
    const process = processById.get(profile.process_id);
    const role = profile.owner_role_id
      ? roleById.get(profile.owner_role_id)
      : undefined;
    if (!process || !role || !profile.owner_role_id) continue;

    for (const assignment of assignments.filter(
      (item) => item.role_id === profile.owner_role_id,
    )) {
      items.push({
        processId: process.id,
        code: process.code,
        title: process.title,
        criticality: process.criticality as "P0" | "P1" | "P2",
        ownerRoleTitle: role.title,
        campusId: assignment.campus_id,
        campusName: assignment.campus_id
          ? campusById.get(assignment.campus_id) ?? null
          : null,
        unitId: assignment.unit_id,
        unitName: assignment.unit_id
          ? unitById.get(assignment.unit_id) ?? null
          : null,
        triggerSummary: profile.trigger_summary,
        evidenceRequired: profile.evidence_required,
        verificationRequired: profile.verification_required,
      });
    }
  }

  const criticalityRank = { P0: 0, P1: 1, P2: 2 };
  items.sort(
    (a, b) =>
      criticalityRank[a.criticality] - criticalityRank[b.criticality] ||
      a.code.localeCompare(b.code),
  );

  return items;
}

type VerificationAttentionItem = Pick<KhposOpsVerificationItem, "id" | "title" | "priority" | "submittedForVerificationAt">;
async function getVerificationQueue(organisationId: string, userId: string): Promise<KhposOpsVerificationItem[]>;
async function getVerificationQueue(organisationId: string, userId: string, attentionOnly: true): Promise<VerificationAttentionItem[]>;
async function getVerificationQueue(
  organisationId: string,
  userId: string,
  attentionOnly = false,
): Promise<KhposOpsVerificationItem[] | VerificationAttentionItem[]> {
  const client = admin();

  const { data: routes, error: routeError } = await client.rpc(
    "khpos_ops_get_verification_routes_server",
    { p_actor: userId, p_org: organisationId },
  );
  if (routeError) throw new KhposOpsWorkError(routeError.message, 500);
  const routeByWork = new Map<string, string>(
    ((routes ?? []) as Array<{ workItemId: string; reviewerRoleTitle: string }>)
      .map((route) => [route.workItemId, route.reviewerRoleTitle]),
  );
  if (!routeByWork.size) return [];

  const { data: workRows, error: workError } = await client
    .from("khpos_ops_work_items")
    .select(
      "id,title,description,status,priority,due_at,started_at,submitted_for_verification_at,completed_at,blocked_reason,evidence_required,verification_required,process_id,owner_assignment_id,campus_id,unit_id,checklist_template_id",
    )
    .eq("organisation_id", organisationId)
    .eq("status", "awaiting_verification")
    .in("id", [...routeByWork.keys()])
    .order("submitted_for_verification_at", { ascending: true });

  if (workError) throw new KhposOpsWorkError(workError.message, 500);
  if (!workRows?.length) return [];

  const ownerAssignmentIds = unique(
    workRows.map((item) => item.owner_assignment_id),
  );
  const { data: ownerAssignments, error: ownerAssignmentError } = await client
    .from("khpos_ops_role_assignments")
    .select("id,user_id,role_id,campus_id,unit_id")
    .in("id", ownerAssignmentIds);

  if (ownerAssignmentError) {
    throw new KhposOpsWorkError(ownerAssignmentError.message, 500);
  }

  const ownerAssignmentById = new Map(
    (ownerAssignments ?? []).map((item) => [item.id, item]),
  );
  const ownerRoleIds = unique(
    (ownerAssignments ?? []).map((item) => item.role_id),
  );
  const { data: ownerRoles, error: ownerRolesError } = await client
    .from("khpos_ops_roles")
    .select("id,title,reports_to_role_id")
    .eq("organisation_id", organisationId)
    .in("id", ownerRoleIds);

  if (ownerRolesError) throw new KhposOpsWorkError(ownerRolesError.message, 500);
  const ownerRoleById = new Map((ownerRoles ?? []).map((item) => [item.id, item]));

  const eligibleRows = workRows.filter((work) => {
    const ownerAssignment = ownerAssignmentById.get(work.owner_assignment_id);
    if (!ownerAssignment || ownerAssignment.user_id === userId) return false;
    const ownerRole = ownerRoleById.get(ownerAssignment.role_id);
    if (!ownerRole) return false;

    return routeByWork.has(work.id);
  });

  if (!eligibleRows.length) return [];
  // Notification/attention only needs identity, priority and due dates. Keep
  // the exact existing reviewer, campus and independent-owner checks above;
  // skip checklist, evidence, process and display-label hydration here.
  if (attentionOnly) return eligibleRows.map(work => ({
    id: work.id, title: work.title, priority: work.priority as KhposOpsVerificationItem["priority"],
    submittedForVerificationAt: work.submitted_for_verification_at,
  }));

  const processIds = unique(eligibleRows.map((item) => item.process_id));
  const campusIds = unique(eligibleRows.map((item) => item.campus_id));
  const unitIds = unique(eligibleRows.map((item) => item.unit_id));
  const checklistTemplateIds = unique(
    eligibleRows.map((item) => item.checklist_template_id),
  );

  const [processResult, campusResult, unitResult, checklistTemplateResult] =
    await Promise.all([
      processIds.length
        ? client
            .from("khpos_ops_processes")
            .select("id,code,title")
            .in("id", processIds)
        : Promise.resolve({ data: [], error: null }),
      campusIds.length
        ? client
            .from("khpos_ops_campuses")
            .select("id,name")
            .in("id", campusIds)
        : Promise.resolve({ data: [], error: null }),
      unitIds.length
        ? client.from("khpos_ops_units").select("id,name").in("id", unitIds)
        : Promise.resolve({ data: [], error: null }),
      checklistTemplateIds.length
        ? client
            .from("khpos_ops_checklist_templates")
            .select("id,code,name")
            .in("id", checklistTemplateIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

  const lookupError = [
    processResult.error,
    campusResult.error,
    unitResult.error,
    checklistTemplateResult.error,
  ].find(Boolean);
  if (lookupError) {
    throw new KhposOpsWorkError(lookupError?.message ?? "Verification work could not be loaded.", 500);
  }

  const workIds = eligibleRows.map((item) => item.id);
  const [checklistItemsResult, responsesResult, evidenceCountResult] =
    await Promise.all([
      checklistTemplateIds.length
        ? client
            .from("khpos_ops_checklist_template_items")
            .select(
              "id,template_id,position,label,guidance,response_type,required,options",
            )
            .in("template_id", checklistTemplateIds)
        : Promise.resolve({ data: [], error: null }),
      client
        .from("khpos_ops_checklist_responses")
        .select("work_item_id,template_item_id,response,note,completed_at")
        .in("work_item_id", workIds),
      client
        .from("khpos_ops_evidence")
        .select("work_item_id")
        .eq("organisation_id", organisationId)
        .in("work_item_id", workIds),
    ]);

  const detailError = [
    checklistItemsResult.error,
    responsesResult.error,
    evidenceCountResult.error,
  ].find(Boolean);
  if (detailError) {
    throw new KhposOpsWorkError(detailError?.message ?? "Verification detail could not be loaded.", 500);
  }

  const processById = new Map(
    (processResult.data ?? []).map((item) => [item.id, item]),
  );
  const campusById = new Map(
    (campusResult.data ?? []).map((item) => [item.id, item.name]),
  );
  const unitById = new Map(
    (unitResult.data ?? []).map((item) => [item.id, item.name]),
  );
  const checklistTemplateById = new Map(
    (checklistTemplateResult.data ?? []).map((item) => [item.id, item]),
  );
  const responseByKey = new Map(
    (responsesResult.data ?? []).map((item) => [
      `${item.work_item_id}:${item.template_item_id}`,
      item,
    ]),
  );

  const checklistItemsByTemplate = new Map<string, typeof checklistItemsResult.data>();
  for (const item of checklistItemsResult.data ?? []) {
    const list = checklistItemsByTemplate.get(item.template_id) ?? [];
    list.push(item);
    checklistItemsByTemplate.set(item.template_id, list);
  }

  const evidenceCountByWork = new Map<string, number>();
  for (const row of evidenceCountResult.data ?? []) {
    evidenceCountByWork.set(
      row.work_item_id,
      (evidenceCountByWork.get(row.work_item_id) ?? 0) + 1,
    );
  }

  const baseItems: KhposOpsVerificationItem[] = eligibleRows.map((work) => {
    const ownerAssignment = ownerAssignmentById.get(work.owner_assignment_id)!;
    const ownerRole = ownerRoleById.get(ownerAssignment.role_id)!;
    const process = work.process_id ? processById.get(work.process_id) : undefined;
    const checklistTemplate = work.checklist_template_id
      ? checklistTemplateById.get(work.checklist_template_id)
      : undefined;
    const checklistItems = work.checklist_template_id
      ? [...(checklistItemsByTemplate.get(work.checklist_template_id) ?? [])].sort(
          (a, b) => a.position - b.position,
        )
      : [];

    return {
      id: work.id,
      title: work.title,
      description: work.description,
      status: "awaiting_verification",
      priority: work.priority,
      dueAt: work.due_at,
      startedAt: work.started_at,
      submittedForVerificationAt: work.submitted_for_verification_at,
      completedAt: work.completed_at,
      blockedReason: work.blocked_reason,
      evidenceRequired: work.evidence_required,
      verificationRequired: work.verification_required,
      processCode: process?.code ?? null,
      processTitle: process?.title ?? null,
      roleTitle: ownerRole.title,
      ownerUserId: ownerAssignment.user_id,
      reviewerRoleTitle: routeByWork.get(work.id)!,
      campusName: work.campus_id ? campusById.get(work.campus_id) ?? null : null,
      unitName: work.unit_id ? unitById.get(work.unit_id) ?? null : null,
      checklist: checklistTemplate
        ? {
            code: checklistTemplate.code,
            name: checklistTemplate.name,
            items: checklistItems.map((item) => {
              const response = responseByKey.get(`${work.id}:${item.id}`);
              return {
                id: item.id,
                position: item.position,
                label: item.label,
                guidance: item.guidance,
                responseType: item.response_type,
                required: item.required,
                options: Array.isArray(item.options) ? item.options : [],
                response: response?.response ?? null,
                note: response?.note ?? null,
                completedAt: response?.completed_at ?? null,
              };
            }),
          }
        : null,
      evidenceCount: evidenceCountByWork.get(work.id) ?? 0,
      evidenceRecords: [],
      recordRequirements: [],
    };
  });

  return hydrateArtifacts(organisationId, baseItems);
}

async function getKhposOpsWorkBase(organisationId: string, userId: string) {
  // The database read function materialises due recurring work atomically
  // before returning the queue, so one RPC is sufficient here.
  const { data, error } = await retryFutureIssuedJwtRead(() => admin().rpc("khpos_ops_get_my_work_server", {
    p_actor_user_id: userId,
    p_organisation_id: organisationId,
  }));

  if (error || !isObject(data)) {
    throw new KhposOpsWorkError(
      error?.message ?? "My Work could not be loaded.",
      statusFor(error?.message),
    );
  }

  return data as unknown as Omit<
    KhposOpsMyWork,
    "verificationQueue" | "availableProcesses" | "items"
  > & { items: KhposOpsWorkItem[] };
}

export async function getKhposOpsWorkAttention(organisationId: string, userId: string) {
  const base = await getKhposOpsWorkBase(organisationId, userId);
  const verificationQueue = await getVerificationQueue(organisationId, userId, true);
  return {
    items: base.items.map(({id,title,status,priority,dueAt,blockedReason}) => ({id,title,status,priority,dueAt,blockedReason})),
    verificationQueue,
  };
}

export async function getKhposOpsMyWork(organisationId: string, userId: string): Promise<KhposOpsMyWork> {
  const base = await getKhposOpsWorkBase(organisationId, userId);
  const [items, verificationQueue, availableProcesses] = await Promise.all([
    hydrateArtifacts(
      organisationId,
      base.items.map((item) => ({
        ...item,
        submittedForVerificationAt: item.submittedForVerificationAt ?? null,
        evidenceRecords: item.evidenceRecords ?? [],
        recordRequirements: item.recordRequirements ?? [],
      })),
    ),
    getVerificationQueue(organisationId, userId),
    getAvailableManualProcesses(organisationId, userId),
  ]);

  return {
    ...base,
    items,
    availableProcesses,
    verificationQueue,
  };
}

export async function updateKhposOpsWork(
  organisationId: string,
  userId: string,
  workItemId: string,
  action: "start" | "block" | "complete",
  note?: string,
): Promise<KhposOpsMyWork> {
  const { error } = await admin().rpc("khpos_ops_update_work_server", {
    p_actor_user_id: userId,
    p_organisation_id: organisationId,
    p_work_item_id: workItemId,
    p_action: action,
    p_note: note ?? null,
  });

  if (error) {
    throw new KhposOpsWorkError(error.message, statusFor(error.message));
  }

  return getKhposOpsMyWork(organisationId, userId);
}

export async function setKhposOpsChecklistResponse(
  organisationId: string,
  userId: string,
  workItemId: string,
  templateItemId: string,
  response: unknown,
  note?: string,
): Promise<KhposOpsMyWork> {
  const { error } = await admin().rpc(
    "khpos_ops_set_checklist_response_server",
    {
      p_actor_user_id: userId,
      p_organisation_id: organisationId,
      p_work_item_id: workItemId,
      p_template_item_id: templateItemId,
      p_response: response,
      p_note: note ?? null,
    },
  );

  if (error) {
    throw new KhposOpsWorkError(error.message, statusFor(error.message));
  }

  return getKhposOpsMyWork(organisationId, userId);
}

export async function addKhposOpsWorkEvidence(
  organisationId: string,
  userId: string,
  workItemId: string,
  input: {
    evidenceType: "note" | "link";
    note?: string;
    externalUrl?: string;
  },
): Promise<KhposOpsMyWork> {
  const { error } = await admin().rpc("khpos_ops_add_work_evidence_server", {
    p_actor_user_id: userId,
    p_organisation_id: organisationId,
    p_work_item_id: workItemId,
    p_evidence_type: input.evidenceType,
    p_note: input.note ?? null,
    p_external_url: input.externalUrl ?? null,
    p_storage_reference: null,
  });

  if (error) {
    throw new KhposOpsWorkError(error.message, statusFor(error.message));
  }

  return getKhposOpsMyWork(organisationId, userId);
}

export async function submitKhposOpsWorkRecord(
  organisationId: string,
  userId: string,
  workItemId: string,
  requirementId: string,
  payload: Record<string, unknown>,
  recordId?: string | null,
): Promise<KhposOpsMyWork> {
  const { error } = await admin().rpc("khpos_ops_submit_work_record_server", {
    p_actor_user_id: userId,
    p_organisation_id: organisationId,
    p_work_item_id: workItemId,
    p_requirement_id: requirementId,
    p_payload: payload,
    p_record_id: recordId ?? null,
  });

  if (error) {
    throw new KhposOpsWorkError(error.message, statusFor(error.message));
  }

  return getKhposOpsMyWork(organisationId, userId);
}

export async function verifyKhposOpsWork(
  organisationId: string,
  userId: string,
  workItemId: string,
  action: "verify" | "return",
  note?: string,
): Promise<KhposOpsMyWork> {
  const { error } = await admin().rpc("khpos_ops_verify_work_server", {
    p_actor_user_id: userId,
    p_organisation_id: organisationId,
    p_work_item_id: workItemId,
    p_action: action,
    p_note: note ?? null,
  });

  if (error) {
    throw new KhposOpsWorkError(error.message, statusFor(error.message));
  }

  return getKhposOpsMyWork(organisationId, userId);
}
