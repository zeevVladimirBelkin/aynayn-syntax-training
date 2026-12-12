// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {train,evaluate} from '../lib/ranker.mjs';
const [training,validation,output='models/ranker.json']=process.argv.slice(2);
if(!training||!validation)throw Error('Usage: npm run train -- <train-cache> <dev-cache> [local-model]');
const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
const tr=await read(training),dev=await read(validation);
if(tr.schema!==1||dev.schema!==1||tr.revision!==dev.revision||tr.corpus===dev.corpus)throw Error('Incompatible train/dev data');
if(!tr.corpus.includes('-train.')||!dev.corpus.includes('-dev.'))throw Error('Only train and dev splits allowed; reserve tests for final evaluation.');
const baseline=evaluate(dev,{},'baseline'),oracle=evaluate(dev,{},'oracle');
let best;
for(const epochs of [5,15,30]){
 const weights=train(tr.groups,{epochs});
 const result=evaluate(dev,weights);
 console.log(JSON.stringify({epochs,result}));
 if(!best||result.f1>best.result.f1)best={epochs,result,weights};
}
await fs.mkdir(path.dirname(output),{recursive:true});
await fs.writeFile(output,JSON.stringify({schema:1,revision:tr.revision,train:tr.corpus,validation:dev.corpus,trainingSentences:tr.sentences,validationSentences:dev.sentences,baseline,oracle,...best},null,2));
console.log(JSON.stringify({baseline,oracle,selected:{epochs:best.epochs,result:best.result},output}));
