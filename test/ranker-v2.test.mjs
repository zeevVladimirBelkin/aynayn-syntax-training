// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import test from 'node:test';
import assert from 'node:assert/strict';
import {positionsFromText,featuresV2} from '../lib/features-v2.mjs';
import {trainCheckpoints,evaluate,selectFeatures} from '../lib/ranker-v2.mjs';
test('input-derived positions and distance',()=>{
 const text='abc def ghi';
 const pos=positionsFromText(text);
 assert.deepEqual(pos,[{start:0,end:3},{start:4,end:7},{start:8,end:11}]);
 const tree={start:0,end:3,partOfSpeech:'verb',dependents:[{role:'subject',node:{start:8,end:11,partOfSpeech:'noun',dependents:[]}}]};
 const x=featuresV2(tree,0,pos);assert.equal(x['v2:dist:subject:R:2'],1);
});
test('listwise ranker deterministic and improves toy data',()=>{
 const data={gold:1,goldCases:1,names:['bad','good'],groups:[{sentence:0,candidates:[{v:[0,1],correct:0,predicted:1,caseCorrect:0,caseAttempted:1},{v:[1,1],correct:1,predicted:1,caseCorrect:1,caseAttempted:1}]}]};
 const d=selectFeatures(data,data,'full');
 const a=[...trainCheckpoints(d.train,d.names,{checkpoints:[3]})][0].weights;
 const b=[...trainCheckpoints(d.train,d.names,{checkpoints:[3]})][0].weights;
 assert.deepEqual(a,b);assert.equal(evaluate(d.dev,a).f1,100);assert.equal(evaluate(d.dev,a,'baseline').f1,0);
});
