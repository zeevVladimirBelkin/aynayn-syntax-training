// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import {evaluate} from '../lib/ranker.mjs';
const [modelFile,...cacheFiles]=process.argv.slice(2);
if(!modelFile||!cacheFiles.length)throw Error('Usage: npm run evaluate -- <model.json> <cache.json> [...]');
const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
const model=await read(modelFile);
for(const file of cacheFiles){
 const data=await read(file);
 if(data.schema!==model.schema||data.revision!==model.revision)throw Error('Incompatible model and cache: '+file);
 console.log(JSON.stringify({corpus:data.corpus,sentences:data.sentences,baseline:evaluate(data,{},'baseline'),learned:evaluate(data,model.weights),oracle:evaluate(data,{},'oracle')}));
}
