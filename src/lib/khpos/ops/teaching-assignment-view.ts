import type { KhposOpsAcademicDeliveryWorkspace, KhposOpsAcademicStream, KhposOpsAcademicTerm } from "./academic-delivery";
export function defaultTeachingTerm(terms: KhposOpsAcademicTerm[],streams: KhposOpsAcademicStream[]) {
 const visible=terms.filter(term=>!["archived","removed","cancelled"].includes(term.status));
 const ordered=[...visible].sort((a,b)=>a.startDate.localeCompare(b.startDate)||a.id.localeCompare(b.id));
 return ordered.find(t=>t.status==="active"&&streams.some(s=>s.termId===t.id))?.id
  ?? ordered.find(t=>t.status==="active")?.id
  ?? ordered.find(t=>t.status==="draft"&&streams.some(s=>s.termId===t.id))?.id
  ?? ordered.find(t=>t.status==="draft")?.id
  ?? ordered.at(-1)?.id ?? "";
}
export function teachingAssignmentLabel(stream: KhposOpsAcademicStream,term?: KhposOpsAcademicTerm) {
 if (["closed","cancelled","archived","removed"].includes(stream.status)||!term||!["draft","active"].includes(term.status)) return "Historical";
 if (stream.activePeriodCount===0) return "No timetable periods";
 if (stream.status==="draft"&&!stream.schedulePrepared) return stream.scheduleManaged?"Review assignment":"Needs preparation";
 if (stream.activePeriodCount===undefined) return "Check timetable";
 return "Timetable ready";
}
export function teachingTermRows(workspace: Pick<KhposOpsAcademicDeliveryWorkspace,"streams">,termId:string,showArchived:boolean) {
 return workspace.streams.filter(s=>s.termId===termId&&(showArchived||!["archived","removed","cancelled"].includes(s.status)))
 .sort((a,b)=>a.classLabel.localeCompare(b.classLabel,undefined,{numeric:true})||(a.sectionLabel??"").localeCompare(b.sectionLabel??"",undefined,{numeric:true})||a.subjectLabel.localeCompare(b.subjectLabel)||a.teacherDisplay.localeCompare(b.teacherDisplay)||a.id.localeCompare(b.id));
}
