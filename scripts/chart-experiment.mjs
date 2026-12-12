// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import {parseConllu,treeLabels} from '../lib/conllu.mjs';
import {loadResearchParser} from '../lib/chart-adapter.mjs';
import {utility} from '../lib/ranker.mjs';
import {chartScorer} from '../lib/chart-score.mjs';
const [corpus,modelFile,alphaArg='1',grammarArg='1',sample='Infinity',extension='../web_extension',shardArg='0',workersArg='1']=process.argv.slice(2);
if(!corpus||!modelFile)throw Error('Usage: chart-experiment.mjs <corpus> <model> [alpha] [grammar-weight] [sample] [extension]');
const alpha=Number(alphaArg),grammarWeight=Number(grammarArg),limit=Number(sample);
const model=JSON.parse(await fs.readFile(modelFile,'utf8'));
const finalFile=process.env.AYNAYN_FINAL_MODEL;
const finalModel=finalFile?JSON.parse(await fs.readFile(finalFile,'utf8')):null;
if(finalModel&&finalModel.revision!==model.revision)throw Error('Final model revision mismatch');
const blend=Number(process.env.AYNAYN_FINAL_BLEND??1),finalAlpha=Number(process.env.AYNAYN_FINAL_ALPHA??alpha),finalGrammarWeight=Number(process.env.AYNAYN_FINAL_GRAMMAR??grammarWeight);
if(!Number.isFinite(blend)||blend<0||blend>1||!Number.isFinite(finalAlpha)||!Number.isFinite(finalGrammarWeight))throw Error('Invalid final scoring parameters');
const finalWeights=finalModel?Object.fromEntries([...new Set([...Object.keys(model.weights),...Object.keys(finalModel.weights)])].map(k=>[k,(1-blend)*(model.weights[k]??0)+blend*(finalModel.weights[k]??0)])):null;
const parser=await loadResearchParser(extension,model.weights,alpha,grammarWeight,{expectedRevision:model.revision,finalWeights,finalAlpha,finalGrammarWeight});
if(parser.revision!==model.revision)throw Error('Parser revision mismatch');
const all=parseConllu(await fs.readFile(corpus,'utf8')),total=Math.min(limit,all.length),shard=Number(shardArg),workers=Number(workersArg);if(!Number.isInteger(shard)||!Number.isInteger(workers)||shard<0||shard>=workers)throw Error('Invalid shard');const count=Math.max(0,Math.ceil((total-shard)/workers));
const blank=()=>({correct:0,predicted:0,caseCorrect:0,caseAttempted:0}),top=blank(),oracle=blank(),post=blank(),timings=[],cpuTimings=[];
let gold=0,goldCases=0,complete=0,groups=0,limited=0,alternatives=0;
for(let j=0;j<count;j++){
 const s=all[Math.floor((shard+j*workers)*all.length/total)],start=performance.now(),cpuStart=process.cpuUsage(),parsed=parser.analyze(s.text);
 timings.push(performance.now()-start);
 const cpu=process.cpuUsage(cpuStart);cpuTimings.push((cpu.user+cpu.system)/1000);
 gold+=s.arcs.size;goldCases+=s.cases.size;complete+=parsed.length===1&&parsed[0].status==='complete';limited+=parsed.some(p=>p.limited);
 const scorer=chartScorer(finalWeights??model.weights,s.text);
 for(const p of parsed)for(const g of p.trees.length?[p]:p.fragments){
  if(!g.trees.length)continue;
  groups++;alternatives+=g.trees.length;
  const c=g.trees.map(t=>({label:treeLabels(t,s),score:scorer(t)}));
  const best=c.reduce((a,b)=>utility(b.label)>utility(a.label)?b:a),ranked=c.reduce((a,b)=>b.score>a.score?b:a);
  for(const [out,v] of [[top,c[0]],[oracle,best],[post,ranked]])for(const k of Object.keys(out))out[k]+=v.label[k];
 }
 if((j+1)%200===0)console.error('alpha='+alpha+' grammar='+grammarWeight+' '+(j+1)+'/'+count);
}
const finish=r=>({...r,f1:200*r.correct/(r.predicted+gold),caseAccuracy:100*r.caseCorrect/r.caseAttempted,caseCoverage:100*r.caseAttempted/goldCases});
timings.sort((a,b)=>a-b);
console.log(JSON.stringify({alpha,grammarWeight,shard,workers,sentences:count,complete,groups,limited,alternatives,gold,goldCases,top:finish(top),oracle:finish(oracle),post:finish(post),median:timings[Math.floor(count/2)],p95:timings[Math.ceil(count*.95)-1],timings,cpuTimings}));
