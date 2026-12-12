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
import {pruningSampler} from '../lib/pruning-sample.mjs';
import {utility} from '../lib/ranker.mjs';

const [corpus,modelFile,dir,sampleArg='1200',workersArg='6',shardArg]=process.argv.slice(2);
const workers=Number(workersArg),sample=Number(sampleArg);
if(!corpus||!modelFile||!dir||!Number.isInteger(workers)||workers<1||workers>16||!Number.isInteger(sample)||sample<1)throw Error('Usage: extract-pruning.mjs <train-conllu> <model> <dir> [sample] [workers]');
if(!path.basename(corpus).includes('-train.'))throw Error('Only training data may be observed');
const bytes=await fs.readFile(modelFile),model=JSON.parse(bytes),policy={modelSha256:createHash('sha256').update(bytes).digest('hex'),alpha:1,grammarWeight:1,sampler:1};
await fs.mkdir(dir,{recursive:true});
if(shardArg===undefined){
 await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
  const p=spawn(process.execPath,[fileURLToPath(import.meta.url),corpus,modelFile,dir,String(sample),String(workers),String(i)],{stdio:'inherit'});
  p.on('error',reject);p.on('close',code=>code===0?resolve():reject(Error('Shard '+i+' failed: '+code)));
 })));
 const shards=await Promise.all(Array.from({length:workers},(_,i)=>fs.readFile(path.join(dir,'shard-'+i+'.json'),'utf8').then(JSON.parse)));
 for(const [i,s] of shards.entries())if(s.shard!==i||s.workers!==workers||s.revision!==model.revision||JSON.stringify(s.policy)!==JSON.stringify(policy))throw Error('Invalid shard '+i);
 const counts=['sentences','complete','gold','goldCases','groupCount','sampledCells','prunedGroups','rejectedEvents','hardGroups','candidates'];
 const meta={schema:2,revision:model.revision,policy,corpus:path.basename(corpus),workers,...Object.fromEntries(counts.map(k=>[k,shards.reduce((a,s)=>a+s[k],0)]))};
 await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(meta,null,2));console.log(JSON.stringify(meta));
}else{
 const shard=Number(shardArg),all=parseConllu(await fs.readFile(corpus,'utf8')),total=Math.min(sample,all.length);
 const parser=await loadResearchParser('../web_extension',model.weights,1,1,{observe:true,expectedRevision:model.revision});
 if(parser.revision!==model.revision)throw Error('Parser revision mismatch');
 const groups=[],names=[],ids=new Map();
 function encode(x){const v=[];for(const [k,n] of Object.entries(x)){if(!n)continue;let id=ids.get(k);if(id===undefined){id=names.length;ids.set(k,id);names.push(k);}v.push(id,n);}return v;}
 const stats={sentences:0,complete:0,gold:0,goldCases:0,sampledCells:0,prunedGroups:0,rejectedEvents:0,hardGroups:0,candidates:0};
 for(let j=shard;j<total;j+=workers){
  const index=Math.floor(j*all.length/total),s=all[index],positions=positionsFromText(s.text),sampler=pruningSampler(index);
  globalThis.__aynaynPruningObserver=sampler.cell;
  let parsed;
  try{parsed=parser.analyze(s.text);}finally{delete globalThis.__aynaynPruningObserver;}
  stats.sentences++;stats.complete+=parsed.length===1&&parsed[0].status==='complete';stats.gold+=s.arcs.size;stats.goldCases+=s.cases.size;
  for(const k of Object.keys(sampler.stats))stats[k]+=sampler.stats[k];
  for(const g of sampler.groups){
   // The root's case may be set by a future attachment, so don't train against
   // its current expectedCase. Internal nominal case and labeled arcs remain.
   const candidates=g.candidates.map(c=>{
    const t=c.node,rootFeatures={...t.features};delete rootFeatures.expectedCase;
    const label=treeLabels({...t,features:rootFeatures},s);
    return {v:encode(featuresV2(t,0,positions)),base:c.raw,kept:c.kept,...label};
   });
   const bestKept=Math.max(...candidates.filter(c=>c.kept).map(utility)),bestRejected=Math.max(...candidates.filter(c=>!c.kept).map(utility));
   stats.hardGroups+=bestRejected>bestKept;
   if(new Set(candidates.map(utility)).size<2)continue;
   stats.candidates+=candidates.length;
   groups.push({sentence:index,candidates});
  }
  if(stats.sentences%50===0)console.error('Pruning shard '+shard+': '+stats.sentences+' sentences, '+groups.length+' informative groups');
 }
 const result={schema:2,revision:parser.revision,policy,corpus:path.basename(corpus),workers,shard,...stats,groupCount:groups.length,names,groups};
 await fs.writeFile(path.join(dir,'shard-'+shard+'.json'),JSON.stringify(result));console.log(JSON.stringify({shard,...stats,groupCount:groups.length}));
}
