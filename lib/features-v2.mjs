// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import {features} from './features.mjs';
// Token spans come from the parser input, never the gold UD segmentation.
// Keep this tokenizer synchronized with the chart tokenizer before integration.
export function positionsFromText(text){
 return Array.from(text.matchAll(/\p{L}[\p{L}\p{M}\u200c\u200d]*|\p{Nd}+(?:[.,\u066b\u066c]\p{Nd}+)*|[^\s]/gu),m=>({start:m.index,end:m.index+m[0].length}));
}
export function featuresV2(tree,rank,positions){
 const x=features(tree,rank,positions),inc=(k,v=1)=>x[k]=(x[k]??0)+v;
 const pos=n=>positions.findIndex(t=>n.start>=t.start&&n.end<=t.end);
 function visit(n,parentRole){
  const i=pos(n),f=n.features??{},p=n.partOfSpeech;
  let lo=i,hi=i;
  const roles=n.dependents.map(e=>e.role).sort();
  if(roles.length)inc('v2:valency:'+p+':'+roles.join('+'));
  for(const {role,node:d} of n.dependents){
   const j=pos(d),g=d.features??{},q=d.partOfSpeech,dist=i>=0&&j>=0?Math.abs(i-j):1,dir=d.start<n.start?'L':'R';
   const bin=Math.min(dist,4);
   inc('v2:edge:'+role+':'+p+':'+q+':'+dir);
   inc('v2:dist:'+role+':'+dir+':'+bin);
   inc('v2:dist-pos:'+role+':'+p+':'+q+':'+bin);
   if(i===j&&i>=0)inc('v2:clitic:'+role+':'+p+':'+q);
   if(parentRole)inc('v2:chain:'+parentRole+':'+p+':'+role);
   if(f.number&&g.number)inc('v2:number:'+role+':'+f.number+':'+g.number);
   if(f.definite!==undefined&&g.definite!==undefined)inc('v2:definite:'+role+':'+f.definite+':'+g.definite);
   if(f.state&&g.state)inc('v2:state:'+role+':'+f.state+':'+g.state);
   if(g.expectedCase&&f.expectedCase)inc('v2:cases:'+role+':'+f.expectedCase+':'+g.expectedCase);
   const [a,b]=visit(d,role);
   if(a>=0)lo=lo<0?a:Math.min(lo,a);if(b>=0)hi=Math.max(hi,b);
   if(a>=0&&b>=0)inc('v2:dependent-span:'+role+':'+Math.min(5,b-a+1));
  }
  if(lo>=0&&hi>=0)inc('v2:span:'+p+':'+Math.min(6,hi-lo+1));
  return [lo,hi];
 }
 visit(tree,null);return x;
}
