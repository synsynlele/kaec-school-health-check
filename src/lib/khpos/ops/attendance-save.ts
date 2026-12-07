import type { KhposPresenceWorkspace } from "./presence";

export type SchoolAttendanceMode = "school_in" | "school_out";
export const isSchoolAttendance = (mode: string): mode is SchoolAttendanceMode => mode === "school_in" || mode === "school_out";

export type AttendanceWriteResponse = {
  ok?: boolean;
  workspace?: KhposPresenceWorkspace;
  error?: string;
  alreadyRecorded?: boolean;
  checkInNotice?: string;
};

export class AttendanceSaveUnconfirmed extends Error {
  constructor(public readonly workspace: KhposPresenceWorkspace | null) {
    super("The app could not confirm whether attendance was saved. Check the current record before trying again.");
  }
}

/**
 * Recovery never resends a write or changes a timestamp. It only inspects the
 * original actor's server record on the same school day, for the exact action.
 */
export async function saveSchoolAttendance(input: {
  url: string;
  init: RequestInit;
  mode: SchoolAttendanceMode;
  before: KhposPresenceWorkspace | null;
  campus?: string;
}, request: typeof fetch = fetch): Promise<AttendanceWriteResponse> {
  let response: Response | undefined;
  let body: AttendanceWriteResponse | undefined;
  try {
    response = await request(input.url, { ...input.init, signal: AbortSignal.timeout(15000) });
    body = await response.json();
  } catch {
    // A lost or unreadable reply is not evidence that the write failed.
  }
  if (response?.ok && body?.ok && body.workspace) return body;
  if (response && response.status >= 400 && response.status < 500 && response.status !== 408) {
    throw new Error(body?.error ?? "Attendance could not be recorded. Check your connection and sign-in status.");
  }

  let workspace: KhposPresenceWorkspace | null = null;
  try {
    const status = await request(input.url, {
      headers: input.init.headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const result = await status.json() as AttendanceWriteResponse;
    if (status.ok && result.ok && result.workspace && input.before &&
        result.workspace.userId === input.before.userId) workspace = result.workspace;
  } catch {
    // Keep the action unconfirmed until the teacher can check the current record.
  }
  const record = workspace?.todayPresence;
  if (workspace && workspace.localDay === input.before?.localDay && record) {
    const checkIn = input.mode === "school_in" && !input.before?.todayPresence && Boolean(record.in) && record.campusId === input.campus;
    const checkOut = input.mode === "school_out" && record.id === input.before?.todayPresence?.id &&
      !input.before?.todayPresence?.out && Boolean(record.out) && !record.administrativelyClosed;
    if (checkIn || checkOut) return {
      ok: true, workspace,
      checkInNotice: checkIn ? "School arrival is already saved. Check the recorded time below." :
        "School departure is already saved. Check the recorded time below.",
    };
  }
  throw new AttendanceSaveUnconfirmed(workspace);
}
