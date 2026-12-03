export type LocationCapture = {
  status: "captured" | "denied" | "unavailable" | "timeout" | "unsupported";
  latitude?: number; longitude?: number; accuracy?: number; capturedAt?: string;
  reason?: string;
};
export type AttendanceLocation = {
  status: string; receivedAt: string; capturedAt?: string;
  latitude?: number; longitude?: number; accuracy?: number;
  distance?: number; radius?: number; reason?: string;
  campus?: { latitude: number; longitude: number; radius: number; updatedAt: string };
};
export type CampusLocation = {
  id: string; name: string; canManage: boolean;
  location: null | { latitude: number; longitude: number; radius: number; updatedAt: string };
};
export const LOCATION_LABELS: Record<string, string> = {
  within_boundary: "Within campus boundary", outside_boundary: "Outside campus boundary — review",
  boundary_uncertain: "Near boundary — review accuracy", poor_accuracy: "Low location accuracy — review",
  campus_unset: "Campus boundary not configured", stale: "Location too old — review",
  denied: "Location permission declined", unavailable: "Location unavailable",
  timeout: "Location request timed out", unsupported: "Location unsupported",
  not_recorded: "No location evidence recorded",
};
export function needsLocationReview(location: AttendanceLocation | null | undefined) {
  return !!location && location.status !== "within_boundary";
}

/** Short, foreground-only acquisition. Retry a weak fix, keep the freshest most accurate measurement. */
export async function captureAttendanceLocation({ timeoutMs = 12000 }: { timeoutMs?: number } = {}): Promise<LocationCapture> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return {status:"unsupported"};
  const budget=Math.max(1000,Math.min(30000,timeoutMs));
  const deadline=Date.now()+budget;
  function read(timeout:number):Promise<LocationCapture>{
    return new Promise(resolve=>{
      let finished=false;
      const finish=(value:LocationCapture)=>{if(finished)return;finished=true;clearTimeout(timer);resolve(value);};
      const timer=setTimeout(()=>finish({status:"timeout"}),timeout);
      try {
        navigator.geolocation.getCurrentPosition(p=>finish({
          status:"captured",latitude:p.coords.latitude,longitude:p.coords.longitude,
          accuracy:p.coords.accuracy,capturedAt:new Date(p.timestamp).toISOString(),
        }),e=>finish({status:e.code===1?"denied":e.code===3?"timeout":"unavailable"}),
        {enableHighAccuracy:true,maximumAge:0,timeout});
      } catch {finish({status:"unavailable"});}
    });
  }
  const fresh=(value:LocationCapture)=>value.status==="captured"&&Boolean(value.capturedAt)&&Math.abs(Date.now()-Date.parse(value.capturedAt!))<=60000;
  let best=await read(budget);
  if(best.status!=="captured")return best;
  for(let attempt=0;attempt<2&&Date.now()+1000<deadline;attempt++){
    if(fresh(best)&&(best.accuracy??Infinity)<=25)break;
    const next=await read(Math.max(1000,deadline-Date.now()));
    if(next.status==="captured"&&((fresh(next)&&!fresh(best))||(fresh(next)===fresh(best)&&(next.accuracy??Infinity)<=(best.accuracy??Infinity))))best=next;
    if(next.status==="denied")break;
  }
  return best;
}

export function locationCaptureHelp(status: LocationCapture["status"]) {
  switch (status) {
    case "denied": return "Location permission was blocked. Enable location for KHP-OS or Chrome in your phone settings and allow it for www.kshc.name.ng, then retry. You can also enter the campus coordinates manually.";
    case "timeout": return "The phone took too long to find its position. Turn on Location and precise location, move near a window or outdoors, then retry. You can also enter the campus coordinates manually.";
    case "unsupported": return "This browser cannot provide location. Open KHP-OS in an up-to-date browser or enter the campus coordinates manually.";
    default: return "The phone could not find its position. Check that Location is on and precise location is allowed, then retry outdoors or enter the campus coordinates manually.";
  }
}
