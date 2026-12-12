// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parseConllu,treeLabels} from '../lib/conllu.mjs';
import {positionsFromText,featuresV2} from '../lib/features-v2.mjs';
import {loadResearchParser} from '../lib/chart-adapter.mjs';
const [corpus,modelFile,dir,sampleArg='1500',workersArg='6',shardArg]=process.argv.slice(2);
const workers=Number(workersArg),sample=Number(sampleArg);
if(!corpus||!modelFile||!dir||!Number.isInteger(workers)||workers<1||workers>16||!(sample>0))throw Error('Usage: extract-final.mjs <train/dev-conllu> <pruning-model> <dir> [sample] [workers]');
if(!/-((train)|(dev))\./.test(path.basename(corpus)))throw Error('Use train/dev only');
const bytes=await fs.readFile(modelFile),model=JSON.parse(bytes),policy={modelSha256:createHash('sha256').update(bytes).digest('hex'),alpha:1,grammarWeight:1,finalPool:48};
await fs.mkdir(dir,{recursive:true});
if(shardArg===undefined){
 await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
  const p=spawn(process.execPath,[fileURLToPath(import.meta.url),corpus,modelFile,dir,String(sample),String(workers),String(i)],{stdio:'inherit'});
  p.on('error',reject);p.on('close',code=>code===0?resolve():reject(Error('Shard '+i+' failed: '+code)));
 })));
 const shards=await Promise.all(Array.from({length:workers},(_,i)=>fs.readFile(path.join(dir,'shard-'+i+'.json'),'utf8').then(JSON.parse)));
 for(const [i,s] of shards.entries())if(s.shard!==i||s.workers!==workers||s.revision!==model.revision||JSON.stringify(s.policy)!==JSON.stringify(policy))throw Error('Invalid shard '+i);
 const counts=['sentences','complete','gold','goldCases','groupCount','candidateCount','cappedGroups','missingGroups'];
 const meta={schema:2,revision:model.revision,policy,corpus:path.basename(corpus),workers,...Object.fromEntries(counts.map(k=>[k,shards.reduce((a,s)=>a+s[k],0)]))};
 if(meta.missingGroups)throw Error('Unobserved returned groups: '+meta.missingGroups);
 await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(meta,null,2));console.log(JSON.stringify(meta));
}else{
 const shard=Number(shardArg),all=parseConllu(await fs.readFile(corpus,'utf8')),total=Math.min(sample,all.length);
 const parser=await loadResearchParser('../web_extension',model.weights,1,1,{observeFinal:true,expectedRevision:model.revision});
 const groups=[],names=[],ids=new Map();
 function encode(x){const v=[];for(const [k,n] of Object.entries(x)){if(!n)continue;let id=ids.get(k);if(id===undefined){id=names.length;ids.set(k,id);names.push(k);}v.push(id,n);}return v;}
 let complete=0,gold=0,goldCases=0,cappedGroups=0,missingGroups=0,candidateCount=0,count=0;
 for(let j=shard;j<total;j+=workers){
  const index=Math.floor(j*all.length/total),s=all[index],positions=positionsFromText(s.text),lookup=new WeakMap();
  globalThis.__aynaynFinalObserver=(entries,raw)=>{
   const unique=new Map();
   for(const c of [...entries].sort((a,b)=>(b.score??0)-(a.score??0))){
    const key=JSON.stringify(c.node);
    if(!unique.has(key))unique.set(key,{node:c.node,base:raw(c),score:c.score});
   }
   const pool={candidates:[...unique.values()].slice(0,policy.finalPool),capped:unique.size>policy.finalPool};
   for(const c of entries)lookup.set(c.node,pool);
  };
  let parsed;try{parsed=parser.analyze(s.text);}finally{delete globalThis.__aynaynFinalObserver;}
  count++;complete+=parsed.length===1&&parsed[0].status==='complete';gold+=s.arcs.size;goldCases+=s.cases.size;
  for(const p of parsed)for(const g of p.trees.length?[p]:p.fragments){
   if(!g.trees.length)continue;
   const pool=lookup.get(g.trees[0]);
   if(!pool){missingGroups++;continue;}
   cappedGroups+=pool.capped;
   const candidates=pool.candidates.map(c=>({v:encode(featuresV2(c.node,0,positions)),base:c.base,...treeLabels(c.node,s)}));
   candidateCount+=candidates.length;groups.push({sentence:index,candidates});
  }
  if(count%100===0)console.error('Final shard '+shard+': '+count+' sentences');
 }
 const out={schema:2,revision:model.revision,policy,corpus:path.basename(corpus),workers,shard,sentences:count,complete,gold,goldCases,groupCount:groups.length,candidateCount,cappedGroups,missingGroups,names,groups};
 await fs.writeFile(path.join(dir,'shard-'+shard+'.json'),JSON.stringify(out));console.log(JSON.stringify({shard,sentences:count,groupCount:groups.length,candidateCount,cappedGroups,missingGroups}));
}
