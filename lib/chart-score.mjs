// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import {positionsFromText} from './features-v2.mjs';
// Equivalent to dot(weights, featuresV2(tree, 0, positions)).
// Cache the context-independent subtree contribution; incoming edge role
// affects only the chain features at its root. Nodes are immutable.
export function chartScorer(weights,text){
 const positions=positionsFromText(text),cache=new WeakMap(),at=new Map();
 for(let i=0;i<positions.length;i++)for(let j=positions[i].start;j<positions[i].end;j++)at.set(j,i);
 const w=k=>weights[k]??0,idx=n=>at.get(n.start)??-1;
 function visit(n){
  const cached=cache.get(n);if(cached)return cached;
  const p=n.partOfSpeech,f=n.features??{},i=idx(n);
  let lo=i,hi=i,s=w('pos:'+p)+w('degree:'+p+':'+Math.min(3,n.dependents.length));
  for(const k of ['number','gender','person','aspect','voice','form','definite','state','expectedCase'])
   if(f[k]!==undefined&&f[k]!==null)s+=w('node:'+p+':'+k+'='+f[k]);
  const roles=n.dependents.map(e=>e.role).sort();
  if(roles.length)s+=w('v2:valency:'+p+':'+roles.join('+'));
  for(const {role,node:d} of n.dependents){
   const q=d.partOfSpeech,g=d.features??{},j=idx(d),left=d.start<n.start;
   const dist=i>=0&&j>=0?Math.abs(i-j):Number(n.start!==d.start);
   const bin=Math.min(dist,4),dir=left?'L':'R';
   s+=w('role:'+role)+w('role-pos:'+role+':'+p+':'+q)+w('dir:'+role+':'+(left?'left':'right'));
   s+=w('distance:'+role)*Math.log1p(dist)+w('distance-bin:'+role+':'+bin);
   if(g.expectedCase)s+=w('role-case:'+role+':'+g.expectedCase);
   for(const k of ['number','gender','person','definite'])
    if(f[k]!==undefined&&g[k]!==undefined&&f[k]!==null&&g[k]!==null)
     s+=w('agree:'+role+':'+k+':'+(f[k]===g[k]?'yes':'no'));
   if(f.voice)s+=w('head-voice:'+role+':'+f.voice);
   if(f.aspect)s+=w('head-aspect:'+role+':'+f.aspect);
   if(f.number==='plural'&&g.number==='singular'&&g.gender==='feminine')s+=w('plural-fem-sg:'+role);
   s+=w('v2:edge:'+role+':'+p+':'+q+':'+dir)+w('v2:dist:'+role+':'+dir+':'+bin)+w('v2:dist-pos:'+role+':'+p+':'+q+':'+bin);
   if(i===j&&i>=0)s+=w('v2:clitic:'+role+':'+p+':'+q);
   if(f.number&&g.number)s+=w('v2:number:'+role+':'+f.number+':'+g.number);
   if(f.definite!==undefined&&g.definite!==undefined)s+=w('v2:definite:'+role+':'+f.definite+':'+g.definite);
   if(f.state&&g.state)s+=w('v2:state:'+role+':'+f.state+':'+g.state);
   if(g.expectedCase&&f.expectedCase)s+=w('v2:cases:'+role+':'+f.expectedCase+':'+g.expectedCase);
   const a=visit(d);s+=a.s;
   for(const e of d.dependents)s+=w('v2:chain:'+role+':'+q+':'+e.role);
   if(a.lo>=0)lo=lo<0?a.lo:Math.min(lo,a.lo);
   if(a.hi>=0)hi=Math.max(hi,a.hi);
   if(a.lo>=0&&a.hi>=0)s+=w('v2:dependent-span:'+role+':'+Math.min(5,a.hi-a.lo+1));
  }
  if(lo>=0&&hi>=0)s+=w('v2:span:'+p+':'+Math.min(6,hi-lo+1));
  const result={s,lo,hi};cache.set(n,result);return result;
 }
 return node=>visit(node).s+w('root:'+node.partOfSpeech);
}
