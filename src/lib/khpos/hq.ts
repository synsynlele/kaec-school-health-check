import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { VerifiedKhposUser } from "@/lib/khpos/auth";

export const HQ_MODULES = ["governance", "people", "work", "partnerships", "products", "finance", "command"] as const;
export const HQ_ROLES = ["vision_custodian", "system_steward", "alliance_catalyst", "product_architect", "movement_curator", "finance_steward", "team_member", "school_pathfinder"] as const;
export type HqModule = (typeof HQ_MODULES)[number];
export type HqDataModule = Exclude<HqModule, "command">;
export type HqRole = (typeof HQ_ROLES)[number];
export type HqStatus = "draft" | "active" | "in_review" | "completed" | "cancelled";
export type HqPriority = "low" | "normal" | "high" | "critical";

const allowedModules: Record<HqRole, readonly HqModule[]> = {
  vision_custodian: HQ_MODULES,
  system_steward: ["governance", "people", "work", "partnerships", "products", "command"],
  alliance_catalyst: ["work", "partnerships", "command"],
  product_architect: ["work", "products", "command"],
  movement_curator: ["work", "products", "command"],
  finance_steward: ["work", "finance", "command"],
  team_member: ["work", "command"],
  school_pathfinder: ["work", "command"],
};
export const HQ_RECORD_TYPES: Record<HqDataModule, readonly string[]> = {
  governance: ["constitution", "policy", "playbook", "authority", "decision"],
  people: ["appointment", "responsibility", "handover", "leave", "succession"],
  work: ["task", "recurring_obligation", "report", "approval", "meeting_action"],
  partnerships: ["prospect", "agreement", "onboarding", "supervision", "renewal"],
  products: ["roadmap", "milestone", "release", "incident", "project"],
  finance: ["budget", "invoice", "expense", "income", "obligation"],
};
export interface HqMember {
  user_id: string;
  email: string;
  display_name: string;
  role: HqRole;
  additional_roles?: HqRole[];
  status: "active" | "suspended";
}
export interface HqRecord {
  id: string;
  module: HqDataModule;
  record_type: string;
  title: string;
  description: string;
  status: HqStatus;
  priority: HqPriority;
  owner_user_id: string | null;
  backup_user_id: string | null;
  due_on: string | null;
  cadence: string;
  amount: number | null;
  currency: string;
  created_by: string;
  updated_by: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  evidence_note: string;
  review_note: string;
  series_root_id: string | null;
  previous_cycle_id: string | null;
  series_anchor_on: string | null;
  cycle_index: number;
  created_at: string;
  updated_at: string;
}
export interface HqSnapshot {
  viewer: { userId: string; role: HqRole; email: string; aal: string; roles?: HqRole[] };
  allowedModules: readonly HqModule[];
  records: HqRecord[];
  members: HqMember[];
  limitedTo: number;
  hasMore: boolean;
  generatedAt: string;
}
export class HqError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
    this.name = "HqError";
  }
}
let service: SupabaseClient | null = null;
function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new HqError("KAEC HQ database configuration is unavailable.", 503);
  if (!service) service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return service;
}
function isRole(value: unknown): value is HqRole {
  return typeof value === "string" && HQ_ROLES.some((x) => x === value);
}
function dataModule(value: unknown): value is HqDataModule {
  return typeof value === "string" && value !== "command" && HQ_MODULES.some((x) => x === value);
}
function stringValue(value: unknown, max: number, label: string, min = 0): string {
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
    throw new HqError(label + " must contain between " + min + " and " + max + " characters.");
  }
  return value.trim();
}
function idValue(value: unknown, label: string): string | null {
  if (value === null || value === "" || value === undefined) return null;
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new HqError("Invalid " + label + ".");
  }
  return value;
}
function pick<T extends string>(input: unknown, options: readonly T[], label: string): T {
  if (typeof input !== "string" || !options.some((x) => x === input)) throw new HqError("Invalid " + label + ".");
  return input as T;
}
function ensureObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HqError("A valid record is required.");
  return value as Record<string, unknown>;
}
async function memberFor(user: VerifiedKhposUser): Promise<HqMember> {
  const { data, error } = await db().from("kaec_hq_members").select("user_id,email,display_name,role,additional_roles,status").eq("user_id", user.id).maybeSingle();
  if (error) throw new HqError("KAEC HQ roles could not be checked.", 503);
  if (!data || data.status !== "active" || !isRole(data.role) || data.email.toLowerCase() !== user.email) {
    throw new HqError("Your school account does not grant access to KAEC HQ. An authorised corporate appointment is required.", 403);
  }
  return data as HqMember;
}
export async function hasHqWorkspaceAccess(user: VerifiedKhposUser): Promise<boolean | null> {
  try {
    await memberFor(user);
    return true;
  } catch (error) {
    if (error instanceof HqError && error.status === 403) return false;
    console.warn("[kaec-hq] Workspace eligibility could not be checked");
    return null;
  }
}
export function hqMemberRoles(member: Pick<HqMember, "role" | "additional_roles">): HqRole[] {
  return [...new Set([member.role, ...(member.additional_roles ?? []).filter(role => isRole(role) && role !== "vision_custodian")])];
}
function canAccess(member: HqMember, module: HqModule) {
  return hqMemberRoles(member).some(role => allowedModules[role].includes(module));
}
function isSelfScoped(member: HqMember) {
  return hqMemberRoles(member).every(role => role === "team_member" || role === "school_pathfinder");
}
function canEditRecord(member: HqMember, record: HqRecord, userId: string) {
  if (!canAccess(member, record.module)) return false;
  return hqMemberRoles(member).some(role =>
    role === "vision_custodian" || (role === "system_steward" && record.module !== "finance") ||
    (record.module === "finance" && role === "finance_steward") ||
    (record.module === "partnerships" && role === "alliance_catalyst") ||
    (record.module === "products" && ["product_architect", "movement_curator"].includes(role)),
  ) || [record.owner_user_id, record.backup_user_id, record.created_by].includes(userId);
}
function canReviewRecord(member: HqMember, record: HqRecord, actor: string) {
  if (!canAccess(member, record.module) || record.created_by === actor || record.owner_user_id === actor) return false;
  return hqMemberRoles(member).some(role =>
    role === "vision_custodian" || (role === "system_steward" && record.module !== "finance") ||
    (role === "finance_steward" && record.module === "finance"),
  );
}
function isRoutineSelfCompletion(record: HqRecord) {
  return record.module === "work" && ["task", "meeting_action", "recurring_obligation"].includes(record.record_type)
    && ["low", "normal"].includes(record.priority);
}
function requireMfa(user: VerifiedKhposUser) {
  if (user.aal !== "aal2") throw new HqError("Verify your authenticator MFA to perform this corporate governance action.", 403);
}
/** Corporate finance appointments only; school roles do not grant access. */
export async function requireHqFinanceAccess(user: VerifiedKhposUser, write = false) {
  const member = await memberFor(user);
  if (!canAccess(member, "finance")) throw new HqError("Your appointment does not grant access to HQ finance.", 403);
  if (write) requireMfa(user);
}
/** Management review scope follows existing corporate finance/governance appointments. */
export async function requireHqCompoundingAccess(user: VerifiedKhposUser, scope: "finance" | "expansion", write = false) {
  const member = await memberFor(user);
  if (!canAccess(member, scope === "finance" ? "finance" : "governance")) throw new HqError("Your appointment does not grant access to this review desk.", 403);
  if (write) requireMfa(user);
}
function validateRecordFields(
  input: Record<string, unknown>,
  module: HqDataModule,
  userId: string,
) {
  const recordType = pick(input.record_type, HQ_RECORD_TYPES[module], "record type");
  const status = pick(input.status ?? "draft", ["draft", "active", "in_review", "completed", "cancelled"] as const, "status");
  const priority = pick(input.priority ?? "normal", ["low", "normal", "high", "critical"] as const, "priority");
  const owner = idValue(input.owner_user_id ?? userId, "owner");
  const backup = idValue(input.backup_user_id, "backup");
  if (status !== "draft" && status !== "cancelled" && !owner) throw new HqError("Active work needs an accountable owner.");
  if (owner && backup && owner === backup) throw new HqError("The backup must be a different person.");
  if (priority === "critical" && status !== "draft" && status !== "cancelled" && !backup) {
    throw new HqError("Critical work needs a separate backup person.");
  }
  const due = input.due_on ? stringValue(input.due_on, 10, "due date", 10) : null;
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(Date.parse(due + "T00:00:00Z")))) {
    throw new HqError("Enter a valid date in YYYY-MM-DD format.");
  }
  const cadence = pick(input.cadence ?? "once", ["once", "daily", "weekly", "monthly", "termly", "quarterly", "yearly"] as const, "cadence");
  const currency = pick(input.currency ?? "NGN", ["NGN", "USD", "GBP", "EUR"] as const, "currency");
  const rawAmount = input.amount;
  const amount = rawAmount === null || rawAmount === "" || rawAmount === undefined ? null : Number(rawAmount);
  if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 999999999999.99 || Math.round(amount * 100) / 100 !== amount)) {
    throw new HqError("Amount must be a non-negative value with at most two decimal places.");
  }
  if (module !== "finance" && amount !== null) throw new HqError("Financial values belong in Finance.");
  if (module !== "work" && cadence !== "once") throw new HqError("Recurring cycles are currently available only for Work & Execution.");
  if (module === "work" && cadence !== "once" && !due) throw new HqError("Recurring work needs a start due date.");
  const evidence = stringValue(input.evidence_note ?? "", 5000, "evidence note");
  return {
    module,
    record_type: recordType,
    title: stringValue(input.title, 180, "title", 4),
    description: stringValue(input.description ?? "", 5000, "description"),
    status, priority, owner_user_id: owner, backup_user_id: backup,
    due_on: due, cadence, currency, amount, evidence_note: evidence,
  };
}
async function checkAppointedUsers(ids: (string | null)[]) {
  const selected = [...new Set(ids.filter((x): x is string => !!x))];
  if (!selected.length) return;
  const { data, error } = await db().from("kaec_hq_members").select("user_id,status").in("user_id", selected);
  if (error || (data ?? []).filter((x) => x.status === "active").length !== selected.length) {
    throw new HqError("Owner and backup must be active KAEC HQ members.");
  }
}
async function loadRecord(id: string) {
  const { data, error } = await db().from("kaec_hq_records").select("*").eq("id", id).maybeSingle();
  if (error) throw new HqError("Record could not be loaded.", 503);
  if (!data) throw new HqError("Record not found.", 404);
  return data as HqRecord;
}
export async function getHqSnapshot(user: VerifiedKhposUser): Promise<HqSnapshot> {
  const member = await memberFor(user);
  const visible = HQ_MODULES.filter(module => module !== "command" && canAccess(member, module)) as HqDataModule[];
  let query = db().from("kaec_hq_records").select("*").in("module", visible).order("updated_at", { ascending: false }).limit(301);
  if (isSelfScoped(member)) {
    query = query.or("owner_user_id.eq." + user.id + ",backup_user_id.eq." + user.id + ",created_by.eq." + user.id);
  }
  let membersQuery = db().from("kaec_hq_members").select("user_id,email,display_name,role,additional_roles,status").order("display_name");
  if (member.role !== "vision_custodian") membersQuery = membersQuery.eq("status", "active");
  const [recordsResult, membersResult] = await Promise.all([query, membersQuery]);
  if (recordsResult.error || membersResult.error) throw new HqError("KAEC HQ could not load corporate records.", 503);
  const records = (recordsResult.data ?? []) as HqRecord[];
  return {
    viewer: { userId: user.id, email: user.email, role: member.role, roles: hqMemberRoles(member), aal: user.aal },
    allowedModules: HQ_MODULES.filter(module => canAccess(member, module)),
    records: records.slice(0, 300),
    members: ((membersResult.data ?? []) as HqMember[]).map((person) => ({
      ...person,
      email: member.role === "vision_custodian" ? person.email : "",
    })),
    limitedTo: 300, hasMore: records.length > 300, generatedAt: new Date().toISOString(),
  };
}
export async function createHqRecord(user: VerifiedKhposUser, raw: unknown): Promise<HqSnapshot> {
  const actor = await memberFor(user);
  const input = ensureObject(raw);
  if (!dataModule(input.module) || !canAccess(actor, input.module)) throw new HqError("This corporate module is not assigned to your role.", 403);
  if (input.module === "finance") requireMfa(user);
  const values = validateRecordFields(input, input.module, user.id);
  if (values.status === "completed" || values.status === "in_review" || values.status === "cancelled") throw new HqError("Start new records as drafts or active work.");
  if (isSelfScoped(actor) && values.owner_user_id !== user.id) throw new HqError("Team members may create work only for themselves.", 403);
  await checkAppointedUsers([values.owner_user_id, values.backup_user_id]);
  const { error } = await db().from("kaec_hq_records").insert({ ...values, created_by: user.id, updated_by: user.id });
  if (error) throw new HqError("Could not create the corporate record: " + error.message, 500);
  return getHqSnapshot(user);
}
export async function updateHqRecord(user: VerifiedKhposUser, raw: unknown): Promise<HqSnapshot> {
  const actor = await memberFor(user);
  const input = ensureObject(raw);
  const id = idValue(input.id, "record ID");
  if (!id) throw new HqError("Record ID is required.");
  const previous = await loadRecord(id);
  if (!canEditRecord(actor, previous, user.id)) throw new HqError("You cannot change this corporate record.", 403);
  if (previous.module === "finance") requireMfa(user);
  if (previous.status === "completed" || previous.status === "cancelled") throw new HqError("Closed records cannot be silently rewritten. Create a new record.", 409);
  if (previous.status === "in_review") throw new HqError("Submitted records must first be returned by an independent reviewer.", 409);
  const values = validateRecordFields({ ...previous, ...input, module: previous.module }, previous.module, user.id);
  if (values.status === "completed" || values.status === "in_review") {
    throw new HqError("Use Submit for review or Log routine completion to progress work.");
  }
  if (isSelfScoped(actor) && values.owner_user_id !== user.id) throw new HqError("Team members cannot reassign work to another person.", 403);
  await checkAppointedUsers([values.owner_user_id, values.backup_user_id]);
  const { data, error } = await db().from("kaec_hq_records").update({ ...values, review_note: "", reviewed_by: null, reviewed_at: null, updated_by: user.id, updated_at: new Date().toISOString() }).eq("id", id).eq("updated_at", previous.updated_at).select("id");
  if (error) throw new HqError("Could not update the corporate record.", 500);
  if (!data?.length) throw new HqError("Someone edited this record. Refresh and try again.", 409);
  return getHqSnapshot(user);
}
async function transitionRecord(
  user: VerifiedKhposUser,
  raw: unknown,
  mode: "submit" | "complete" | "review",
): Promise<HqSnapshot> {
  const member = await memberFor(user);
  const input = ensureObject(raw);
  const id = idValue(input.id, "record ID");
  if (!id) throw new HqError("Record ID is required.");
  const previous = await loadRecord(id);
  const expectedStatus = mode === "review" ? "in_review" : "active";
  if (previous.status !== expectedStatus) {
    throw new HqError(mode === "review" ? "Only submitted work can be reviewed." : "Only active work can be progressed.", 409);
  }
  const now = new Date().toISOString();
  const updates: Record<string, unknown> = { updated_by: user.id, updated_at: now };

  if (mode === "review") {
    if (!canReviewRecord(member, previous, user.id)) {
      throw new HqError("This record needs an independent authorised reviewer. The author or owner cannot approve it.", 403);
    }
    const decision = pick(input.decision, ["approve", "return"] as const, "review decision");
    const reviewNote = stringValue(input.note, 2000, "review decision note", 12);
    if (previous.module === "finance" || previous.priority === "critical") requireMfa(user);
    updates.status = decision === "approve" ? "completed" : "active";
    updates.review_note = reviewNote;
    updates.reviewed_by = user.id;
    updates.reviewed_at = now;
  } else {
    if (!canEditRecord(member, previous, user.id)) throw new HqError("You cannot progress this record.", 403);
    const evidence = stringValue(input.evidence_note, 5000, "completion or submission evidence", 15);
    if (mode === "complete") {
      if (!isRoutineSelfCompletion(previous) || previous.owner_user_id !== user.id) {
        throw new HqError("Direct completion is allowed only for your own routine work. Controlled items need independent review.", 403);
      }
      updates.status = "completed";
      updates.review_note = "Owner-attested routine completion; independent approval not claimed.";
      updates.reviewed_by = null;
      updates.reviewed_at = null;
    } else {
      if (previous.created_by === previous.owner_user_id && previous.owner_user_id === user.id) {
        // Submission is allowed; the future independent reviewer must be someone else.
      }
      updates.status = "in_review";
      updates.review_note = "";
      updates.reviewed_by = null;
      updates.reviewed_at = null;
    }
    if (previous.module === "finance" || previous.priority === "critical") requireMfa(user);
    updates.evidence_note = evidence;
  }
  const { data, error } = await db().from("kaec_hq_records").update(updates)
    .eq("id", id).eq("status", expectedStatus)
    .eq("updated_at", previous.updated_at).select("id");
  if (error) throw new HqError("Corporate workflow update failed: " + error.message, 500);
  if (!data?.length) throw new HqError("This record changed. Refresh and try again.", 409);
  return getHqSnapshot(user);
}
export async function submitHqRecord(user: VerifiedKhposUser, raw: unknown): Promise<HqSnapshot> {
  return transitionRecord(user, raw, "submit");
}
export async function completeRoutineHqRecord(user: VerifiedKhposUser, raw: unknown): Promise<HqSnapshot> {
  return transitionRecord(user, raw, "complete");
}
export async function reviewHqRecord(user: VerifiedKhposUser, raw: unknown): Promise<HqSnapshot> {
  return transitionRecord(user, raw, "review");
}
export async function withdrawHqSubmission(user: VerifiedKhposUser, raw: unknown): Promise<HqSnapshot> {
  const actor = await memberFor(user);
  const input = ensureObject(raw);
  const id = idValue(input.id, "record ID");
  if (!id) throw new HqError("Record ID is required.");
  const previous = await loadRecord(id);
  if (previous.status !== "in_review" || previous.created_by !== user.id || !canAccess(actor, previous.module)) {
    throw new HqError("Only the original submitter may withdraw a pending unreviewed submission.", 403);
  }
  if (previous.reviewed_by || previous.reviewed_at) throw new HqError("Reviewed submissions cannot be withdrawn.", 409);
  if (previous.module === "finance" || previous.priority === "critical") requireMfa(user);
  const { data, error } = await db().from("kaec_hq_records").update({
    status: "draft", review_note: "Withdrawn by original author for revision; no approval was granted.",
    reviewed_by: null, reviewed_at: null, updated_by: user.id, updated_at: new Date().toISOString(),
  }).eq("id",id).eq("status","in_review").eq("updated_at",previous.updated_at).select("id");
  if (error) throw new HqError("The submission could not be withdrawn.",500);
  if (!data?.length) throw new HqError("This submission changed. Refresh and try again.",409);
  return getHqSnapshot(user);
}
export async function changeHqMember(user: VerifiedKhposUser, raw: unknown): Promise<HqSnapshot> {
  const actor = await memberFor(user);
  if (actor.role !== "vision_custodian") throw new HqError("Only the Vision Custodian can appoint corporate roles.", 403);
  requireMfa(user);
  const input = ensureObject(raw);
  const action = pick(input.action, ["grant", "suspend", "reactivate"] as const, "member action");
  const email = stringValue(input.email, 254, "email", 5).toLowerCase();
  const role = pick(input.role, HQ_ROLES, "role");
  if (role === "vision_custodian") throw new HqError("Additional Vision Custodian appointments require separate board governance.", 403);
  if (email === user.email) throw new HqError("The Vision Custodian appointment requires separate board governance.", 403);
  const additionalRoles = input.additional_roles === undefined ? undefined : (() => {
    if (!Array.isArray(input.additional_roles) || input.additional_roles.length > HQ_ROLES.length) throw new HqError("Select valid additional roles.");
    const selected = input.additional_roles.map(value => pick(value, HQ_ROLES, "additional role"));
    if (selected.includes("vision_custodian")) throw new HqError("Vision Custodian appointments require separate board governance.", 403);
    return [...new Set(selected.filter(value => value !== role))];
  })();
  const name = stringValue(input.display_name, 120, "display name", 2);
  const { data: list, error: listError } = await db().auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) throw new HqError("Identity directory could not be checked.", 503);
  const existing = list.users.find((u) => u.email?.toLowerCase() === email && u.email_confirmed_at);
  if (!existing) throw new HqError("This person must first sign in and verify their KAEC account.", 404);
  const { data: current, error: memberError } = await db().from("kaec_hq_members")
    .select("role,additional_roles").eq("user_id", existing.id).maybeSingle();
  if (memberError) throw new HqError("Existing corporate roles could not be checked.", 503);
  if (current?.role === "vision_custodian") throw new HqError("The Vision Custodian appointment requires separate board governance.", 403);
  if (action === "grant") {
    const { error } = await db().from("kaec_hq_members").upsert({
      user_id: existing.id, email, display_name: name, role, status: "active",
      additional_roles: additionalRoles ?? (current?.additional_roles ?? []).filter((value: HqRole) => value !== role),
      granted_by: user.id, updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (error) throw new HqError("Could not grant this corporate role.", 500);
  } else {
    const { data, error } = await db().from("kaec_hq_members").update({
      status: action === "suspend" ? "suspended" : "active",
      granted_by: user.id, updated_at: new Date().toISOString(),
    }).eq("user_id", existing.id).select("user_id");
    if (error || !data?.length) throw new HqError("This corporate appointment does not exist.", 404);
  }
  return getHqSnapshot(user);
}
export async function bootstrapHq(user: VerifiedKhposUser): Promise<HqSnapshot> {
  requireMfa(user);
  const designatedEmail = process.env.KAEC_HQ_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  if (!designatedEmail || user.email !== designatedEmail) throw new HqError("KAEC HQ founder provisioning is not authorised for this account.", 403);
  // The Vision Custodian is a corporate appointment, not a school or
  // platform administration role. The server-configured exact email,
  // independently verified identity, MFA and zero-members gate authorise
  // the one-time bootstrap without granting school/platform privileges.
  const { count, error } = await db().from("kaec_hq_members").select("user_id", { count: "exact", head: true });
  if (error) throw new HqError("KAEC HQ provisioning status could not be checked.", 503);
  if (count !== 0) throw new HqError("KAEC HQ is already provisioned. Use corporate role management.", 409);
  const { error: insertError } = await db().from("kaec_hq_members").insert({
    user_id: user.id, email: user.email, display_name: "Vision Custodian",
    role: "vision_custodian", status: "active", granted_by: user.id,
  });
  if (insertError) throw new HqError("KAEC HQ provisioning failed.", 500);
  return getHqSnapshot(user);
}
