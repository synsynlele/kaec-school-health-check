"use client";

import { useEffect, useRef, useState } from "react";
import { ParentFeedbackInbox } from "./ParentFeedbackInbox";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type Receipt = { completedAt: string; inserted: number; received: number; acknowledged: boolean; mine: boolean };
type Control = { campus: string; receipt: Receipt | null };
type Props = { organisationId: string; campuses: { id: string; name: string }[] };

export function ParentFeedbackSync({ organisationId, campuses }: Props) {
  const [controls, setControls] = useState<Control[]>([]);
  const [selection, setSelection] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const locking = useRef(false);
  const endpoint = `/api/khpos/ops/parent-feedback/${organisationId}`;

  async function headers() {
    const client = createBrowserSupabaseClient();
    if (!client) throw new Error("KHP-OS sign-in is temporarily unavailable.");
    const { data } = await client.auth.getSession();
    if (!data.session?.access_token) throw new Error("Sign in again to sync feedback.");
    return { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" };
  }

  useEffect(() => {
    const controller = new AbortController();
    void headers().then((authorization) => fetch(endpoint, {
      headers: authorization, cache: "no-store", signal: controller.signal,
    })).then(async (response) => {
      if (!response.ok || controller.signal.aborted) return;
      const result = await response.json();
      if (!controller.signal.aborted) setControls(result.campuses ?? []);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [endpoint]);

  const options = controls.flatMap((row) => {
    const campus = campuses.find((item) => item.id === row.campus);
    return campus ? [{ ...row, name: campus.name }] : [];
  });
  const selected = options.find((row) => row.campus === selection) ?? (!selection && options.length === 1 ? options[0] : undefined);

  async function sync(campus: string) {
    if (locking.current) return;
    locking.current = true;
    setBusy(true);
    setSelection(campus);
    setMessage("");
    try {
      const authorization = await headers();
      const response = await fetch(endpoint, {
        method: "POST", headers: authorization, cache: "no-store", body: JSON.stringify({ campus }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Feedback sync could not finish.");
      const base = result.resumed ? "Resuming the previous saved feedback batch." : `${result.imported} new feedback submissions saved.`;
      setMessage([
        base,
        !result.acknowledged ? "KSI hasn’t confirmed receipt. Sync again to finish; saved feedback won’t be duplicated."
          : result.checkAgain ? "Sync again to check for more." : "",
        result.receiptSaved === false ? "The sync summary couldn’t be saved." : "",
      ].filter(Boolean).join(" "));
      const updated = await fetch(endpoint, { headers: authorization, cache: "no-store" }).catch(() => null);
      if (updated?.ok) {
        const next = await updated.json().catch(() => null);
        if (next) setControls(next.campuses ?? []);
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Feedback sync could not finish. Try again.");
    } finally {
      locking.current = false;
      setBusy(false);
    }
  }

  if (!options.length) return null;
  return <section className="khpos-interface-card space-y-3 p-4 sm:p-6" aria-labelledby="ksi-feedback-sync-heading">
    <h2 id="ksi-feedback-sync-heading" className="text-lg font-extrabold">KSI parent feedback</h2>
    <p className="text-sm text-slate-600">Pull ordinary parent feedback for your authorised campus. Urgent concerns use the protected safeguarding pathway, not this sync.</p>
    <label className="block text-sm font-medium">Campus
      <select className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-950"
        value={selected?.campus ?? ""} onChange={(event) => { setSelection(event.target.value); setMessage(""); }} disabled={busy}>
        <option value="">Choose campus</option>
        {options.map((row) => <option value={row.campus} key={row.campus}>{row.name}</option>)}
      </select>
    </label>
    <button type="button" className="min-h-11 rounded-xl bg-brand-700 px-4 py-2 font-bold text-white disabled:opacity-50"
      disabled={!selected || busy} onClick={() => { if (selected) void sync(selected.campus); }}>
      {busy ? "Syncing…" : "Sync parent feedback"}
    </button>
    {selected?.receipt && <p className="text-sm text-slate-600">
      Last recorded run: {new Date(selected.receipt.completedAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", timeZoneName: "short" })}.{" "}
      {selected.receipt.inserted} new, {selected.receipt.received - selected.receipt.inserted} already saved.
      {!selected.receipt.acknowledged && " KSI confirmation pending; sync again."}
    </p>}
    <p role="status" className="text-sm">{message}</p>
    {selected && <ParentFeedbackInbox key={selected.campus} endpoint={endpoint} campus={selected.campus} />}
  </section>;
}
