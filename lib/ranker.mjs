// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import {dot} from './features.mjs';
// Prefer labeled links; separately reward correct case without rewarding false assignments.
export const utility=c=>2*c.correct-c.predicted+0.5*c.caseCorrect-0.25*c.caseAttempted;
function delta(a,b){const x={...a};for(const [k,v] of Object.entries(b))x[k]=(x[k]??0)-v;return x;}
export function train(groups,{epochs=20,rate=0.04,l2=0.0001}={}){
  const w=Object.create(null);w['baseline:log-rank']=-1;
  for(let epoch=0;epoch<epochs;epoch++){
    // Deterministic iteration with rotating start and alternating direction.
    for(let j=0;j<groups.length;j++){
      const i=(epoch%2?groups.length-1-j:j),c=groups[(i+epoch)%groups.length].candidates;
      if(c.length<2)continue;
      const best=c.reduce((a,b)=>utility(b)>utility(a)?b:a);
      for(const other of c){
        if(utility(best)<=utility(other))continue;
        const d=delta(best.x,other.x),margin=dot(w,d);
        const factor=rate*Math.min(3,utility(best)-utility(other))/(1+Math.exp(Math.min(60,margin)));
        for(const [k,v] of Object.entries(d))if(v)w[k]=(w[k]??0)*(1-rate*l2)+factor*v;
      }
    }
  }
  return w;
}
export function evaluate(data,weights,method='learned'){
  const r={correct:0,predicted:0,caseCorrect:0,caseAttempted:0,groups:data.groups.length};
  for(const g of data.groups){
    const c=g.candidates;let best=c[0];
    for(const other of c.slice(1)){
      if(method==='oracle'?utility(other)>utility(best):method==='learned'&&dot(weights,other.x)>dot(weights,best.x))best=other;
    }
    for(const k of ['correct','predicted','caseCorrect','caseAttempted'])r[k]+=best[k];
  }
  return {...r,f1:200*r.correct/(r.predicted+data.gold),caseAccuracy:100*r.caseCorrect/r.caseAttempted,caseCoverage:100*r.caseAttempted/data.goldCases};
}
