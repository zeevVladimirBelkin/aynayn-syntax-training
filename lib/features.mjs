// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
// Language-independent structural features, plus optional morphosyntactic fields.
// No gold labels, word spelling, lemmas, roots, or corpus identity enter the vector.
export function features(tree,rank=0,positions){
  const x=Object.create(null),inc=(name,value=1)=>{x[name]=(x[name]??0)+value};
  const distance=(a,b)=>{
    const i=positions?.findIndex(t=>a.start>=t.start&&a.end<=t.end);
    const j=positions?.findIndex(t=>b.start>=t.start&&b.end<=t.end);
    return i>=0&&j>=0?Math.abs(i-j):Math.abs(a.start-b.start)>0?1:0;
  };
  inc('baseline:log-rank',Math.log1p(rank));inc('root:'+tree.partOfSpeech);
  function visit(n){
    const f=n.features??{}, p=n.partOfSpeech;
    inc('pos:'+p);
    for(const field of ['number','gender','person','aspect','voice','form','definite','state','expectedCase'])
      if(f[field]!==undefined&&f[field]!==null)inc('node:'+p+':'+field+'='+f[field]);
    inc('degree:'+p+':'+Math.min(3,n.dependents.length));
    for(const {role,node:d} of n.dependents){
      const g=d.features??{},q=d.partOfSpeech,dir=d.start<n.start?'left':'right',dist=distance(n,d);
      inc('role:'+role);inc('role-pos:'+role+':'+p+':'+q);
      inc('dir:'+role+':'+dir);inc('distance:'+role,Math.log1p(dist));
      inc('distance-bin:'+role+':'+Math.min(dist,4));
      if(g.expectedCase)inc('role-case:'+role+':'+g.expectedCase);
      for(const field of ['number','gender','person','definite']){
        if(f[field]!==undefined&&g[field]!==undefined&&f[field]!==null&&g[field]!==null)
          inc('agree:'+role+':'+field+':'+(f[field]===g[field]?'yes':'no'));
      }
      if(f.voice)inc('head-voice:'+role+':'+f.voice);
      if(f.aspect)inc('head-aspect:'+role+':'+f.aspect);
      if(f.number==='plural'&&g.number==='singular'&&g.gender==='feminine')inc('plural-fem-sg:'+role);
      visit(d);
    }
  }
  visit(tree);return x;
}
export function dot(weights,x){let s=0;for(const [k,v] of Object.entries(x))s+=(weights[k]??0)*v;return s;}
