import assert from "node:assert/strict";
import fs from "node:fs";
const read=path=>fs.readFileSync(path,"utf8");
const root="src/components/khpos/";
const desk=read(root+"NetworkGovernanceDesk.tsx");
const css=read("src/app/globals.css");
assert.match(desk,/<main className="khpos-network-workspace[^"]*w-full min-w-0/);
assert.doesNotMatch(desk,/<main className="[^"]*max-w-5xl/);
assert.match(desk,/aria-label="Network workspace" className="khpos-network-tabs/);
for(const component of ["NetworkIntelligence","NetworkCampusOversight","NetworkPartnerOversight","CampusLaunchCentre","CampusReportStandard","NetworkOperationalIndicators"]){
 const source=read(root+component+".tsx");
 assert.match(source,/<section className="khpos-network-panel khpos-interface-card/,component+" uses a responsive panel");
 assert.match(source,/khpos-network-(?:card|metric|kpi)-grid/,component+" adapts content to panel width");
}
assert.match(css,/\.khpos-network-workspace\s*\{[^}]*max-width: none;[^}]*container: network-workspace \/ inline-size;/);
assert.match(css,/\.khpos-network-panel\s*\{[^}]*container: network-panel \/ inline-size;/);
assert.match(css,/@container network-workspace \(min-width: 42rem\)[\s\S]*?repeat\(3, minmax\(0, 1fr\)\)/);
assert.match(css,/@container network-workspace \(min-width: 65rem\)[\s\S]*?repeat\(6, minmax\(0, 1fr\)\)/);
assert.match(css,/@container network-panel \(min-width: 36rem\)/);
assert.match(css,/@container network-panel \(min-width: 55rem\)/);
assert.match(css,/overflow-wrap: anywhere;/);
assert.match(css,/font-size: max\(16px, 1em\);/);
console.log("Network responsive layout: full-width workspace, adaptive tabs, scoped panels and safe field constraints present.");
