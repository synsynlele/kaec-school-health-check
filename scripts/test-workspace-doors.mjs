import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
import { activeSchoolDoors, workspaceDoorMode, workspaceLaunchDestination } from "../src/lib/khpos/workspace-doors.ts";

import { getHqAuthenticator } from "../src/lib/khpos/hq-mfa-setup.ts";

const active = { organisationId: "school-a", partnerStatus: "active", membershipStatus: "active" };
const schools = [active, { ...active, organisationId: "school-b", membershipStatus: "suspended" }, { ...active, organisationId: "school-c", partnerStatus: "ended" }];
assert.deepEqual(activeSchoolDoors(schools), [active]);
assert.equal(workspaceDoorMode(true, 1), "both");
assert.equal(workspaceDoorMode(true, 0), "hq");
assert.equal(workspaceDoorMode(false, 2), "school");
assert.equal(workspaceDoorMode(false, 0), "none");
const account = read("src/app/api/account/route.ts", "utf8");
assert.match(account, /verifyKhposAccessToken\(token/);
assert.match(account, /\[getUserPartnerships\(user.id\), hasHqWorkspaceAccess\(user\)\]/);
assert.doesNotMatch(account, /getHqSnapshot|hq\.records/);
const entrance = read("src/components/khpos/KaecHqEntrance.tsx", "utf8");
assert.match(entrance, /<KaecHqMark \/>/);
assert.match(entrance, /<ConnectedSchools \/>/);
assert.match(entrance, /next=%2Fkhpos%2Fhq/);
const change = read("src/components/khpos/WorkspaceSwitchLink.tsx", "utf8");
assert.match(change, /=== "both"/);
assert.match(change, /if \(!allowed\) return null/);
assert.match(change, /window\.confirm/);
assert.doesNotMatch(change, /api\/khpos\/hq/);
console.log("Verified school-only, HQ-only, dual and no-access door fixtures; existing authentication and scoped HQ read.");

const schoolEntrance = read("src/app/khpos/page.tsx", "utf8");
const dedicatedHq = read("src/app/khpos/hq/entrance/page.tsx", "utf8");
assert.match(schoolEntrance, /href="\/khpos\/hq\/entrance"[^>]*>KAEC HQ entrance/);
assert.match(dedicatedHq, /return <KaecHqEntrance dedicated \/>/);
assert.doesNotMatch(dedicatedHq, /redirect\(|getSession|getHqSnapshot|KaecHqWorkspace/);
assert.match(read("src/components/khpos/HqSectionNavigation.tsx","utf8"), /pathname === "\/khpos\/hq\/entrance"\) return null/);
assert.match(entrance, /Continue to KAEC HQ/);
console.log("The branded HQ entrance is a distinct route for signed-in and signed-out users; the overview keeps its existing access gates.");

assert.equal(workspaceLaunchDestination(true, 1), "/account?choose=workspace");
assert.equal(workspaceLaunchDestination(true, 2), "/account?choose=workspace");
assert.equal(workspaceLaunchDestination(true, 0), "/khpos/hq");
for (const hasHq of [false, null, undefined]) {
  assert.equal(workspaceLaunchDestination(hasHq, 0), null);
  assert.equal(workspaceLaunchDestination(hasHq, 1), null);
}
const chooser = read("src/components/khpos/WorkspaceChooser.tsx", "utf8");
for (const label of ["Welcome back", "Where are you working today?", "School Operations", "KAEC HQ", "Sign out", "SchoolIllustration", "ConnectedSchools"]) assert.ok(chooser.includes(label), label);
assert.doesNotMatch(chooser, /Health Check|Explore KHP-OS|Your assessments/);
assert.match(chooser, /md:grid-cols-2/);
assert.match(read("src/components/account/AccountAccess.tsx", "utf8"), /doorMode === "both" && !showAccount/);
console.log("Launch routing and focused workspace chooser checks passed.");

const launch = read("src/components/khpos/WorkspaceLaunch.tsx", "utf8");
assert.match(schoolEntrance, /<WorkspaceLaunch>\s*<main/);
assert.match(launch, /useState\(false\)/);
assert.match(launch, /<LoadingScreen \/>/);
assert.ok(launch.includes('display: showSchool ? "contents" : "none"'));
assert.match(launch, /setTimeout\(finishAtSchool, 8000\)/);
assert.match(launch, /<noscript>/);
console.log("The server-rendered launch hides the public entrance until routing resolves, with a bounded and script-free fallback.");

const original = "KAEC HQ Corporate Access";
const pendingMfa = { id: "pending", factor_type: "totp", status: "unverified", friendly_name: original };
const verifiedMfa = { ...pendingMfa, id: "verified", status: "verified", friendly_name: original + " (2)" };
assert.deepEqual(getHqAuthenticator([]), { verified: undefined, unfinished: undefined, setupName: original });
assert.deepEqual(getHqAuthenticator([pendingMfa]), { verified: undefined, unfinished: pendingMfa, setupName: original + " (2)" });
assert.equal(getHqAuthenticator([pendingMfa, verifiedMfa]).verified, verifiedMfa);
assert.equal(getHqAuthenticator([pendingMfa, verifiedMfa]).setupName, original + " (3)");
assert.equal(getHqAuthenticator([{ ...pendingMfa, factor_type: "phone" }]).unfinished, undefined);
const hqView = read("src/components/khpos/KaecHqWorkspace.tsx", "utf8");
assert.match(hqView, /if \(verified\) \{/);
assert.match(hqView, /unfinished && !restart/);
assert.match(hqView, /setUpMfa\(true\)/);
assert.match(hqView, /challengeAndVerify\(/);
assert.doesNotMatch(hqView, /\.unenroll\(/);
console.log("HQ MFA respects existing verified factors and gives unfinished setups a non-destructive retry.");
