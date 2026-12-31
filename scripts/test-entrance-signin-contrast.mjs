import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const khpos=fs.readFileSync("src/app/khpos/page.tsx","utf8");
const landing=fs.readFileSync("src/components/landing/ProductLanding.tsx","utf8");
function hexToLinear(s){
  const hex=s.replace("#","");
  const rgb=[0,2,4].map(x=>parseInt(hex.slice(x,x+2),16)/255);
  return rgb.map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
}
function brightness(hex){
  const [r,g,b]=hexToLinear(hex);
  return r*0.2126+g*0.7152+b*0.0722;
}
function contrast(a,b){
  const x=brightness(a),y=brightness(b);
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
}
assert(contrast("#a7f3d0","#102233")>=7,"KHP-OS sign-in card must have AAA text contrast");
assert(contrast("#ffffff","#102233")>=7,"School icon must contrast with its stable background in both themes");
assert.match(khpos,/<Building2 aria-hidden="true" className="size-10 shrink-0 rounded-xl p-2" style=\{\{ backgroundColor: "#ffffff", color: "#102233" \}\} \/>/,"The school icon must not inherit a theme-remapped surface");
assert(contrast("#0f172a","#ffffff")>=7,"Landing sign-in button must have AAA text contrast");
assert.match(khpos,/href="\/account"[\s\S]*?aria-label="Sign in to your school/);
assert.match(khpos,/style=\{\{ backgroundColor: "#a7f3d0", color: "#102233" \}\}/);
assert.match(khpos,/min-h-40/);
assert.match(khpos,/text-xl font-black leading-snug">Sign in to your school/);
assert.match(khpos,/Continue to sign in/);
assert(!khpos.includes("from-mint-200 to-mint-400"),"Never rely on a gradient for a sign-in card's only visible fill");
assert.match(landing,/<Link href="\/account" aria-label="Sign in to your school" className="inline-flex/);
assert.match(landing,/className=\{schoolSignIn\} style=\{\{ backgroundColor: "#0f172a", color: "#ffffff" \}\}/);
assert.match(landing,/href="\/khpos" className="font-bold text-brand-700/,"Incoming Custodians must still find the KHP-OS invitation entrance");
for(const path of ["src/app/khpos/page.tsx","src/components/landing/ProductLanding.tsx"]){
  const ast=ts.createSourceFile(path,fs.readFileSync(path,"utf8"),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  assert.equal(ast.parseDiagnostics.length,0,path+" syntax");
}
console.log("Sign-in mobile visibility passed: solid native color fallback, AAA contrast, prominent labels, mobile touch targets and preserved routes.");

/* Responsive entrance: layout must use the same full-width grid for the
   public entry cards and supporting panels, without clipping short screens. */
assert.match(khpos,/minHeight: "100dvh"/);
for (const side of ["top", "bottom", "left", "right"]) {
  assert.ok(khpos.includes("safe-area-inset-" + side), "Respect " + side + " safe area");
}
assert.match(khpos,/mx-auto flex w-full max-w-7xl flex-1 flex-col/);
assert.equal((khpos.match(/grid w-full grid-cols-1 gap-3 sm:grid-cols-2/g) ?? []).length, 2,
  "Both card grids must stack on small phones and share the same full desktop width");
assert.match(khpos,/min-h-11 w-full items-center justify-between/);
assert.match(khpos,/md:grid-cols-\[minmax\(0,1fr\)_minmax\(0,0\.65fr\)\]/);
assert.match(khpos,/<CustodianInvitationDisclosure \/>/);
assert.match(fs.readFileSync("src/components/khpos/CustodianInvitationDisclosure.tsx","utf8"), /opened && .*<CustodianSuccessionPanel scope="candidate"/);
for (const route of ["/account", "/assessment", "/khpos/hq", "/khpos/admin", "/khpos/admin/partnerships", "/khpos/portfolio", "/privacy", "/terms", "/delete-account", "/contact"]) {
  assert.ok(khpos.includes('href="' + route + '"'), "Preserve entrance route " + route);
}
assert.ok(!/overflow-hidden|h-screen\b/.test(khpos.replaceAll("min-h-screen", "")), "Allow natural vertical scrolling, including expanded panels");
console.log("Entrance responsive layout contract passed: full-width grids, safe areas, dynamic height, mobile stacking and original access routes.");
