import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { retryFutureIssuedJwtRead } from "@/lib/khpos/ops/retry-transient-auth";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

let adminClient: SupabaseClient | null = null;

export type KhposOpsDecisionPriority = "P1" | "P2" | "P3" | "P4";
export type KhposOpsDecisionStatus =
  | "submitted"
  | "under_review"
  | "returned"
  | "approved"
  | "rejected"
  | "withdrawn"
  | "implemented"
  | "closed";

export interface KhposOpsDecisionHistoryEvent {
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  createdAt: string;
}

export interface KhposOpsActorAssignment {
  id: string;
  roleId: string;
  roleCode: string;
  roleTitle: string;
  roleLevel: number;
  campusId: string | null;
  campusName: string | null;
  unitId: string | null;
  unitName: string | null;
  primaryAssignment: boolean;
  canRecordDecision: boolean;
}

export interface KhposOpsAuthorityOption {
  requesterAssignmentId: string;
  roleId: string;
  roleCode: string;
  roleTitle: string;
  depth: number;
}

export interface KhposOpsActionOwnerOption {
  assignmentId: string;
  roleId: string;
  roleCode: string;
  roleTitle: string;
  displayName: string;
  email: string | null;
  campusName: string | null;
  unitName: string | null;
}

export interface KhposOpsDecision {
  id: string;
  reference: string;
  mode: "request" | "record";
  category: string;
  priority: KhposOpsDecisionPriority;
  title: string;
  context: string;
  recommendation: string | null;
  status: KhposOpsDecisionStatus;
  decisionDueAt: string | null;
  decisionText: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  actionRequired: boolean;
  implementationTitle: string | null;
  implementationExpectedOutcome: string | null;
  implementationDueAt: string | null;
  implementedAt: string | null;
  outcomeStatus: "achieved" | "partially_achieved" | "not_achieved" | null;
  outcomeNote: string | null;
  outcomeVerifiedAt: string | null;
  createdAt: string;
  requester: {
    roleTitle: string | null;
    displayName: string | null;
    email: string | null;
  };
  authority: {
    roleId: string;
    roleTitle: string;
    displayName: string | null;
    email: string | null;
  };
  implementationOwner: {
    roleTitle: string;
    displayName: string | null;
    email: string | null;
  } | null;
  process: {
    code: string;
    title: string;
  } | null;
  sourceIssueTitle: string | null;
  work: {
    id: string;
    title: string;
    status: string;
    dueAt: string | null;
    completedAt: string | null;
  } | null;
  isRequester: boolean;
  isAuthority: boolean;
  awaitingSeniorGuidance?: boolean;
  isImplementationOwner: boolean;
  history: KhposOpsDecisionHistoryEvent[];
}

export interface DecisionShareOption { assignmentId: string; label: string; canConsult: boolean }
export interface DecisionShare { id:string; decisionId:string; title:string; context:string; recommendation:string|null; decisionStatus:KhposOpsDecisionStatus; kind:"consult"|"copy"; status:"pending"|"responded"|"acknowledged"|"cancelled"; note:string; response:string|null; guidance:"endorse"|"return"|"reject"|"clarify"|null; senderName:string; recipientName:string; createdAt:string; respondedAt:string|null; isRecipient:boolean; canManage:boolean; needsSenderReview:boolean }
export interface DecisionCollaboration {options:Record<string,DecisionShareOption[]>;shares:DecisionShare[]}
export interface KhposOpsDecisionsWorkspace {
  collaboration?: DecisionCollaboration;
  sectionOptions?: Record<string,{id:string;name:string}[]>;
  organisation: { id: string; name: string };
  membershipRole: string;
  generatedAt: string;
  actorAssignments: KhposOpsActorAssignment[];
  authorityOptions: KhposOpsAuthorityOption[];
  actionOwnerOptions: KhposOpsActionOwnerOption[];
  summary: {
    pending: number;
    waitingForMe: number;
    overdue: number;
    implemented: number;
  };
  items: KhposOpsDecision[];
}

export interface KhposOpsCreateDecisionInput {
  mode: "request" | "record";
  requesterAssignmentId: string;
  sectionId?: string | null;
  authorityRoleId: string;
  title: string;
  context: string;
  category: string;
  priority: KhposOpsDecisionPriority;
  recommendation?: string | null;
  decisionDueAt?: string | null;
  sourceIssueId?: string | null;
  decisionText?: string | null;
  actionRequired?: boolean;
  implementationOwnerAssignmentId?: string | null;
  implementationTitle?: string | null;
  implementationExpectedOutcome?: string | null;
  implementationDueAt?: string | null;
}

export type KhposOpsDecisionAction =
  | "review"
  | "return"
  | "resubmit"
  | "approve"
  | "reject"
  | "withdraw"
  | "close"
  | "comment";

export interface KhposOpsDecisionActionPayload {
  note?: string;
  actionRequired?: boolean;
  implementationOwnerAssignmentId?: string | null;
  implementationTitle?: string | null;
  implementationExpectedOutcome?: string | null;
  implementationDueAt?: string | null;
  outcomeStatus?: "achieved" | "partially_achieved" | "not_achieved" | null;
  outcomeNote?: string | null;
}

export class KhposOpsDecisionError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
    this.name = "KhposOpsDecisionError";
  }
}

function admin(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new KhposOpsDecisionError("KHP-OS Operations is not configured.", 503);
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
  return /membership|partnership|not visible|not active for you|authority|reporting chain/i.test(
    message ?? "",
  )
    ? 403
    : /not configured|does not exist|function .* does not exist/i.test(
          message ?? "",
        )
      ? 503
      : 400;
}

export async function getKhposOpsDecisions(
  organisationId: string,
  userId: string,
  options: { attentionOnly?: boolean } = {},
): Promise<KhposOpsDecisionsWorkspace> {
  const { data, error } = await retryFutureIssuedJwtRead(() => admin().rpc("khpos_ops_get_decisions_server", {
    p_actor_user_id: userId,
    p_organisation_id: organisationId,
  }));

  if (error || !isObject(data)) {
    throw new KhposOpsDecisionError(
      error?.message ?? "Decisions could not be loaded.",
      statusFor(error?.message),
    );
  }

  const workspace = data as unknown as KhposOpsDecisionsWorkspace;
  const [collaborationResult,sectionOptions] = await Promise.all([admin().rpc("khpos_decision_collaboration_server", {p_actor:userId,p_school:organisationId}),options.attentionOnly ? Promise.resolve({data:null,error:null}) : admin().rpc("khpos_actor_section_options_server",{p_actor:userId,p_school:organisationId})]);
  if(sectionOptions.error && sectionOptions.error.code!=="PGRST202") throw new KhposOpsDecisionError(sectionOptions.error.message,500);
  if(!options.attentionOnly && !sectionOptions.error)workspace.sectionOptions=sectionOptions.data as NonNullable<KhposOpsDecisionsWorkspace["sectionOptions"]>;
  // Old deployments remain readable before the new database migration is applied.
  if (collaborationResult.error && collaborationResult.error.code !== "PGRST202") throw new KhposOpsDecisionError(collaborationResult.error.message,500);
  if (!collaborationResult.error) workspace.collaboration = collaborationResult.data as DecisionCollaboration;
  const pendingConsultations=new Set(workspace.collaboration?.shares.filter(s=>s.kind==='consult'&&s.status==='pending').map(s=>s.decisionId)??[]);
  workspace.summary.waitingForMe=Math.max(0,workspace.summary.waitingForMe-workspace.items.filter(i=>i.isAuthority&&['submitted','under_review'].includes(i.status)&&pendingConsultations.has(i.id)).length);
  if (options.attentionOnly) return { ...workspace, items: workspace.items.map(item => ({ ...item, awaitingSeniorGuidance: pendingConsultations.has(item.id) })) };
  if (!workspace.items.length) return workspace;

  const { data: outcomes, error: outcomeError } = await admin()
    .from("khpos_ops_decisions")
    .select("id,outcome_status,outcome_note,outcome_verified_at")
    .eq("organisation_id", organisationId)
    .in(
      "id",
      workspace.items.map((item) => item.id),
    );

  if (outcomeError) {
    throw new KhposOpsDecisionError(outcomeError.message, 500);
  }

  const byId = new Map(
    (outcomes ?? []).map((item) => [
      item.id,
      {
        outcomeStatus: item.outcome_status as
          | "achieved"
          | "partially_achieved"
          | "not_achieved"
          | null,
        outcomeNote: item.outcome_note,
        outcomeVerifiedAt: item.outcome_verified_at,
      },
    ]),
  );

  return {
    ...workspace,
    items: workspace.items.map((item) => ({
      ...item,
      awaitingSeniorGuidance:pendingConsultations.has(item.id),
      outcomeStatus: byId.get(item.id)?.outcomeStatus ?? null,
      outcomeNote: byId.get(item.id)?.outcomeNote ?? null,
      outcomeVerifiedAt: byId.get(item.id)?.outcomeVerifiedAt ?? null,
    })),
  };
}

export async function createKhposOpsDecision(
  organisationId: string,
  userId: string,
  input: KhposOpsCreateDecisionInput,
): Promise<KhposOpsDecisionsWorkspace> {
  const { error } = await admin().rpc("khpos_ops_create_decision_server", {
    p_actor_user_id: userId,
    p_organisation_id: organisationId,
    p_input: input,
  });

  if (error) {
    throw new KhposOpsDecisionError(error.message, statusFor(error.message));
  }

  return getKhposOpsDecisions(organisationId, userId);
}

export async function actOnKhposOpsDecision(
  organisationId: string,
  userId: string,
  decisionId: string,
  action: KhposOpsDecisionAction,
  payload: KhposOpsDecisionActionPayload = {},
): Promise<KhposOpsDecisionsWorkspace> {
  const outcomeNote = payload.outcomeNote?.trim();
  const outcomeClose =
    action === "close" &&
    Boolean(payload.outcomeStatus) &&
    Boolean(outcomeNote);

  const { error } = outcomeClose
    ? await admin().rpc("khpos_ops_close_decision_outcome_server", {
        p_actor_user_id: userId,
        p_organisation_id: organisationId,
        p_decision_id: decisionId,
        p_outcome_status: payload.outcomeStatus,
        p_outcome_note: outcomeNote!,
      })
    : await admin().rpc("khpos_ops_decision_action_server", {
        p_actor_user_id: userId,
        p_organisation_id: organisationId,
        p_decision_id: decisionId,
        p_action: action,
        p_payload: payload,
      });

  if (error) {
    throw new KhposOpsDecisionError(error.message, statusFor(error.message));
  }

  return getKhposOpsDecisions(organisationId, userId);
}

export async function actOnDecisionShare(organisationId:string,userId:string,decisionId:string,action:string,input:Record<string,unknown>) {
  const {error}=await admin().rpc("khpos_decision_share_action_server",{p_actor:userId,p_school:organisationId,p_decision:decisionId,p_action:action,p_input:input});
  if(error)throw new KhposOpsDecisionError(error.message,statusFor(error.message));
  return getKhposOpsDecisions(organisationId,userId);
}
