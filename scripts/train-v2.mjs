// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {loadCache,selectFeatures,evaluate,trainCheckpoints,weightsForNames} from '../lib/ranker-v2.mjs';
const [trDir,devDir,output='models/ranker-v2.json']=process.argv.slice(2);
if(!trDir||!devDir)throw Error('Usage: node scripts/train-v2.mjs <train-dir> <dev-dir> [model]');
const tr=await loadCache(trDir),dev=await loadCache(devDir);
if(tr.revision!==dev.revision||!tr.corpus.includes('-train.')||!dev.corpus.includes('-dev.'))throw Error('Require matching parser revision and train/dev splits');
const baseline=evaluate(dev,[],'baseline'),oracle=evaluate(dev,[],'oracle'),runs=[];
console.log(JSON.stringify({baseline,oracle,training:tr.sentences,validation:dev.sentences}));
let best;
for(const variant of ['v1','full','no-rank']){
 const d=selectFeatures(tr,dev,variant);
 for(const {epochs,weights} of trainCheckpoints(d.train,d.names)){
  const result=evaluate(d.dev,weights);
  const run={variant,epochs,features:d.names.length,result};runs.push(run);console.log(JSON.stringify(run));
  if(!best||result.f1>best.result.f1||result.f1===best.result.f1&&result.caseCorrect>best.result.caseCorrect)best={...run,weights:weightsForNames(d.names,weights)};
 }
}
await fs.mkdir(path.dirname(output),{recursive:true});
await fs.writeFile(output,JSON.stringify({schema:2,revision:tr.revision,train:tr.corpus,validation:dev.corpus,trainingSentences:tr.sentences,validationSentences:dev.sentences,baseline,oracle,runs,...best},null,2));
const {weights,...summary}=best;console.log(JSON.stringify({selected:summary,output}));
