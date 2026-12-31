"use client";

import { Activity, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { focusKhposRecord } from "@/lib/khpos/ops/record-links";

export const RECORD_PAGE_SIZES = [10, 20, 50] as const;
export type RecordPageSize = typeof RECORD_PAGE_SIZES[number];

export function pageBounds(total: number, size: RecordPageSize, requestedPage: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.max(0, Math.min(requestedPage, pages - 1));
  const start = page * size;
  return { page, pages, start, end: Math.min(total, start + size) };
}

function itemIdentity(item: unknown, index: number) {
  if (Array.isArray(item) && item.length) return itemIdentity(item[0], index);
  if (item && typeof item === "object") {
    const row = item as Record<string, unknown>;
    return String(row.id ?? row.sourceId ?? row.code ?? row.key ?? row.organisationId ?? row.learnerId ?? row.staffId ?? row.recordId ?? row.roleId ?? row.campusId ?? row.date ?? row.name ?? index);
  }
  return String(item);
}

/** Page the already authorised, filtered and ordered collection, never data retrieval or export. */
export function RecordPagination<T>({
  items, renderItem, renderPage, list = "block", columns = 1, defaultSize = 20, label = "Records", disabled = false, preserveDrafts = false,
}: {
  items: readonly T[] | null | undefined;
  renderItem?: (item: T, index: number, all: readonly T[]) => ReactNode;
  renderPage?: (page: readonly T[]) => ReactNode;
  list?: "block" | "list" | "table";
  columns?: number;
  defaultSize?: RecordPageSize;
  label?: string;
  disabled?: boolean;
  preserveDrafts?: boolean;
}) {
  const records = items ?? [];
  const identity = records.map(itemIdentity).join("\u001f");
  const [size, setSize] = useState<RecordPageSize>(defaultSize);
  const [selection, setSelection] = useState({ identity, page: 0, retained: [] as number[] });
  const [printing, setPrinting] = useState(false);
  const [anchor, setAnchor] = useState("");
  const bounds = pageBounds(records.length, size, selection.identity === identity ? selection.page : 0);
  const retained = preserveDrafts && selection.identity === identity ? selection.retained : [];
  function includeRange(previous: number[], start: number, end: number) {
    return [...new Set([...previous, ...Array.from({ length: end - start }, (_, offset) => start + offset)])];
  }
  // Reveal a matching record only from the already-scoped collection. Existing hash navigation
  // remains useful when the target is beyond the first page, including after a queue filter resets.
  const anchorIndex = anchor ? records.findIndex((row, index) => anchor.endsWith("-" + itemIdentity(row, index))) : -1;
  const shown = anchorIndex >= 0 ? pageBounds(records.length, size, Math.floor(anchorIndex / size)) : bounds;
  useEffect(() => {
    const hash = () => {
      const value = window.location.hash.slice(1);
      setAnchor(/^(work|verification|issue|decision|availability)-[0-9a-f-]{36}$/i.test(value) ? value : "");
    };
    hash();
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, []);
  useEffect(() => {
    if (!anchor || anchorIndex < 0) return;
    const frame = window.requestAnimationFrame(() => {
      if (focusKhposRecord("#" + anchor, document)) {
        setSelection(previous => ({ identity, page: shown.page, retained: preserveDrafts ? includeRange(previous.identity === identity ? previous.retained : [], bounds.start, bounds.end) : [] }));
        setAnchor("");
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [anchor, anchorIndex, bounds.start, bounds.end, identity, preserveDrafts, shown.page]);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => flushSync(() => setPrinting(false));
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  function go(page: number) {
    setAnchor("");
    setSelection(previous => ({ identity, page: pageBounds(records.length, size, page).page, retained: preserveDrafts ? includeRange(previous.identity === identity ? previous.retained : [], shown.start, shown.end) : [] }));
  }
  const controls = records.length > 10 && !printing && !disabled ? (
    <nav aria-label={label + " pagination"} className="col-span-full flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 print:hidden">
      <label className="flex items-center gap-2 font-bold whitespace-nowrap">
        Per page
        <select aria-label={label + " per page"} value={size} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-base text-slate-950" onChange={event => { setSize(Number(event.target.value) as RecordPageSize); setAnchor(""); setSelection(previous => ({ identity, page: 0, retained: preserveDrafts ? includeRange(previous.identity === identity ? previous.retained : [], shown.start, shown.end) : [] })); }}>
          {RECORD_PAGE_SIZES.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <span role="status" aria-live="polite">{shown.start + 1}–{shown.end} of {records.length}</span>
      <div className="flex gap-2">
        <button type="button" className="min-h-10 rounded-lg border border-slate-300 px-3 font-bold disabled:opacity-40" disabled={shown.page === 0} onClick={() => go(shown.page - 1)}>Previous</button>
        <button type="button" className="min-h-10 rounded-lg border border-slate-300 px-3 font-bold disabled:opacity-40" disabled={shown.page >= shown.pages - 1} onClick={() => go(shown.page + 1)}>Next</button>
      </div>
    </nav>
  ) : null;
  const start = printing || disabled ? 0 : shown.start, end = printing || disabled ? records.length : shown.end;
  return <>{controls && (list === "list" ? <li className="col-span-full list-none print:hidden">{controls}</li> : list === "table" ? <tr className="print:hidden"><td colSpan={columns}>{controls}</td></tr> : controls)}{renderPage ? renderPage(records.slice(start, end)) : records.map((item, index) => {
    const visible = index >= start && index < end;
    // A previously visited record stays mounted, preserving its row-local draft or
    // uncontrolled input. React hides its DOM and pauses its effects until revisited.
    if (!visible && !retained.includes(index)) return null;
    if (!preserveDrafts) return renderItem?.(item, index, records);
    return <Activity key={index + ":" + itemIdentity(item, index)} mode={visible ? "visible" : "hidden"}>{renderItem?.(item, index, records)}</Activity>;
  })}</>;
}
