import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import React from "react";
import * as jsx from "react/jsx-runtime";

const path = "src/components/khpos/RecordPagination.tsx";
const source = fs.readFileSync(path,"utf8");
const compiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const fixture={exports:{}};
const callbacks={},frames=[],states=[],effectDeps=[];
let cursor=0,focusCalls=[];
const win={location:{hash:""},addEventListener:(name,fn)=>{callbacks[name]=fn},removeEventListener:name=>{delete callbacks[name]},requestAnimationFrame:fn=>{frames.push(fn);return frames.length},cancelAnimationFrame:()=>{}};
const react={
 Activity:React.Activity,
 useState:init=>{const k=cursor++;if(!(k in states))states[k]=typeof init==="function"?init():init;return [states[k],value=>{states[k]=typeof value==="function"?value(states[k]):value}]},
 useEffect:(fn,deps)=>{const k=cursor++;if(!effectDeps[k]||deps.some((value,i)=>value!==effectDeps[k][i])){effectDeps[k]=deps;fn();}}
};
new Function("require","module","exports","window","document",compiled)(
 name=>name==="react"?react:name==="react-dom"?{flushSync:fn=>fn()}:name==="react/jsx-runtime"?jsx:name.includes("record-links")?{focusKhposRecord:(hash)=>{focusCalls.push(hash);return true}}:assert.fail(name),
 fixture,fixture.exports,win,{});
const {RecordPagination,pageBounds}=fixture.exports;
assert.deepEqual(pageBounds(77,20,999),{page:3,pages:4,start:60,end:77});
assert.deepEqual(pageBounds(0,20,2),{page:0,pages:1,start:0,end:0});
const all=Array.from({length:77},(_,index)=>({id:"00000000-0000-4000-8000-"+String(index+1).padStart(12,"0"),name:"Record "+(index+1)}));
const selected=new Set();
const renderItem=(record,index,collection)=>React.createElement("article",{key:record.id,id:"work-"+record.id,"data-index":index,"data-count":collection.length},
 React.createElement("input",{type:"checkbox",checked:selected.has(record.id),onChange:event=>{if(event.target.checked)selected.add(record.id);else selected.delete(record.id)}}),
 React.createElement("button",{type:"button",onClick:()=>focusCalls.push("edit:"+record.id)},"Edit"),record.name);
function tree(node,includeHidden=false){
 if(!node||typeof node!=="object")return [];
 if(Array.isArray(node))return node.flatMap(value=>tree(value,includeHidden));
 if(node.type===React.Activity&&node.props.mode==="hidden"&&!includeHidden)return [];
 return [node,...tree(node.props?.children,includeHidden)];
}
let lastRender;
function render(items=all,extra={}) {
 cursor=0;
 const result=RecordPagination({items,renderItem,preserveDrafts:true,...extra});
 lastRender=result;
 return tree(result);
}
function records(nodes){return nodes.filter(node=>node.type==="article")}
function button(nodes,label){return nodes.find(node=>node.type==="button"&&node.props.children===label)}
function assertPage(nodes,first,last,count=77){const rows=records(nodes);assert.equal(rows.length,last-first+1);assert.equal(rows[0].props["data-index"],first-1);assert.equal(rows.at(-1).props["data-index"],last-1);assert(rows.every(r=>r.props["data-count"]===count));}
let nodes=render();
assertPage(nodes,1,20);assert(button(nodes,"Previous").props.disabled);assert(!button(nodes,"Next").props.disabled);
nodes.find(n=>n.type==="input").props.onChange({target:{checked:true}});
button(nodes,"Next").props.onClick();nodes=render();assertPage(nodes,21,40);
const hidden=tree(lastRender,true).filter(n=>n.type===React.Activity&&n.props.mode==="hidden");
assert.equal(hidden.length,20,"visited page stays mounted to preserve row-local drafts");
assert(hidden.some(n=>n.key.endsWith(all[0].id)));
assert.equal(tree(lastRender,true).filter(n=>n.type===React.Activity).length,40,"unvisited pages are not mounted");
const readOnly=render(all,{preserveDrafts:false});assertPage(readOnly,21,40);assert.equal(records(tree(lastRender,true)).length,20);nodes=render();
nodes.filter(n=>n.type==="input").at(-1).props.onChange({target:{checked:true}});
assert.equal(selected.size,2);
button(nodes,"Previous").props.onClick();nodes=render();assert(nodes.find(n=>n.type==="input").props.checked);
button(nodes,"Next").props.onClick();nodes=render();assert(nodes.filter(n=>n.type==="input").at(-1).props.checked);
nodes.find(n=>n.type==="select").props.onChange({target:{value:"10"}});nodes=render();assertPage(nodes,1,10);
nodes.find(n=>n.type==="select").props.onChange({target:{value:"50"}});nodes=render();assertPage(nodes,1,50);
button(nodes,"Next").props.onClick();nodes=render();assertPage(nodes,51,77);assert(button(nodes,"Next").props.disabled);
// Search and sort precede pagination; shrinking or re-ordering the result resets to a valid first page.
const filtered=all.filter((_,i)=>i%2===0).reverse();nodes=render(filtered);assertPage(nodes,1,39,39);assert.equal(records(nodes)[0].props.id,"work-"+all.at(-1).id);
nodes=render(all);
win.location.hash="#work-"+all[70].id;callbacks.hashchange();
nodes=render();assertPage(nodes,51,77);assert(records(nodes).some(row=>row.props.id===win.location.hash.slice(1)));
for(const frame of frames.splice(0))frame();nodes=render();assert(focusCalls.includes(win.location.hash));
button(nodes,"Edit").props.onClick();assert(focusCalls.at(-1).startsWith("edit:"));
// Printing expands every authorised record (without resetting the page or selection).
callbacks.beforeprint();nodes=render();assertPage(nodes,1,77);assert(!nodes.some(n=>n.type==="nav"));
callbacks.afterprint();nodes=render();assertPage(nodes,51,77);assert.equal(selected.size,2);
nodes=render(all,{disabled:true});assertPage(nodes,1,77);assert(!nodes.some(n=>n.type==="nav"));
const pageOnly=render(all,{renderPage:page=>React.createElement("div",{"data-page":page.length})});
assert.equal(pageOnly.find(n=>n.props?.["data-page"]).props["data-page"],27);
assert.match(source,/return <Activity key=.*mode=\{visible \? "visible" : "hidden"\}/);
const read=f=>fs.readFileSync("src/components/khpos/"+f,"utf8");
for(const name of ["TeachingAssignmentRollover","TimetableRollover"]){
 const file=read("ops/"+name+".tsx");
 assert.match(file,/<RecordPagination [^>]*items=\{preview.rows\}/);
 assert.match(file,/checked=\{selected.includes\(/);
 assert.match(file,/selected.length/);
 assert.match(file,/(?:ids|periodIds):\s*\[\.\.\.selected\]/);
 assert.match(file,/setSelected\(ready.slice\(0,25\).map/);
}
const finance=read("finance/FinanceOperations.tsx");
assert.match(finance,/allPages\(offset=>call<Row\[\]>\("ledger","schedules",\{period,offset\}\)/);
assert.match(finance,/const allOnPage=visible.length>0 && remainingOnPage===0/);
assert.match(finance,/selected.length\+remainingOnPage>50/);
assert.match(read("finance/FinanceLearners.tsx"),/allPages\(offset => call<Row\[\]>\("register","learners",\{ \.\.\.criteria,offset \}\)\)/);
assert.match(read("ops/WeeklyTimetableTable.tsx"),/rows.map\(/);
assert.match(read("ops/TodayAttendanceCard.tsx"),/classSteps.map\(/);
console.log("Record pagination: bounded navigation, 10/20/50, filter/order reset, index/selection, deep links/edit, print all, and original batching/export/grid contracts.");
