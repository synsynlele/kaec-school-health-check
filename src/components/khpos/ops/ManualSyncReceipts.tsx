"use client";
import { RecordPagination } from "@/components/khpos/RecordPagination";
import { type ManualSyncRun, manualSyncFinished } from "./manual-sync-client";
const label:Record<ManualSyncRun["status"],string>={pending:"Not started",partial:"Partly completed",interrupted:"Interrupted",complete:"Completed",review:"Finished — review needed",stopped:"Stopped — saved imports kept"};
const cause:Record<string,string>={source_unavailable:"KSI could not be reached. Resume after checking the connection.",source_denied:"KSI sharing denied the request. Check sharing before resuming.",destination_failed:"KHP-OS could not confirm the next batch. Resume to check the saved receipt."};
export function ManualSyncReceipts({runs,busy,onRefresh,onResume,onStop,describe}:{runs:ManualSyncRun[];busy:boolean;onRefresh:()=>void;onResume:(run:ManualSyncRun)=>void;onStop:(run:ManualSyncRun)=>void;describe?:(run:ManualSyncRun)=>string}) {
 return <section className="space-y-2 rounded-lg border p-3" aria-label="Saved manual sync runs">
  <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">Saved sync runs</strong><button type="button" className="min-h-11 rounded-lg border px-3 text-sm" disabled={busy} onClick={onRefresh}>Check saved runs</button></div>
  {!runs.length&&<p className="text-xs text-slate-600">Check saved runs to recover work after leaving this screen or losing a connection. No automatic sync.</p>}
  {<RecordPagination items={runs} renderItem={r=><div key={r.id} className="rounded-lg bg-slate-50 p-2 text-sm space-y-1">
   <p className="font-semibold" role="status">{label[r.status]} · {r.synced} synced · {r.review} to review</p>
   {describe&&<p className="text-xs text-slate-700">{describe(r)}</p>}
   <p className="text-xs text-slate-600">{new Date(r.updatedAt).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} · {r.step} saved steps {r.kind==="family"?`of ${r.selectionCount}`:""}</p>
   {r.failure&&<p className="text-xs text-amber-800">{cause[r.failure]}</p>}
   {r.reviewIds.length>0&&<details className="text-xs"><summary>Source references needing review (up to 50)</summary><ul>{r.reviewIds.map(ref=><li className="break-all" key={ref}>{ref}</li>)}</ul></details>}
   {!manualSyncFinished(r)&&<div className="flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded-lg border px-3 text-sm" disabled={busy} onClick={()=>onResume(r)}>Resume this saved run</button><button type="button" className="min-h-11 rounded-lg border px-3 text-sm" disabled={busy} onClick={()=>{if(window.confirm("Stop this run? Already imported records and the receipt will be kept."))onStop(r);}}>Stop run</button></div>}
  </div>} />}
 </section>;
}
