// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {utility} from './ranker.mjs';
export async function loadCache(directory){
 const data=JSON.parse(await fs.readFile(path.join(directory,'manifest.json'),'utf8'));
 if(data.schema!==2)throw Error('Expected schema 2');
 const groups=[];
 const names=[],ids=new Map();
 for(let i=0;i<data.workers;i++){
  const s=JSON.parse(await fs.readFile(path.join(directory,'shard-'+i+'.json'),'utf8'));
  if(s.schema!==data.schema||s.revision!==data.revision||s.corpus!==data.corpus||s.workers!==data.workers||s.shard!==i||JSON.stringify(s.policy??null)!==JSON.stringify(data.policy??null))throw Error('Incompatible shard '+i);
  const map=s.names.map(k=>{let id=ids.get(k);if(id===undefined){id=names.length;names.push(k);ids.set(k,id);}return id;});
  for(const g of s.groups){
   for(const c of g.candidates){
    const v=c.v;
    for(let j=0;j<v.length;j+=2)v[j]=map[v[j]];
   }
   groups.push(g);
  }
 }
 groups.sort((a,b)=>a.sentence-b.sentence);
 if(groups.length!==data.groupCount)throw Error('Group count mismatch');
 return {...data,groups,names,ids};
}
export function selectFeatures(train,dev,variant){
 const use=name=>variant==='v1'? !name.startsWith('v2:'):variant==='no-rank'?name!=='baseline:log-rank':true;
 const names=train.names.filter(use),ids=new Map(names.map((name,id)=>[name,id]));
 function encode(data){
  const map=data.names.map(k=>ids.get(k)??-1);
  return {...data,groups:data.groups.map(g=>({sentence:g.sentence,candidates:g.candidates.map(c=>{
   const v=[];for(let i=0;i<c.v.length;i+=2){const id=map[c.v[i]];if(id>=0)v.push(id,c.v[i+1]);}
   return {...c,v:Float64Array.from(v)};
  })}))};
 }
 return {names,ids,train:encode(train),dev:encode(dev)};
}
function score(w,v){let s=0;for(let i=0;i<v.length;i+=2)s+=w[v[i]]*v[i+1];return s;}
export function evaluate(data,w,method='learned',grammarWeight=0){
 const r={correct:0,predicted:0,caseCorrect:0,caseAttempted:0,groups:data.groups.length,changed:0};
 for(const g of data.groups){
  const cs=g.candidates;let best=cs[0],bestScore=method==='oracle'?utility(best):method==='learned'?score(w,best.v)+grammarWeight*(best.base??0):0;
  for(let j=1;j<cs.length;j++){const c=cs[j],s=method==='oracle'?utility(c):method==='learned'?score(w,c.v)+grammarWeight*(c.base??0):0;if(s>bestScore){best=c;bestScore=s;}}
  r.changed+=best!==cs[0];
  for(const k of ['correct','predicted','caseCorrect','caseAttempted'])r[k]+=best[k];
 }
 return {...r,f1:200*r.correct/(r.predicted+data.gold),caseAccuracy:100*r.caseCorrect/r.caseAttempted,caseCoverage:100*r.caseAttempted/data.goldCases};
}
function softmax(a){const m=Math.max(...a),e=a.map(x=>Math.exp(x-m)),z=e.reduce((a,b)=>a+b,0);return e.map(x=>x/z);}
function shuffle(a,seed){let s=seed>>>0;for(let i=a.length-1;i>0;i--){s^=s<<13;s^=s>>>17;s^=s<<5;const j=(s>>>0)%(i+1);[a[i],a[j]]=[a[j],a[i]];}}
// Listwise cross-entropy on a soft distribution defined by arc/case utility.
// AdaGrad handles rare and frequent features without per-feature tuning.
export function* trainCheckpoints(data,names,{checkpoints=[1,3,6,12],rate=.08,temperature=.5,l2=.002,initialWeights=null,grammarWeight=0}={}){
 const w=new Float64Array(names.length),acc=new Float64Array(names.length).fill(1),gradient=new Float64Array(names.length),seen=new Uint8Array(names.length),touched=[];
 const rank=names.indexOf('baseline:log-rank');if(rank>=0)w[rank]=-1;
 if(initialWeights)for(let i=0;i<names.length;i++)w[i]=initialWeights[names[i]]??0;
 const groups=data.groups.filter(g=>g.candidates.length>1).map(g=>({c:g.candidates,target:softmax(g.candidates.map(c=>utility(c)/temperature))}));
 const order=Array.from(groups,(_,i)=>i);
 for(let ep=1;ep<=Math.max(...checkpoints);ep++){
  shuffle(order,0x9e3779b9+ep);
  for(const i of order){
   const {c,target}=groups[i],pred=softmax(c.map(c=>score(w,c.v)+grammarWeight*(c.base??0)));
   for(let j=0;j<c.length;j++){
    const d=pred[j]-target[j],v=c[j].v;
    for(let k=0;k<v.length;k+=2){const id=v[k];if(!seen[id]){seen[id]=1;touched.push(id);}gradient[id]+=d*v[k+1];}
   }
   for(const id of touched){const g=gradient[id]+l2*w[id];acc[id]+=g*g;w[id]-=rate*g/Math.sqrt(acc[id]);gradient[id]=0;seen[id]=0;}
   touched.length=0;
  }
  if(checkpoints.includes(ep))yield {epochs:ep,weights:w.slice()};
 }
}
export function weightsForNames(names,w){return Object.fromEntries(names.map((n,i)=>[n,w[i]]).filter(([,x])=>x!==0));}
export function encodeForWeights(data,weights){
 const names=data.names;return {data,weights:Float64Array.from(names,n=>weights[n]??0)};
}
