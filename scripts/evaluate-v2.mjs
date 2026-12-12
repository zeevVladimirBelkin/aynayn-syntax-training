// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import {loadCache,encodeForWeights,evaluate} from '../lib/ranker-v2.mjs';
const [file,...dirs]=process.argv.slice(2);
if(!file||!dirs.length)throw Error('Usage: node scripts/evaluate-v2.mjs <model> <cache-dir> [...]');
const model=JSON.parse(await fs.readFile(file,'utf8'));
for(const dir of dirs){
 const data=await loadCache(dir);
 if(data.revision!==model.revision)throw Error('Parser revision mismatch');
 const {weights}=encodeForWeights(data,model.weights);
 console.log(JSON.stringify({corpus:data.corpus,sentences:data.sentences,baseline:evaluate(data,[],'baseline'),learned:evaluate(data,weights),oracle:evaluate(data,[],'oracle')}));
}
