import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";

const script = fs.readFileSync("src/lib/appearance.ts","utf8").match(/appearanceBootScript = `([\s\S]*?)`;/)[1];
function boot({saved, dark, blocked = false}) {
  const dataset = {}, listeners = {}, storage = {};
  let mediaListener;
  const media = {matches: dark, addEventListener(name, fn) { assert.equal(name, "change"); mediaListener = fn; }};
  const context = {
    document: {documentElement: {dataset}},
    matchMedia: () => media,
    localStorage: {getItem() {if (blocked) throw Error("blocked"); return saved;}},
    window: {addEventListener(name, fn) {listeners[name] = fn;}, dispatchEvent(event) {storage[event.type] = true;}},
    Event: class {constructor(type) {this.type = type;}},
  };
  vm.runInNewContext(script, context);
  return {dataset, storage, changeSystem(dark) {media.matches = dark; mediaListener();}, storageChange(value) {listeners.storage({key:"khpos-appearance", newValue:value});}};
}
for (const [saved, dark, theme] of [["dark",false,"dark"],["light",true,"light"],[null,true,"dark"],["invalid",false,"light"]]) {
  assert.equal(boot({saved,dark}).dataset.theme,theme);
}
const system = boot({saved:"system",dark:false,blocked:true});
system.changeSystem(true);
assert.equal(system.dataset.theme,"dark");
system.storageChange("light");
assert.equal(system.dataset.theme,"light");
assert.equal(system.storage["khpos:appearance"],true);
system.changeSystem(true);
assert.equal(system.dataset.theme,"light");
system.storageChange(null);
assert.equal(system.dataset.theme,"dark");
const css=fs.readFileSync("src/app/globals.css","utf8");
assert.match(css, /@media screen \{\s*html\[data-theme="dark"\]/);
assert.match(css, /@media print \{ \.khpos-appearance, \.khpos-appearance-footer \{ display: none !important; \} \}/);
console.log("Appearance: default, preference restore, storage restrictions, cross-tab events, system changes, screen-only and print rules passed.");

// Contrast pairs rather than independent fill/text recoloring: the workspace
// chooser and status badges use bright emerald and amber backgrounds in both modes.
assert.ok(css.includes(".bg-emerald-200,.bg-emerald-300") && css.includes(".text-emerald-950,.text-emerald-900"));
assert.ok(css.includes(".bg-slate-100,.bg-slate-100\\/70"), "Section navigation translucent tray is darkened");
assert.ok(css.includes(".bg-white\\/85,.bg-white\\/95"), "Scrolled public header/menu surfaces are darkened");
assert.ok(css.includes(".bg-mint-400"), "Bright primary action keeps dark ink");
assert.match(css, /\.text-mint-800\) \{ color: #064e3b; \}/);
console.log("Bright action and translucent navigation pair contracts passed.");


// Regression coverage for real workspace combinations that were missed by
// the initial theme. Compact labels and muted copy need 4.5:1, not only icons.
for(const token of ["text-brand-900/80","text-emerald-900/80","text-amber-900/80","text-violet-900/80","text-mint-900/80","text-fuchsia-700","text-zinc-600","bg-mint-800","bg-amber-600","bg-rose-500"]) {
  assert.ok(css.includes("." + token.replaceAll("/", "\\/")), "Missing screen contrast class: " + token);
}
function luminance(hex) {
  return hex.match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
}
const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
for(const [fg,bg] of [
  ["bfdbfe","172e50"],["a7f3d0","16382f"],["fde68a","392e1b"],["f5d0fe","312849"],["cbd5e1","172235"],["fecaca","411f29"],
  ["b5c3d6","334155"],["ffffff","047857"],["ffffff","92400e"],["ffffff","be123c"],["ffffff","9a3412"],["ffffff","b91c1c"],["ffffff","0369a1"],["ffffff","065f46"],
  ["102233","a7f3d0"],["064e3b","d1fae5"],["475569","f8fafc"],["475569","ffffff"],["cbd5e1","0b1025"]
]) assert.ok(contrast(fg,bg)>=4.5, "Unreadable pair: "+fg+"/"+bg);
assert.match(css,/khpos-radar-chart text \{ fill: var\(--appearance-muted\); \}/);
assert.match(css,/khpos-score-gauge \[data-rating-band="critical"\]/);
console.log("Screen contrast: status variants, contextual muted text, report labels and chart contrast passed.");
