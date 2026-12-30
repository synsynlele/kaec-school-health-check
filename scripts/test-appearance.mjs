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
