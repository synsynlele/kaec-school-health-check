"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { DecisionCollaborationInbox, DecisionShareControls } from "./DecisionCollaboration";
import { actionDestination } from "@/components/khpos/actionDestination";
import { LoadingScreen } from "@/components/navigation/LoadingScreen";

import { ActionFeedback } from "./ActionFeedback";

import { plainLabel } from "@/lib/khpos/plain-language";

import { useEffect, useMemo, useState } from "react";
import { RecordQueueTabs, useRecordQueue } from "./RecordQueue";
import { RecordQueueSearchControls, useRecordSearch } from "./RecordQueueSearch";
import { decisionAttentionActions } from "@/lib/khpos/ops/attention-rules";
import Link from "next/link";
import { useRecordFocus } from "@/components/khpos/ops/useRecordFocus";
import { khposRecordAnchor } from "@/lib/khpos/ops/record-links";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock3,
  History,
  ListTodo,
  Loader2,
  MessageSquareText,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { announceKhposActivityChanged } from "@/lib/khpos/ops/action-events";
import type {
  KhposOpsDecision,
  KhposOpsDecisionsWorkspace,
  KhposOpsDecisionPriority,
} from "@/lib/khpos/ops/decisions";

const categories = [
  ["operational", "Operational"],
  ["governance", "Governance"],
  ["academic", "Academic"],
  ["people", "People & staff"],
  ["finance", "Finance"],
  ["campus", "Campus & operations"],
  ["parent", "Parent experience"],
  ["event", "Events & programmes"],
  ["technology", "Technology"],
  ["strategic", "Strategic / reserved"],
  ["other", "Other"],
] as const;

function formatDate(value: string | null) {
  if (!value) return "No fixed deadline";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function readable(value: string) { return plainLabel(value); }

function priorityClasses(priority: KhposOpsDecisionPriority) {
  if (priority === "P1") return "border-red-200 bg-red-50 text-red-800";
  if (priority === "P2") return "border-amber-200 bg-amber-50 text-amber-900";
  if (priority === "P3") return "border-brand-200 bg-brand-50 text-brand-800";
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function statusClasses(status: KhposOpsDecision["status"]) {
  if (status === "closed" || status === "implemented")
    return "bg-emerald-50 text-emerald-800";
  if (status === "approved") return "bg-mint-50 text-mint-800";
  if (status === "rejected" || status === "withdrawn")
    return "bg-slate-100 text-slate-700";
  if (status === "returned") return "bg-amber-50 text-amber-900";
  if (status === "under_review") return "bg-brand-50 text-brand-800";
  return "bg-violet-50 text-violet-800";
}

type DecisionMode = "request" | "record";

export function DecisionsWorkspace({
  organisationId,
}: {
  organisationId: string;
}) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [workspace, setWorkspace] = useState<KhposOpsDecisionsWorkspace | null>(
    null,
  );
  const [error, setError] = useState(
    supabase ? "" : "KHP-OS sign-in is not configured.",
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [agentDraftNotice, setAgentDraftNotice] = useState("");

  const [decisionMode, setDecisionMode] = useState<DecisionMode>("request");
  const [requesterAssignmentId, setRequesterAssignmentId] = useState("");
  const [decisionSectionId,setDecisionSectionId]=useState("");
  const [authorityRoleId, setAuthorityRoleId] = useState("");
  const [title, setTitle] = useState("");
  const [context, setContext] = useState("");
  const [category, setCategory] = useState("operational");
  const [priority, setPriority] =
    useState<KhposOpsDecisionPriority>("P3");
  const [recommendation, setRecommendation] = useState("");
  const [decisionDueAt, setDecisionDueAt] = useState("");
  const [decisionText, setDecisionText] = useState("");
  const [recordActionRequired, setRecordActionRequired] = useState(false);
  const [recordOwnerId, setRecordOwnerId] = useState("");
  const [recordActionTitle, setRecordActionTitle] = useState("");
  const [recordActionOutcome, setRecordActionOutcome] = useState("");
  const [recordActionDueAt, setRecordActionDueAt] = useState("");

  const [notes, setNotes] = useState<Record<string, string>>({});
  const [approveAction, setApproveAction] = useState<Record<string, boolean>>(
    {},
  );
  const [approveOwner, setApproveOwner] = useState<Record<string, string>>({});
  const [approveTitle, setApproveTitle] = useState<Record<string, string>>({});
  const [approveOutcome, setApproveOutcome] = useState<Record<string, string>>(
    {},
  );
  const [approveDue, setApproveDue] = useState<Record<string, string>>({});
  const [outcomeStatus, setOutcomeStatus] = useState<
    Record<
      string,
      "" | "achieved" | "partially_achieved" | "not_achieved"
    >
  >({});
  const [outcomeNote, setOutcomeNote] = useState<Record<string, string>>({});
  const decisionQueue = useRecordQueue(
    workspace?.items ?? [],
    (decision) =>
      ["closed", "rejected", "withdrawn"].includes(decision.status) ||
      (decision.status === "approved" && !decision.actionRequired),
    (decision) => {
      if (decision.status === "implemented") return !(decision.isRequester || decision.isAuthority);
      if (decision.status === "returned") return !decision.isRequester;
      const next = decisionAttentionActions(decision);
      return !next.approval && !next.implementation;
    },
  );
  const [summaryFilter, setSummaryFilter] = useState<number | null>(null);
  const summaryGroups = ["Pending", "Waiting for me", "Overdue", "Implemented"];
  const summaryItems = summaryGroups.map((_, index) => (workspace?.items ?? []).filter(item => {
    const open = ["submitted", "under_review", "returned"].includes(item.status);
    const overdue = Boolean(item.decisionDueAt && workspace && Date.parse(item.decisionDueAt) < Date.parse(workspace.generatedAt));
    return [open, decisionAttentionActions(item).approval, open && overdue, item.status === "implemented"][index];
  }));
  const queueItems = summaryFilter === null ? decisionQueue.visibleItems : summaryItems[summaryFilter];
  const decisionSearch = useRecordSearch(
    queueItems,
    (decision) => [decision.reference, decision.title, decision.context, decision.priority, decision.category, decision.status, decision.requester.displayName ?? "", decision.authority.roleTitle].join(" "),
    (decision) => decision.title,
    (decision) => decision.decisionDueAt ?? decision.createdAt,
    (decision) => Number(decision.priority.slice(1)),
  );

  async function token() {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;

      const accessToken = data.session?.access_token;
      if (!accessToken) {
        setError("Your session has ended. Sign in again to continue.");
        return;
      }

      const response = await fetch(
        `/api/khpos/ops/decisions/${organisationId}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        },
      );
      const body = (await response.json()) as {
        ok?: boolean;
        decisions?: KhposOpsDecisionsWorkspace;
        error?: string;
      };

      if (!active) return;

      if (!response.ok || !body.ok || !body.decisions) {
        setError(body.error ?? "Decisions could not be loaded.");
        return;
      }

      setWorkspace(body.decisions);
      const primary =
        body.decisions.actorAssignments.find(
          (assignment) => assignment.primaryAssignment,
        ) ?? body.decisions.actorAssignments[0];

      if (primary) {
        setRequesterAssignmentId((current) => current || primary.id);
        const authority = body.decisions.authorityOptions
          .filter(
            (option) => option.requesterAssignmentId === primary.id,
          )
          .sort((a, b) => a.depth - b.depth)[0];
        setAuthorityRoleId((current) => current || authority?.roleId || "");
      }

      setError("");

      // A leadership recommendation carries only an opaque, school-scoped ID
      // in the URL. The server recomputes the proposal under the signed-in
      // user's real permissions; private context is never copied into a URL.
      const requestedId = new URLSearchParams(window.location.search).get("agentAction");
      if (requestedId && requestedId.length <= 160) {
        try {
          const proposalResponse = await fetch(
            `/api/khpos/ops/briefing/${organisationId}`,
            { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" },
          );
          const payload = (await proposalResponse.json()) as {
            ok?: boolean;
            brief?: { agentPlan?: { actions: Array<{
              id: string;
              title: string;
              decisionDraft: {
                title: string;
                context: string;
                recommendation: string;
                priority: KhposOpsDecisionPriority;
                category: string;
              } | null;
            }> } };
          };
          if (active && proposalResponse.ok && payload.ok) {
            const proposal = payload.brief?.agentPlan?.actions.find(
              (item) => item.id === requestedId && item.decisionDraft !== null,
            );
            if (proposal?.decisionDraft) {
              setDecisionMode("request");
              setTitle(proposal.decisionDraft.title);
              setContext(proposal.decisionDraft.context);
              setRecommendation(proposal.decisionDraft.recommendation);
              setPriority(proposal.decisionDraft.priority);
              setCategory(proposal.decisionDraft.category);
              setShowCreate(true);
              setAgentDraftNotice("KHP-OS prepared this request from your current authorised records. Review the source and choose the correct authority before submitting. Nothing has been approved.");
            }
          }
        } catch {
          // Missing or stale suggestions never create records and never
          // interfere with the ordinary manual decision workflow.
        }
      }
    }).catch(() => {
      if (active) setError("Decisions could not be loaded. Check your connection and try again.");
    });

    return () => {
      active = false;
    };
  }, [organisationId, supabase]);

  const selectedAssignment = workspace?.actorAssignments.find(
    (assignment) => assignment.id === requesterAssignmentId,
  );

  const authorityOptions = useMemo(() => {
    return (
      workspace?.authorityOptions
        .filter(
          (option) => option.requesterAssignmentId === requesterAssignmentId,
        )
        .sort((a, b) => a.depth - b.depth) ?? []
    );
  }, [requesterAssignmentId, workspace]);

  const isSectionalRequest=decisionMode==="request"&&authorityOptions.some(option=>option.roleId===authorityRoleId&&option.roleCode==="SECTIONAL_PROMOTER");
  const availableDecisionSections=workspace?.sectionOptions?.[requesterAssignmentId]??[];
  const selectedDecisionSection=availableDecisionSections.length===1?availableDecisionSections[0].id:availableDecisionSections.some(s=>s.id===decisionSectionId)?decisionSectionId:"";
  function chooseAssignment(id: string) {
    setDecisionSectionId("");
    setRequesterAssignmentId(id);
    if (!workspace) return;

    if (decisionMode === "record") {
      const assignment = workspace.actorAssignments.find(
        (item) => item.id === id,
      );
      setAuthorityRoleId(assignment?.roleId ?? "");
      return;
    }

    const next = workspace.authorityOptions
      .filter((option) => option.requesterAssignmentId === id)
      .sort((a, b) => a.depth - b.depth)[0];
    setAuthorityRoleId(next?.roleId ?? "");
  }

  function changeMode(mode: DecisionMode) {
    setDecisionSectionId("");
    setDecisionMode(mode);
    if (!workspace) return;

    if (mode === "record") {
      const leadership =
        workspace.actorAssignments.find(
          (assignment) =>
            assignment.id === requesterAssignmentId &&
            assignment.canRecordDecision,
        ) ??
        workspace.actorAssignments.find(
          (assignment) => assignment.canRecordDecision,
        );
      if (leadership) {
        setRequesterAssignmentId(leadership.id);
        setAuthorityRoleId(leadership.roleId);
      } else {
        setAuthorityRoleId("");
      }
    } else {
      const assignment =
        workspace.actorAssignments.find(
          (item) => item.id === requesterAssignmentId,
        ) ?? workspace.actorAssignments[0];

      if (assignment) {
        setRequesterAssignmentId(assignment.id);
        const next = workspace.authorityOptions
          .filter(
            (option) => option.requesterAssignmentId === assignment.id,
          )
          .sort((a, b) => a.depth - b.depth)[0];
        setAuthorityRoleId(next?.roleId ?? "");
      }
    }
  }

  async function submit(payload: Record<string, unknown>, busyKey: string) {
    const accessToken = await token();
    if (!accessToken) {
      setError("Your session has ended. Sign in again to continue.");
      return false;
    }

    setBusyId(busyKey);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/khpos/ops/decisions/${organisationId}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const body = (await response.json()) as {
        ok?: boolean;
        decisions?: KhposOpsDecisionsWorkspace;
        error?: string;
      };

      if (!response.ok || !body.ok || !body.decisions) {
        setError(body.error ?? "Decision operation could not be completed.");
        return false;
      }

      setWorkspace(body.decisions);
      announceKhposActivityChanged(organisationId);
      setNotice("Action completed.");
      return true;
    } catch {
      setError("Decision could not be saved. Check your connection and try again.");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function createDecision() {
    if(isSectionalRequest && workspace?.sectionOptions && !selectedDecisionSection){setError("Choose the specific section for this approval. For combined requests select the Academic Inspector.");return;}
    if (
      !requesterAssignmentId ||
      !authorityRoleId ||
      !title.trim() ||
      !context.trim()
    ) {
      setError(
        "Choose your operating role and decision authority, then add a title and context.",
      );
      return;
    }

    if (decisionMode === "record" && !decisionText.trim()) {
      setError("A recorded decision must state the decision made.");
      return;
    }

    if (
      decisionMode === "record" &&
      recordActionRequired &&
      (!recordOwnerId ||
        !recordActionTitle.trim() ||
        !recordActionOutcome.trim() ||
        !recordActionDueAt)
    ) {
      setError(
        "Action owner, action title, expected outcome and deadline are required when a recorded decision creates implementation work.",
      );
      return;
    }

    const ok = await submit(
      {
        mode: "create",
        decisionMode,
        requesterAssignmentId,
        sectionId:isSectionalRequest?selectedDecisionSection||null:null,
        authorityRoleId,
        title: title.trim(),
        context: context.trim(),
        category,
        priority,
        recommendation: recommendation.trim() || null,
        decisionDueAt: decisionDueAt
          ? new Date(decisionDueAt).toISOString()
          : null,
        decisionText: decisionText.trim() || null,
        actionRequired:
          decisionMode === "record" ? recordActionRequired : false,
        implementationOwnerAssignmentId:
          decisionMode === "record" && recordActionRequired
            ? recordOwnerId
            : null,
        implementationTitle:
          decisionMode === "record" && recordActionRequired
            ? recordActionTitle.trim()
            : null,
        implementationExpectedOutcome:
          decisionMode === "record" && recordActionRequired
            ? recordActionOutcome.trim()
            : null,
        implementationDueAt:
          decisionMode === "record" &&
          recordActionRequired &&
          recordActionDueAt
            ? new Date(recordActionDueAt).toISOString()
            : null,
      },
      "create",
    );

    if (ok) {
      setTitle("");
      setContext("");
      setRecommendation("");
      setDecisionDueAt("");
      setDecisionText("");
      setRecordActionRequired(false);
      setRecordOwnerId("");
      setRecordActionTitle("");
      setRecordActionOutcome("");
      setRecordActionDueAt("");
      setShowCreate(false);
      setAgentDraftNotice("");
    }
  }

  async function act(
    decision: KhposOpsDecision,
    action:
      | "review"
      | "return"
      | "resubmit"
      | "approve"
      | "reject"
      | "withdraw"
      | "close"
      | "comment",
  ) {
    const note = notes[decision.id]?.trim() ?? "";
    const noteRequired = [
      "return",
      "resubmit",
      "approve",
      "reject",
      "withdraw",
      "comment",
    ].includes(action);

    if (noteRequired && !note) {
      setError("Add the required decision note before taking this action.");
      return;
    }

    const actionRequired =
      action === "approve" ? approveAction[decision.id] ?? false : false;
    const closingImplementedOutcome =
      action === "close" &&
      decision.status === "implemented" &&
      decision.actionRequired;

    if (
      closingImplementedOutcome &&
      (!outcomeStatus[decision.id] || !outcomeNote[decision.id]?.trim())
    ) {
      setError(
        "Record whether the expected outcome was achieved and describe the observed outcome before closing this decision.",
      );
      return;
    }

    if (
      action === "approve" &&
      actionRequired &&
      (!approveOwner[decision.id] ||
        !approveTitle[decision.id]?.trim() ||
        !approveOutcome[decision.id]?.trim() ||
        !approveDue[decision.id])
    ) {
      setError(
        "Approved implementation requires an owner, action, expected outcome and deadline.",
      );
      return;
    }

    const ok = await submit(
      {
        mode: "action",
        decisionId: decision.id,
        action,
        actionPayload: {
          note: note || undefined,
          actionRequired,
          implementationOwnerAssignmentId: actionRequired
            ? approveOwner[decision.id]
            : null,
          implementationTitle: actionRequired
            ? approveTitle[decision.id]?.trim()
            : null,
          implementationExpectedOutcome: actionRequired
            ? approveOutcome[decision.id]?.trim()
            : null,
          implementationDueAt:
            actionRequired && approveDue[decision.id]
              ? new Date(approveDue[decision.id]).toISOString()
              : null,
          outcomeStatus: closingImplementedOutcome
            ? outcomeStatus[decision.id]
            : null,
          outcomeNote: closingImplementedOutcome
            ? outcomeNote[decision.id]?.trim()
            : null,
        },
      },
      decision.id,
    );

    if (ok) {
      setNotes((current) => ({ ...current, [decision.id]: "" }));
    }
  }

  useRecordFocus(!!workspace);

  if (!workspace && !error) {
    return <LoadingScreen />;
  }

  if (!workspace) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 px-6 text-white">
        <div className="max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
          <CircleAlert className="mx-auto size-9 text-amber-300" />
          <h1 className="mt-4 text-2xl font-black">Decisions are unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">{error}</p>
          <Link
            href={`/khpos/${organisationId}`}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-black text-slate-950"
          >
            <ArrowLeft className="size-4" />
            School overview
          </Link>
        </div>
      </main>
    );
  }

  const canRecord = workspace.actorAssignments.some(
    (assignment) => assignment.canRecordDecision,
  );

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <ActionFeedback busy={Boolean(busyId)} error={error ?? ""} notice={notice} onDismiss={() => { setError(""); setNotice(""); }} />
      <section className="khpos-hero bg-gradient-to-br from-slate-950 via-brand-950 to-brand-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
          <div className="flex items-center justify-between gap-4">
            <span className="rounded-full border border-mint-300/30 bg-mint-300/10 px-3 py-1 text-xs font-bold text-mint-200">
              School operations
            </span>
            <Link
              href={`/khpos/${organisationId}`}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-black"
            >
              <ArrowLeft className="size-4" />
              School overview
            </Link>
          </div>

          <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
                Approvals & decisions
              </h1>
              <p className="mt-4 max-w-3xl text-sm leading-7 text-brand-100 sm:text-base">
                Send a request to the person authorised to decide. Approved actions appear in Today with a person responsible, deadline and required evidence.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate((value) => !value)}
              disabled={workspace.actorAssignments.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-mint-300 px-5 py-3 text-sm font-black text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="size-4" />
              New decision
            </button>
          </div>

          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {summaryGroups.map((label, index) => (
              <a key={label} href="#decision-records"
                onClick={() => { setSummaryFilter(index); decisionSearch.setQuery(""); }}
                className="rounded-2xl border border-white/10 bg-white/10 p-4 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white">
                <p className="text-xs font-bold text-brand-100">{label}</p>
                <p className="mt-1 text-3xl font-black">{summaryItems[index].length}</p>
              </a>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6 sm:py-10">
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
            {error}
          </div>
        )}

        {workspace.actorAssignments.length === 0 && (
          <section className="rounded-[28px] border border-amber-200 bg-amber-50 p-6 text-amber-950 shadow-sm">
            <h2 className="font-black">Your operating role is not assigned yet.</h2>
            <p className="mt-2 text-sm leading-6">
              Ask your school leader to assign your position and reporting line in Staff & roles. KHP-OS uses that reporting line to send requests to the right person.
            </p>
            <Link
              href={`/khpos/${organisationId}/team`}
              className="mt-4 inline-flex rounded-full bg-slate-950 px-4 py-2 text-xs font-black text-white"
            >
              Open Staff & roles
            </Link>
          </section>
        )}

        {showCreate && workspace.actorAssignments.length > 0 && (
          <section {...actionDestination} className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
            {agentDraftNotice && (
              <p className="mb-5 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm font-semibold text-brand-900">{agentDraftNotice}</p>
            )}
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-brand-700">
                  Authority workflow
                </p>
                <h2 className="mt-2 text-2xl font-black">
                  {decisionMode === "request"
                    ? "Request a decision"
                    : "Record a decision you made"}
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                  {decisionMode === "request"
                    ? "KHP-OS only offers authority roles above the role you are acting in."
                    : "Direct recording is limited to active leadership roles and records the authority that made the decision."}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="self-start rounded-full border border-slate-200 p-2 text-slate-500"
                aria-label="Close decision form"
              >
                <XCircle className="size-5" />
              </button>
            </div>

            <div className="mt-6 inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => changeMode("request")}
                className={`rounded-full px-4 py-2 text-xs font-black ${
                  decisionMode === "request"
                    ? "bg-slate-950 text-white"
                    : "text-slate-600"
                }`}
              >
                Request authority
              </button>
              <button
                type="button"
                disabled={!canRecord}
                onClick={() => changeMode("record")}
                className={`rounded-full px-4 py-2 text-xs font-black disabled:opacity-40 ${
                  decisionMode === "record"
                    ? "bg-slate-950 text-white"
                    : "text-slate-600"
                }`}
              >
                Record decision
              </button>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <label className="text-sm font-bold">
                Acting as
                <select
                  value={requesterAssignmentId}
                  onChange={(event) => chooseAssignment(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                >
                  {workspace.actorAssignments
                    .filter(
                      (assignment) =>
                        decisionMode === "request" ||
                        assignment.canRecordDecision,
                    )
                    .map((assignment) => (
                      <option key={assignment.id} value={assignment.id}>
                        {assignment.roleTitle}
                        {assignment.unitName
                          ? ` · ${assignment.unitName}`
                          : assignment.campusName
                            ? ` · ${assignment.campusName}`
                            : ""}
                      </option>
                    ))}
                </select>
              </label>

              {decisionMode === "request" ? (
                <label className="text-sm font-bold">
                  Decision authority
                  <select
                    value={authorityRoleId}
                    onChange={(event) =>
                      setAuthorityRoleId(event.target.value)
                    }
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                  >
                    {authorityOptions.length === 0 && (
                      <option value="">No higher authority in this chain</option>
                    )}
                    {authorityOptions.map((option) => (
                      <option
                        key={`${option.requesterAssignmentId}-${option.roleId}`}
                        value={option.roleId}
                      >
                        {option.roleTitle}
                        {option.depth === 1 ? " · immediate" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="rounded-2xl border border-mint-200 bg-mint-50 p-4 text-sm text-mint-950">
                  <p className="font-black">Authority recorded as</p>
                  <p className="mt-1">
                    {selectedAssignment?.roleTitle ?? "Leadership role"}
                  </p>
                </div>
              )}

              {isSectionalRequest&&workspace?.sectionOptions&&<label className="text-sm font-bold">Responsible section<select required value={selectedDecisionSection} onChange={e=>setDecisionSectionId(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2"><option value="">Choose the relevant section</option>{availableDecisionSections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>{!availableDecisionSections.length&&<span className="block mt-2 text-xs text-amber-800">No teaching section is mapped to this position. Ask your school leader to configure it or select the Academic Inspector for a combined request.</span>}</label>}
              <label className="text-sm font-bold">
                Decision title
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={180}
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                  placeholder="What needs to be decided?"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-bold">
                  Category
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                  >
                    {categories.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-bold">
                  Priority
                  <select
                    value={priority}
                    onChange={(event) =>
                      setPriority(
                        event.target.value as KhposOpsDecisionPriority,
                      )
                    }
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                  >
                    <option value="P1">P1 · Critical</option>
                    <option value="P2">P2 · High</option>
                    <option value="P3">P3 · Standard</option>
                    <option value="P4">P4 · Planned</option>
                  </select>
                </label>
              </div>

              <label className="text-sm font-bold lg:col-span-2">
                Context
                <textarea
                  value={context}
                  onChange={(event) => setContext(event.target.value)}
                  maxLength={6000}
                  rows={4}
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                  placeholder="State the facts, constraint, impact and what decision is needed."
                />
              </label>

              {decisionMode === "request" ? (
                <>
                  <label className="text-sm font-bold">
                    Recommendation / preferred option
                    <textarea
                      value={recommendation}
                      onChange={(event) =>
                        setRecommendation(event.target.value)
                      }
                      maxLength={4000}
                      rows={3}
                      className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                      placeholder="What do you recommend and why?"
                    />
                  </label>

                  <label className="text-sm font-bold">
                    Decision needed by
                    <input
                      type="datetime-local"
                      value={decisionDueAt}
                      onChange={(event) =>
                        setDecisionDueAt(event.target.value)
                      }
                      className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                    />
                  </label>
                </>
              ) : (
                <label className="text-sm font-bold lg:col-span-2">
                  Decision made
                  <textarea
                    value={decisionText}
                    onChange={(event) => setDecisionText(event.target.value)}
                    maxLength={6000}
                    rows={3}
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                    placeholder="Record the decision clearly enough that another leader can execute it."
                  />
                </label>
              )}
            </div>

            {decisionMode === "record" && (
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <label className="flex items-start gap-3 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={recordActionRequired}
                    onChange={(event) =>
                      setRecordActionRequired(event.target.checked)
                    }
                    className="mt-1 size-4"
                  />
                  <span>
                    This decision creates implementation work.
                    <span className="mt-1 block text-xs font-normal leading-5 text-slate-500">
                      KHP-OS will create an evidence-required item in the selected owner’s Today queue.
                    </span>
                  </span>
                </label>

                {recordActionRequired && (
                  <div className="mt-5 grid gap-4 lg:grid-cols-2">
                    <label className="text-sm font-bold">
                      Implementation owner
                      <select
                        value={recordOwnerId}
                        onChange={(event) =>
                          setRecordOwnerId(event.target.value)
                        }
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                      >
                        <option value="">Choose owner</option>
                        {workspace.actionOwnerOptions.map((owner) => (
                          <option
                            key={owner.assignmentId}
                            value={owner.assignmentId}
                          >
                            {owner.displayName} · {owner.roleTitle}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-sm font-bold">
                      Action deadline
                      <input
                        type="datetime-local"
                        value={recordActionDueAt}
                        onChange={(event) =>
                          setRecordActionDueAt(event.target.value)
                        }
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                      />
                    </label>

                    <label className="text-sm font-bold">
                      Action
                      <input
                        value={recordActionTitle}
                        onChange={(event) =>
                          setRecordActionTitle(event.target.value)
                        }
                        maxLength={180}
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                      />
                    </label>

                    <label className="text-sm font-bold">
                      Expected outcome
                      <input
                        value={recordActionOutcome}
                        onChange={(event) =>
                          setRecordActionOutcome(event.target.value)
                        }
                        maxLength={4000}
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={busyId === "create" || !authorityRoleId}
              onClick={() => void createDecision()}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-sm font-black text-white disabled:opacity-50"
            >
              {busyId === "create" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : decisionMode === "request" ? (
                <Send className="size-4" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {decisionMode === "request"
                ? "Send decision request"
                : "Record decision"}
            </button>
          </section>
        )}

        {workspace.collaboration && <DecisionCollaborationInbox shares={workspace.collaboration.shares} busyId={busyId} onAction={(decisionId,action,input,shareId)=>submit({mode:"collaboration",decisionId,collaborationAction:action,collaborationInput:input},shareId)} />}
        <div id="decision-records" className="scroll-mt-24" />
        {summaryFilter !== null && <p className="text-sm font-bold">Showing {summaryGroups[summaryFilter]} · <button type="button" className="underline" onClick={() => setSummaryFilter(null)}>Clear filter</button></p>}
        <RecordQueueTabs view={decisionQueue.view} setView={view => { setSummaryFilter(null); decisionQueue.setView(view); }} activeCount={decisionQueue.activeCount} historyCount={decisionQueue.historyCount} waitingCount={decisionQueue.waitingCount} />
        <RecordQueueSearchControls query={decisionSearch.query} setQuery={decisionSearch.setQuery} sort={decisionSearch.sort} setSort={decisionSearch.setSort} shown={decisionSearch.visibleItems.length} total={queueItems.length} placeholder="Search decision, reference, role or status" hasPriority />

        {decisionSearch.visibleItems.length === 0 ? (
          <section className="rounded-[28px] border border-slate-200 bg-white p-8 text-center shadow-sm">
            <ShieldCheck className="mx-auto size-10 text-mint-700" />
            <h2 className="mt-4 text-2xl font-black">{decisionSearch.query.trim() ? "No decisions match this search." : decisionQueue.view === "history" ? "No completed decisions in History." : "No approvals need attention."}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              Finished decisions move to History. Approved implementation work is tracked in Today.
              Material decisions appear here when a real role requests or records
              one.
            </p>
          </section>
        ) : (
          <section className="space-y-4">
            {<RecordPagination preserveDrafts items={decisionSearch.visibleItems} renderItem={(decision) => {
              const note = notes[decision.id] ?? "";
              const busy = busyId === decision.id;
              const actionRequired = approveAction[decision.id] ?? false;
              const shares=workspace.collaboration?.shares.filter(share=>share.decisionId===decision.id)??[];
              const awaitingGuidance=shares.some(share=>share.kind==="consult"&&share.status==="pending");

              return (
                <article
                  key={decision.id}
                  id={khposRecordAnchor("decision", decision.id)}
                  tabIndex={-1}
                  className="scroll-mt-24 target:ring-4 target:ring-brand-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-950 px-3 py-1 text-[11px] font-black text-white">
                          {decision.reference}
                        </span>
                        <span
                          className={`rounded-full border px-3 py-1 text-[11px] font-black ${priorityClasses(
                            decision.priority,
                          )}`}
                        >
                          {decision.priority}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-[11px] font-black capitalize ${statusClasses(
                            decision.status,
                          )}`}
                        >
                          {readable(decision.status)}
                        </span>
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold capitalize text-slate-600">
                          {readable(decision.category)}
                        </span>
                        <span className="rounded-full border border-slate-200 px-3 py-1 text-[11px] font-bold capitalize text-slate-500">
                          {decision.mode}
                        </span>
                      </div>

                      <h2 className="mt-3 text-xl font-black">
                        {decision.title}
                      </h2>
                      <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
                        {decision.context}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
                        <span>
                          Requested by{" "}
                          {decision.requester.displayName ??
                            decision.requester.email ??
                            "role holder"}
                          {decision.requester.roleTitle
                            ? ` · ${decision.requester.roleTitle}`
                            : ""}
                        </span>
                        <span>
                          Authority: {decision.authority.roleTitle}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="size-3.5" />
                          {formatDate(decision.decisionDueAt)}
                        </span>
                      </div>

                      {decision.recommendation && (
                        <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                          <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                            Recommendation
                          </p>
                          <p className="mt-2 text-sm leading-6 text-slate-700">
                            {decision.recommendation}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {decision.decisionText && (
                    <div className="mt-5 rounded-2xl border border-mint-200 bg-mint-50 p-4">
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-mint-800">
                        Decision
                      </p>
                      <p className="mt-2 text-sm leading-6 text-mint-950">
                        {decision.decisionText}
                      </p>
                      {decision.decidedAt && (
                        <p className="mt-2 text-xs font-semibold text-mint-800">
                          Decided {formatDate(decision.decidedAt)}
                        </p>
                      )}
                    </div>
                  )}

                  {decision.outcomeStatus && (
                    <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-emerald-800">
                        Verified outcome
                      </p>
                      <p className="mt-2 text-sm font-black capitalize text-emerald-950">
                        {readable(decision.outcomeStatus)}
                      </p>
                      {decision.outcomeNote && (
                        <p className="mt-2 text-sm leading-6 text-emerald-900">
                          {decision.outcomeNote}
                        </p>
                      )}
                      {decision.outcomeVerifiedAt && (
                        <p className="mt-2 text-xs font-semibold text-emerald-800">
                          Verified {formatDate(decision.outcomeVerifiedAt)}
                        </p>
                      )}
                    </div>
                  )}

                  {decision.work && (
                    <div className="mt-5 rounded-2xl border border-brand-200 bg-brand-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-black uppercase tracking-[0.14em] text-brand-700">
                            Actions in Today
                          </p>
                          <p className="mt-2 text-sm font-black text-brand-950">
                            {decision.work.title}
                          </p>
                          <p className="mt-1 text-xs font-semibold capitalize text-brand-700">
                            {readable(decision.work.status)} ·{" "}
                            {formatDate(decision.work.dueAt)}
                          </p>
                        </div>
                        <Link
                          href={`/khpos/${organisationId}/work`}
                          className="inline-flex items-center gap-2 rounded-full bg-brand-800 px-4 py-2 text-xs font-black text-white"
                        >
                          <ListTodo className="size-3.5" />
                          Open Today
                        </Link>
                      </div>
                    </div>
                  )}

                  {workspace.collaboration && <DecisionShareControls options={workspace.collaboration.options[decision.id]??[]} shares={shares} busy={busy} onSend={(action,input)=>submit({mode:"collaboration",decisionId:decision.id,collaborationAction:action,collaborationInput:input},decision.id)} />}
                  {decision.isAuthority &&
                    (decision.status === "submitted" ||
                      decision.status === "under_review") && (
                      <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                        <label className="flex items-start gap-3 text-sm font-bold">
                          <input
                            type="checkbox"
                            checked={actionRequired}
                            onChange={(event) =>
                              setApproveAction((current) => ({
                                ...current,
                                [decision.id]: event.target.checked,
                              }))
                            }
                            className="mt-1 size-4"
                          />
                          <span>
                            Approval creates implementation work.
                            <span className="mt-1 block text-xs font-normal leading-5 text-slate-500">
                              The action will enter the selected owner’s Today queue and require evidence before completion.
                            </span>
                          </span>
                        </label>

                        {actionRequired && (
                          <div className="mt-4 grid gap-3 lg:grid-cols-2">
                            <label className="text-xs font-black">
                              Owner
                              <select
                                value={approveOwner[decision.id] ?? ""}
                                onChange={(event) =>
                                  setApproveOwner((current) => ({
                                    ...current,
                                    [decision.id]: event.target.value,
                                  }))
                                }
                                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                              >
                                <option value="">Choose owner</option>
                                {workspace.actionOwnerOptions.map((owner) => (
                                  <option
                                    key={owner.assignmentId}
                                    value={owner.assignmentId}
                                  >
                                    {owner.displayName} · {owner.roleTitle}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="text-xs font-black">
                              Deadline
                              <input
                                type="datetime-local"
                                value={approveDue[decision.id] ?? ""}
                                onChange={(event) =>
                                  setApproveDue((current) => ({
                                    ...current,
                                    [decision.id]: event.target.value,
                                  }))
                                }
                                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                              />
                            </label>

                            <label className="text-xs font-black">
                              Action
                              <input
                                value={approveTitle[decision.id] ?? ""}
                                onChange={(event) =>
                                  setApproveTitle((current) => ({
                                    ...current,
                                    [decision.id]: event.target.value,
                                  }))
                                }
                                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                              />
                            </label>

                            <label className="text-xs font-black">
                              Expected outcome
                              <input
                                value={approveOutcome[decision.id] ?? ""}
                                onChange={(event) =>
                                  setApproveOutcome((current) => ({
                                    ...current,
                                    [decision.id]: event.target.value,
                                  }))
                                }
                                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-400"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    )}

                  {decision.status === "implemented" &&
                    decision.actionRequired &&
                    (decision.isRequester || decision.isAuthority) && (
                      <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                        <p className="text-xs font-black uppercase tracking-[0.14em] text-emerald-800">
                          Outcome verification
                        </p>
                        <p className="mt-2 text-sm leading-6 text-emerald-950">
                          Expected outcome:{" "}
                          <strong>
                            {decision.implementationExpectedOutcome ??
                              "Outcome was not recorded."}
                          </strong>
                        </p>
                        <div className="mt-4 grid gap-3 lg:grid-cols-2">
                          <label className="text-xs font-black">
                            Actual outcome
                            <select
                              value={outcomeStatus[decision.id] ?? ""}
                              onChange={(event) =>
                                setOutcomeStatus((current) => ({
                                  ...current,
                                  [decision.id]: event.target.value as
                                    | ""
                                    | "achieved"
                                    | "partially_achieved"
                                    | "not_achieved",
                                }))
                              }
                              className="mt-2 w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 font-normal"
                            >
                              <option value="">Choose outcome…</option>
                              <option value="achieved">Achieved</option>
                              <option value="partially_achieved">
                                Partially achieved
                              </option>
                              <option value="not_achieved">Not achieved</option>
                            </select>
                          </label>
                          <label className="text-xs font-black">
                            Evidence-based outcome note
                            <textarea
                              rows={3}
                              value={outcomeNote[decision.id] ?? ""}
                              onChange={(event) =>
                                setOutcomeNote((current) => ({
                                  ...current,
                                  [decision.id]: event.target.value,
                                }))
                              }
                              placeholder="What actually changed? Reference the verified implementation evidence."
                              className="mt-2 w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 font-normal leading-6"
                            />
                          </label>
                        </div>
                      </div>
                    )}

                  {decision.status !== "closed" && (
                    <div className="mt-5">
                      <label className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                        Decision note
                        <input
                          value={note}
                          onChange={(event) =>
                            setNotes((current) => ({
                              ...current,
                              [decision.id]: event.target.value,
                            }))
                          }
                          className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal normal-case tracking-normal outline-none focus:border-brand-400"
                          placeholder="Decision, reason, clarification or record note"
                        />
                      </label>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap gap-2">
                    {decision.isAuthority && decision.status === "submitted" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act(decision, "review")}
                        className="rounded-full bg-brand-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
                      >
                        Start review
                      </button>
                    )}

                    {decision.isAuthority &&
                      (decision.status === "submitted" ||
                        decision.status === "under_review") && (
                        <>
                          <button
                            type="button"
                            disabled={busy || !note.trim() || awaitingGuidance}
                            onClick={() => void act(decision, "approve")}
                            className="inline-flex items-center gap-2 rounded-full bg-mint-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="size-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy || !note.trim()}
                            onClick={() => void act(decision, "return")}
                            className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-black text-amber-900 disabled:opacity-50"
                          >
                            <RotateCcw className="size-3.5" />
                            Return
                          </button>
                          <button
                            type="button"
                            disabled={busy || !note.trim()}
                            onClick={() => void act(decision, "reject")}
                            className="rounded-full border border-red-200 bg-red-50 px-4 py-2 text-xs font-black text-red-800 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </>
                      )}

                    {decision.isRequester && decision.status === "returned" && (
                      <button
                        type="button"
                        disabled={busy || !note.trim()}
                        onClick={() => void act(decision, "resubmit")}
                        className="inline-flex items-center gap-2 rounded-full bg-brand-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
                      >
                        <Send className="size-3.5" />
                        Resubmit
                      </button>
                    )}

                    {decision.isRequester &&
                      decision.mode === "request" &&
                      ["submitted", "under_review", "returned"].includes(
                        decision.status,
                      ) && (
                        <button
                          type="button"
                          disabled={busy || !note.trim()}
                          onClick={() => void act(decision, "withdraw")}
                          className="rounded-full border border-slate-300 px-4 py-2 text-xs font-black text-slate-700 disabled:opacity-50"
                        >
                          Withdraw
                        </button>
                      )}

                    {(decision.isRequester || decision.isAuthority) &&
                      (["rejected", "withdrawn", "implemented"].includes(
                        decision.status,
                      ) ||
                        (decision.status === "approved" &&
                          !decision.actionRequired)) && (
                        <button
                          type="button"
                          disabled={
                            busy ||
                            (decision.status === "implemented" &&
                              decision.actionRequired &&
                              (!outcomeStatus[decision.id] ||
                                !outcomeNote[decision.id]?.trim()))
                          }
                          onClick={() => void act(decision, "close")}
                          className="rounded-full bg-slate-950 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
                        >
                          {decision.status === "implemented" &&
                          decision.actionRequired
                            ? "Verify outcome & close"
                            : "Close"}
                        </button>
                      )}

                    {decision.status !== "closed" && (
                      <button
                        type="button"
                        disabled={busy || !note.trim()}
                        onClick={() => void act(decision, "comment")}
                        className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-xs font-black text-slate-600 disabled:opacity-50"
                      >
                        <MessageSquareText className="size-3.5" />
                        Add note
                      </button>
                    )}

                    {busy && (
                      <Loader2 className="mt-1 size-5 animate-spin text-brand-700" />
                    )}
                  </div>

                  <details className="mt-6 border-t border-slate-100 pt-4">
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-black text-slate-700">
                      <History className="size-4" />
                      Decision history
                      <ChevronDown className="size-4" />
                    </summary>
                    <div className="mt-4 space-y-3">
                      {decision.history.map((event, index) => (
                        <div
                          key={`${event.createdAt}-${index}`}
                          className="rounded-2xl bg-slate-50 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-black capitalize text-slate-800">
                              {readable(event.eventType)}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-500">
                              {formatDate(event.createdAt)}
                            </p>
                          </div>
                          {event.note && (
                            <p className="mt-2 text-sm leading-6 text-slate-600">
                              {event.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                </article>
              );
            }} />}
          </section>
        )}
      </div>
    </main>
  );
}
