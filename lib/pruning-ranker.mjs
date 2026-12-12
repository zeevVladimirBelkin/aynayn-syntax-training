// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import {utility} from './ranker.mjs';
function dot(w,v){let s=0;for(let i=0;i<v.length;i+=2)s+=w[v[i]]*v[i+1];return s;}
function shuffle(a,seed){let s=seed>>>0;for(let i=a.length-1;i>0;i--){s^=s<<13;s^=s>>>17;s^=s<<5;const j=(s>>>0)%(i+1);[a[i],a[j]]=[a[j],a[i]];}}
function bestBy(cs,fn){return cs.reduce((a,b)=>fn(b)>fn(a)?b:a);}
export function pruningPairs(g,w){
 const kept=g.candidates.filter(c=>c.kept),lost=g.candidates.filter(c=>!c.kept);
 if(!kept.length||!lost.length)return [];
 const score=c=>c.base+dot(w,c.v);
 // Compare candidates that actually competed for one slot. Prioritize
 // missed gold structure and the most challenging wrong alternatives.
 const bestKept=bestBy(kept,utility),bestLost=bestBy(lost,utility);
 const pairs=[];
 const add=(a,b)=>{
  const gap=utility(a)-utility(b);
  if(gap<=0||pairs.some(p=>p.a===a&&p.b===b))return;
  pairs.push({a,b,gap});
 };
 if(utility(bestLost)>utility(bestKept)){
  for(const b of [...kept].sort((a,b)=>score(b)-score(a)).slice(0,3))add(bestLost,b);
 }else{
  // Retain discrimination against rejected false alternatives, not just
  // promote every rejected candidate.
  const wrong=lost.filter(c=>utility(c)<utility(bestKept));
  if(wrong.length)add(bestKept,bestBy(wrong,score));
 }
 // Also distinguish surviving candidates; this anchors local ordering.
 const wrongKept=kept.filter(c=>utility(c)<utility(bestKept));
 if(wrongKept.length)add(bestKept,bestBy(wrongKept,score));
 return pairs;
}
export function* trainPruning(groups,names,initial,{rate=.005,checkpoints=[1,3],anchor=.05}={}){
 const prior=Float64Array.from(names,n=>initial[n]??0),w=prior.slice(),acc=new Float64Array(names.length).fill(1);
 const order=groups.map((_,i)=>i),gradient=new Map();
 for(let ep=1;ep<=Math.max(...checkpoints);ep++){
  shuffle(order,0x1234abcd+ep);
  for(const i of order){
   const pairs=pruningPairs(groups[i],w);if(!pairs.length)continue;
   for(const {a,b,gap} of pairs){
    const margin=a.base-b.base+dot(w,a.v)-dot(w,b.v);
    const factor=Math.min(gap,2)/(1+Math.exp(Math.min(60,margin)))/pairs.length;
    for(const [v,sign] of [[a.v,1],[b.v,-1]])for(let j=0;j<v.length;j+=2)
     gradient.set(v[j],(gradient.get(v[j])??0)+factor*sign*v[j+1]);
   }
   for(const [id,g] of gradient){const d=g-anchor*(w[id]-prior[id]);acc[id]+=d*d;w[id]+=rate*d/Math.sqrt(acc[id]);}
   gradient.clear();
  }
  if(checkpoints.includes(ep))yield {epochs:ep,weights:w.slice()};
 }
}
export function pairAccuracy(groups,w){
 let correct=0,all=0,hard=0,hardCorrect=0;
 for(const {candidates:cs} of groups){
  for(const a of cs)for(const b of cs){
   if(!a.kept||b.kept||utility(a)===utility(b))continue;
   const x=a.base+dot(w,a.v),y=b.base+dot(w,b.v),good=(x>y&&utility(a)>utility(b))||(x<y&&utility(a)<utility(b));
   all++;correct+=good;
   if(utility(b)>utility(a)){hard++;hardCorrect+=good;}
  }
 }
 return {correct,all,hard,hardCorrect,accuracy:100*correct/all,hardAccuracy:100*hardCorrect/hard};
}
