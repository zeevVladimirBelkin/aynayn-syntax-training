// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
function hash(a,b,c){let x=(Math.imul(a+1,0x9e3779b1)^Math.imul(b+1,0x85ebca6b)^Math.imul(c+1,0xc2b2ae35))>>>0;x^=x>>>16;return Math.imul(x,0x7feb352d)>>>0;}
// Keep examples only in sampled cells. Collect evictions and rejected entries,
// with a score-near-cutoff pool and a deterministic reservoir. Never modify chart.
export function pruningSampler(sentenceIndex,{maxGroups=10,top=6,random=6,stride=4}={}){
 const groups=[],stats={sampledCells:0,prunedGroups:0,rejectedEvents:0};
 function cell(start,end,length,nodeId){
  if(length<2||length>16||hash(sentenceIndex,start,end)%stride!==0)return null;
  stats.sampledCells++;
  const pools=new Map();
  function reject(candidate,raw){
   stats.rejectedEvents++;
   let p=pools.get(candidate.kind);
   if(!p){p={best:[],sample:[],count:0,seed:hash(sentenceIndex,start,end)^hash(candidate.kind.length,0,1)};pools.set(candidate.kind,p);}
   p.count++;
   const v={node:candidate.node,score:candidate.score,raw};
   if(p.best.length<top||v.score>p.best.at(-1).score){
    const id=nodeId(v.node);v.id=id;
    const k=p.best.findIndex(a=>a.id===id);
    if(k<0)p.best.push(v);else if(v.score>p.best[k].score)p.best[k]=v;
    p.best.sort((a,b)=>b.score-a.score);p.best.length=Math.min(top,p.best.length);
   }
   p.seed=(Math.imul(p.seed,1664525)+1013904223)>>>0;
   const j=p.seed%p.count;
   if(p.sample.length<random||j<random){
    v.id??=nodeId(v.node);
    if(p.sample.length<random)p.sample.push(v);else p.sample[j]=v;
   }
  }
  function finish(retained,raw){
   for(const [kind,p] of pools){
    const g=retained.get(kind);if(!g)continue;
    const kept=[...g.readings.values()].sort((a,b)=>b.score-a.score);
    const ids=new Set(kept.map(v=>nodeId(v.node)));
    const rejects=new Map();
    for(const r of [...p.best,...p.sample])if(!ids.has(r.id)&&(!rejects.has(r.id)||r.score>rejects.get(r.id).score))rejects.set(r.id,r);
    if(!rejects.size)continue;
    stats.prunedGroups++;
    const unique=new Map();
    // Compare best survivors and survivors near the pruning threshold.
    for(const c of [...kept.slice(0,2),...kept.slice(-4)]){
     const id=nodeId(c.node);if(!unique.has(id))unique.set(id,{node:c.node,score:c.score,raw:raw(c),kept:true});
    }
    const example={start,end,length,kind,candidates:[...unique.values(),...[...rejects.values()].map(r=>({...r,kept:false}))]};
    const priority=hash(sentenceIndex,start,end+kind.length*137);
    if(groups.length<maxGroups||priority<groups.at(-1).priority){
     groups.push({...example,priority});groups.sort((a,b)=>a.priority-b.priority);groups.length=Math.min(groups.length,maxGroups);
    }
   }
  }
  return {reject,finish};
 }
 return {cell,groups,stats};
}
