"use client";

import { RecordPagination } from "@/components/khpos/RecordPagination";
import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type Row = { id: string; category: string; body: string; submittedAt: string; reply: string | null; deliveredAt: string | null };

export function ParentFeedbackInbox({ endpoint, campus }: { endpoint: string; campus: string }) {
  const [rows,setRows] = useState<Row[] | null>(null);
  const [more,setMore] = useState(false);
  const [chosen,setChosen] = useState<string | null>(null);
  const [reply,setReply] = useState("");
  const [confirmed,setConfirmed] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");

  async function call(fields: Record<string, unknown>) {
    const client = createBrowserSupabaseClient();
    if (!client) throw new Error("Sign-in is temporarily unavailable.");
    const { data } = await client.auth.getSession();
    if (!data.session?.access_token) throw new Error("Sign in to access parent feedback.");
    const r = await fetch(endpoint + "/inbox", {
      method: "POST", cache: "no-store",
      headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ campus, ...fields }),
    });
    const result = await r.json();
    if (!r.ok) throw new Error(result.error || "Feedback is temporarily unavailable.");
    return result;
  }

  async function list(older = false) {
    if (busy) return;
    setBusy(true); setNotice("");
    try {
      const last = older ? rows?.at(-1) : null;
      const result = await call({ action: "list", ...(last ? { after: { at: last.submittedAt, id: last.id } } : {}) });
      const next: Row[] = result.rows;
      setMore(next.length === 25);
      setRows((prev) => older ? [...(prev ?? []), ...next] : next);
    } catch (error) {
      setRows(null); setChosen(null); setNotice(error instanceof Error ? error.message : "Unable to open feedback.");
    } finally { setBusy(false); }
  }

  async function send(item: Row) {
    if (busy || !confirmed || reply.trim().length < 2) return;
    setBusy(true); setNotice("");
    try {
      const result = await call({ action: "reply", feedback: item.id, reply, confirmed: true });
      if (!result.delivered) throw new Error("KSI did not confirm delivery. Retry the same reply.");
      setChosen(null);
      setNotice("KSI confirmed delivery to the original parent’s account.");
      const refreshed = await call({ action: "list" });
      setRows(refreshed.rows);
      setMore(refreshed.rows.length === 25);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not confirm delivery.");
    } finally { setBusy(false); }
  }

  const button = "min-h-11 rounded-lg border border-slate-300 px-3 py-2 font-medium disabled:opacity-50";
  return <div className="space-y-3 border-t pt-3">
    <button type="button" className={button} disabled={busy} onClick={() => void list()}>{rows ? "Refresh parent feedback inbox" : "Open parent feedback inbox"}</button>
    <p className="text-sm" role="status">{notice}</p>
    {rows?.length === 0 && <p>No feedback has been synced for this campus.</p>}
    {<RecordPagination preserveDrafts items={rows} label="Parent feedback" renderItem={(item) => <article className="space-y-2 rounded-lg border p-3" key={item.id}>
      <h3 className="font-semibold capitalize">{item.category}</h3>
      <time dateTime={item.submittedAt}>{new Date(item.submittedAt).toLocaleDateString("en-NG")}</time>
      <p className="whitespace-pre-wrap break-words">{item.body}</p>
      {item.deliveredAt ? <p className="font-medium">School reply delivered</p>
        : <button type="button" className={button} disabled={busy} onClick={() => {
          setChosen(item.id); setReply(item.reply ?? ""); setConfirmed(false);
        }}>{item.reply ? "Retry confirmed reply" : "Write parent reply"}</button>}
      {item.reply && <p className="whitespace-pre-wrap break-words">{item.reply}</p>}
      {chosen === item.id && <div className="space-y-2">
        <label className="block">Reply shown to the parent
          <textarea className="block w-full rounded-lg border p-2" rows={3} maxLength={2000}
            value={reply} readOnly={item.reply !== null} disabled={busy}
            onChange={(e) => { setReply(e.target.value); setConfirmed(false); }} />
        </label>
        <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} disabled={busy}
          onChange={(e) => setConfirmed(e.target.checked)} /> I reviewed this reply. Send it to this parent only, with no internal notes.</label>
        <button type="button" className={button} disabled={busy || !confirmed || reply.trim().length < 2}
          onClick={() => void send(item)}>Send reply to parent</button>
      </div>}
    </article>} />}
    {more && <button type="button" className={button} disabled={busy} onClick={() => void list(true)}>Show older feedback</button>}
  </div>;
}
