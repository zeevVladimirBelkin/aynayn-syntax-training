// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {loadCache,selectFeatures,evaluate,trainCheckpoints,weightsForNames} from '../lib/ranker-v2.mjs';
const [trainDir,devDir,pruningFile,initialFile,outDir='models/final']=process.argv.slice(2);
if(!trainDir||!devDir||!pruningFile||!initialFile)throw Error('Usage: train-final.mjs <train-cache> <dev-cache> <pruning-model> <initial-model> [output-dir]');
const bytes=await fs.readFile(pruningFile),pruning=JSON.parse(bytes),sha=createHash('sha256').update(bytes).digest('hex');
const initial=JSON.parse(await fs.readFile(initialFile,'utf8'));
const tr=await loadCache(trainDir),dev=await loadCache(devDir);
if(tr.revision!==dev.revision||tr.revision!==pruning.revision||tr.revision!==initial.revision||!tr.corpus.includes('-train.')||!dev.corpus.includes('-dev.')||tr.policy?.modelSha256!==sha||JSON.stringify(tr.policy)!==JSON.stringify(dev.policy))throw Error('Mismatched training policy or splits');
for(const name of [...Object.keys(initial.weights),...Object.keys(pruning.weights)])if(!tr.ids.has(name)){tr.ids.set(name,tr.names.length);tr.names.push(name);}
const d=selectFeatures(tr,dev,'no-rank'),named=w=>Object.fromEntries(d.names.map((n,i)=>[n,w[i]]).filter(([,x])=>x!==0));
const vector=m=>Float64Array.from(d.names,n=>m.weights[n]??0);
const grammarWeight=.5;
const baseline=evaluate(dev,[],'baseline'),oracle=evaluate(dev,[],'oracle');
console.log(JSON.stringify({training:tr.sentences,validation:dev.sentences,baseline,oracle,initial:evaluate(d.dev,vector(initial),'learned',grammarWeight),pruning:evaluate(d.dev,vector(pruning),'learned',1),features:d.names.length}));
await fs.mkdir(outDir,{recursive:true});
let best;
for(const rate of [.005,.02])for(const {epochs,weights} of trainCheckpoints(d.train,d.names,{checkpoints:[1,3],rate,initialWeights:initial.weights,grammarWeight})){
 const result=evaluate(d.dev,weights,'learned',grammarWeight),file=path.join(outDir,'rate-'+rate+'-epoch-'+epochs+'.json');
 const model={schema:2,revision:tr.revision,train:tr.corpus,validation:dev.corpus,policy:tr.policy,trainingSentences:tr.sentences,validationSentences:dev.sentences,rate,epochs,grammarWeight,result,weights:named(weights)};
 await fs.writeFile(file,JSON.stringify(model,null,2));console.log(JSON.stringify({rate,epochs,result,file}));
 if(!best||result.f1>best.result.f1||result.f1===best.result.f1&&result.caseCorrect>best.result.caseCorrect)best={...model,file};
}
await fs.writeFile(path.join(outDir,'selected.json'),JSON.stringify(best,null,2));
const {weights,...summary}=best;console.log(JSON.stringify({selected:summary}));
