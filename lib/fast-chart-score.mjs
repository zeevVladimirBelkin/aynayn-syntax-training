// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import {positionsFromText} from './features-v2.mjs';

const fields=['number','gender','person','aspect','voice','form','definite','state','expectedCase'];
const agreement=['number','gender','person','definite'];
const empty=Object.freeze({});

// Share immutable morphology and edge tables across sentences, while
// caching full subtree contributions only for the current input.
export function createFastChartScorer(weights,{maxEdges=100000}={}){
 const w=k=>weights[k]??0;
 const morphs=new Map(),byFeatures=new WeakMap(),edgeCache=new Map();
 let nextId=0;
 function morph(n){
  const p=n.partOfSpeech,f=n.features??empty;
  let known=byFeatures.get(f);
  if(!known){known=new Map();byFeatures.set(f,known);}
  if(known.has(p))return known.get(p);
  const key=JSON.stringify([p,...fields.map(k=>f[k]===undefined?[]:[f[k]])]);
  let m=morphs.get(key);
  if(!m){
   let base=w('pos:'+p);
   for(const k of fields)if(f[k]!==undefined&&f[k]!==null)base+=w('node:'+p+':'+k+'='+f[k]);
   m={id:nextId++,p,f:Object.fromEntries(fields.filter(k=>f[k]!==undefined).map(k=>[k,f[k]])),base,root:w('root:'+p),
    degree:Array.from({length:4},(_,i)=>w('degree:'+p+':'+i)),
    span:Array.from({length:7},(_,i)=>w('v2:span:'+p+':'+i)),
    valency:new Map(),chain:new Map()};
   morphs.set(key,m);
  }
  known.set(p,m);return m;
 }
 function valency(m,roles){
  if(!roles.length)return 0;
  const k=roles.slice().sort().join('+');
  if(!m.valency.has(k))m.valency.set(k,w('v2:valency:'+m.p+':'+k));
  return m.valency.get(k);
 }
 function edge(m,d,role,left,dist,same){
  const key=m.id+':'+d.id+':'+role+':'+Number(left)+':'+dist+':'+Number(same);
  if(edgeCache.has(key))return edgeCache.get(key);
  const p=m.p,q=d.p,f=m.f,g=d.f,dir=left?'L':'R',bin=Math.min(dist,4);
  let s=w('role:'+role)+w('role-pos:'+role+':'+p+':'+q)+w('dir:'+role+':'+(left?'left':'right'));
  s+=w('distance:'+role)*Math.log1p(dist)+w('distance-bin:'+role+':'+bin);
  if(g.expectedCase)s+=w('role-case:'+role+':'+g.expectedCase);
  for(const k of agreement)if(f[k]!==undefined&&g[k]!==undefined&&f[k]!==null&&g[k]!==null)s+=w('agree:'+role+':'+k+':'+(f[k]===g[k]?'yes':'no'));
  if(f.voice)s+=w('head-voice:'+role+':'+f.voice);
  if(f.aspect)s+=w('head-aspect:'+role+':'+f.aspect);
  if(f.number==='plural'&&g.number==='singular'&&g.gender==='feminine')s+=w('plural-fem-sg:'+role);
  s+=w('v2:edge:'+role+':'+p+':'+q+':'+dir)+w('v2:dist:'+role+':'+dir+':'+bin)+w('v2:dist-pos:'+role+':'+p+':'+q+':'+bin);
  if(same)s+=w('v2:clitic:'+role+':'+p+':'+q);
  if(f.number&&g.number)s+=w('v2:number:'+role+':'+f.number+':'+g.number);
  if(f.definite!==undefined&&g.definite!==undefined)s+=w('v2:definite:'+role+':'+f.definite+':'+g.definite);
  if(f.state&&g.state)s+=w('v2:state:'+role+':'+f.state+':'+g.state);
  if(g.expectedCase&&f.expectedCase)s+=w('v2:cases:'+role+':'+f.expectedCase+':'+g.expectedCase);
  if(edgeCache.size>=maxEdges)edgeCache.clear();
  edgeCache.set(key,s);return s;
 }
 const depSpan=new Map();
 function spans(role){let a=depSpan.get(role);if(!a){a=Array.from({length:6},(_,i)=>w('v2:dependent-span:'+role+':'+i));depSpan.set(role,a);}return a;}
 function chain(m,role,roles){
  if(!roles.length)return 0;
  const k=role+':'+roles.join('+');
  if(!m.chain.has(k))m.chain.set(k,roles.reduce((s,r)=>s+w('v2:chain:'+role+':'+m.p+':'+r),0));
  return m.chain.get(k);
 }
 return text=>{
  const positions=positionsFromText(text),cache=new WeakMap(),at=new Int32Array(text.length).fill(-1);
  for(let i=0;i<positions.length;i++)at.fill(i,positions[i].start,positions[i].end);
  const idx=n=>at[n.start]??-1;
  function visit(n){
   const cached=cache.get(n);if(cached)return cached;
   const m=morph(n),i=idx(n),roles=n.dependents.map(e=>e.role);
   let lo=i,hi=i,s=m.base+m.degree[Math.min(3,roles.length)]+valency(m,roles);
   for(const {role,node:d} of n.dependents){
    const a=visit(d),j=idx(d),left=d.start<n.start,dist=i>=0&&j>=0?Math.abs(i-j):Number(n.start!==d.start);
    s+=edge(m,a.m,role,left,dist,i===j&&i>=0)+a.s+chain(a.m,role,a.roles);
    if(a.lo>=0)lo=lo<0?a.lo:Math.min(lo,a.lo);
    if(a.hi>=0)hi=Math.max(hi,a.hi);
    if(a.lo>=0&&a.hi>=0)s+=spans(role)[Math.min(5,a.hi-a.lo+1)];
   }
   if(lo>=0&&hi>=0)s+=m.span[Math.min(6,hi-lo+1)];
   const result={s,lo,hi,m,roles};cache.set(n,result);return result;
  }
  return node=>{const a=visit(node);return a.s+a.m.root;};
 };
}
