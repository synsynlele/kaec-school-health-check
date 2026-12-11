type SchoolAccess = { organisationId: string; partnerStatus: string; membershipStatus: string };

export function activeSchoolDoors<T extends SchoolAccess>(schools: readonly T[]) {
  return schools.filter(school => school.partnerStatus === "active" && school.membershipStatus === "active");
}

export function workspaceDoorMode(hasHq: boolean, schoolCount: number) {
  if (hasHq && schoolCount > 0) return "both";
  if (hasHq) return "hq";
  return schoolCount > 0 ? "school" : "none";
}

// Launch routing is a convenience only; destination pages still enforce roles.
export function workspaceLaunchDestination(hqAvailable: boolean | null | undefined, schoolCount: number) {
  if (hqAvailable !== true) return null;
  return schoolCount > 0 ? "/account?choose=workspace" : "/khpos/hq";
}
