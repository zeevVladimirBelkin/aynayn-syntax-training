// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {loadCache,selectFeatures,weightsForNames} from '../lib/ranker-v2.mjs';
import {trainPruning,pairAccuracy} from '../lib/pruning-ranker.mjs';
const [dir,initialFile,outDir='models/pruning']=process.argv.slice(2);
if(!dir||!initialFile)throw Error('Usage: train-pruning.mjs <cache-dir> <initial-model> [out-dir]');
const bytes=await fs.readFile(initialFile),initial=JSON.parse(bytes),sha=createHash('sha256').update(bytes).digest('hex');
const data=await loadCache(dir);
if(data.policy?.modelSha256!==sha||data.revision!==initial.revision||!data.corpus.includes('-train.'))throw Error('Mismatched training policy');
for(const name of Object.keys(initial.weights))if(!data.ids.has(name)){data.ids.set(name,data.names.length);data.names.push(name);}
const d=selectFeatures(data,{...data,groups:[]},'no-rank');
const start=Float64Array.from(d.names,n=>initial.weights[n]??0);
console.log(JSON.stringify({initial:pairAccuracy(d.train.groups,start),groups:d.train.groups.length,features:d.names.length}));
await fs.mkdir(outDir,{recursive:true});
for(const rate of [.005,.02])for(const {epochs,weights} of trainPruning(d.train.groups,d.names,initial.weights,{rate})){
 const file=path.join(outDir,'rate-'+rate+'-epoch-'+epochs+'.json');
 const result=pairAccuracy(d.train.groups,weights);
 const named=weightsForNames(d.names,weights);
 await fs.writeFile(file,JSON.stringify({schema:2,revision:data.revision,train:data.corpus,policy:data.policy,rate,epochs,result,weights:named},null,2));
 console.log(JSON.stringify({rate,epochs,result,file}));
}
