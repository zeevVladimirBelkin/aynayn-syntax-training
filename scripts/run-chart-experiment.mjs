// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const [corpus,model,output,workersArg='4',alpha='1',grammar='1',limit='Infinity',extension='../web_extension']=process.argv.slice(2);
const workers=Number(workersArg);
if(!corpus||!model||!output||!Number.isInteger(workers)||workers<1||workers>16)throw Error('Usage: run-chart-experiment.mjs <corpus> <model> <output.json> [workers] [alpha] [grammar] [sample] [extension]');
const worker=fileURLToPath(new URL('./chart-experiment.mjs',import.meta.url));
const a=await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
 const proc=spawn(process.execPath,[worker,corpus,model,alpha,grammar,limit,extension,String(i),String(workers)],{stdio:['ignore','pipe','inherit']});
 let result='';proc.stdout.setEncoding('utf8').on('data',s=>result+=s);
 proc.on('error',reject);
 proc.on('close',code=>{if(code!==0)return reject(Error('Shard '+i+' exit '+code));try{const x=JSON.parse(result);if(x.shard!==i||x.workers!==workers)throw Error('Invalid shard');console.error('Completed shard '+i+' ('+x.sentences+' sentences)');resolve(x);}catch(e){reject(e);}});
})));
const r={alpha:Number(alpha),grammarWeight:Number(grammar),workers,structuralCache:process.env.AYNAYN_STRUCTURAL_CACHE==='1',fastScore:process.env.AYNAYN_FAST_SCORE==='1',finalModel:process.env.AYNAYN_FINAL_MODEL??null,finalBlend:Number(process.env.AYNAYN_FINAL_BLEND??1),finalAlpha:Number(process.env.AYNAYN_FINAL_ALPHA??alpha),finalGrammarWeight:Number(process.env.AYNAYN_FINAL_GRAMMAR??grammar)};
for(const k of ['sentences','complete','groups','limited','alternatives','gold','goldCases'])r[k]=a.reduce((s,x)=>s+x[k],0);
for(const mode of ['top','oracle','post']){
 const t={};for(const k of ['correct','predicted','caseCorrect','caseAttempted'])t[k]=a.reduce((s,x)=>s+x[mode][k],0);
 r[mode]={...t,f1:200*t.correct/(t.predicted+r.gold),caseAccuracy:100*t.caseCorrect/t.caseAttempted,caseCoverage:100*t.caseAttempted/r.goldCases};
}
const times=a.flatMap(x=>x.timings).sort((a,b)=>a-b);
r.median=times[Math.floor(times.length/2)];r.p95=times[Math.ceil(times.length*.95)-1];
const cpu=a.flatMap(x=>x.cpuTimings??[]).sort((a,b)=>a-b);if(cpu.length){r.cpuMedian=cpu[Math.floor(cpu.length/2)];r.cpuP95=cpu[Math.ceil(cpu.length*.95)-1];r.cpuTotal=cpu.reduce((a,b)=>a+b,0);}
await fs.mkdir(path.dirname(output),{recursive:true});
await fs.writeFile(output,JSON.stringify(r,null,2));
console.log(JSON.stringify(r));
