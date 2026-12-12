// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {loadCache,selectFeatures,evaluate,trainCheckpoints,weightsForNames} from '../lib/ranker-v2.mjs';
const [trainDir,devDir,initialFile,outDir='models/iteration-2']=process.argv.slice(2);
if(!trainDir||!devDir||!initialFile)throw Error('Usage: retrain-chart.mjs <train-dir> <dev-dir> <initial-model> [output-dir]');
const bytes=await fs.readFile(initialFile),initial=JSON.parse(bytes);
const sha=createHash('sha256').update(bytes).digest('hex');
const tr=await loadCache(trainDir),dev=await loadCache(devDir);
if(tr.revision!==dev.revision||tr.revision!==initial.revision||!tr.corpus.includes('-train.')||!dev.corpus.includes('-dev.')||tr.policy?.modelSha256!==sha||dev.policy?.modelSha256!==sha||JSON.stringify(tr.policy)!==JSON.stringify(dev.policy))throw Error('Mismatched candidate policy or splits');
// Retain initial features absent from newly generated training candidates.
for(const name of Object.keys(initial.weights))if(!tr.ids.has(name)){tr.ids.set(name,tr.names.length);tr.names.push(name);}
const d=selectFeatures(tr,dev,'no-rank');
const baseline=evaluate(dev,[],'baseline'),oracle=evaluate(dev,[],'oracle');
const baseWeights=Float64Array.from(d.names,n=>initial.weights[n]??0);
console.log(JSON.stringify({training:tr.sentences,validation:dev.sentences,baseline,oracle,original:evaluate(d.dev,baseWeights)}));
await fs.mkdir(outDir,{recursive:true});
for(const [mode,rate] of [['warm',.02],['cold',.08]]){
 const checkpoints=[1,3];
 for(const {epochs,weights} of trainCheckpoints(d.train,d.names,{checkpoints,rate,initialWeights:mode==='warm'?initial.weights:null})){
  const result=evaluate(d.dev,weights),file=path.join(outDir,mode+'-'+epochs+'.json');
  // Preserve unseen initial coefficients in warm start; they are not learned again.
  const named=mode==='warm'?{...initial.weights,...Object.fromEntries(d.names.map((n,i)=>[n,weights[i]]))}:weightsForNames(d.names,weights);
  await fs.writeFile(file,JSON.stringify({schema:2,revision:tr.revision,train:tr.corpus,validation:dev.corpus,policy:tr.policy,trainingSentences:tr.sentences,validationSentences:dev.sentences,mode,epochs,rate,result,weights:named},null,2));
  console.log(JSON.stringify({mode,epochs,rate,result,file}));
 }
}
