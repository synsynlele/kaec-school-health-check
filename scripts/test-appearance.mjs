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
