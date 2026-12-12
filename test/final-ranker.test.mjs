// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluate,trainCheckpoints} from '../lib/ranker-v2.mjs';
test('final learner includes fixed grammar offset in ranking and training',()=>{
 const g={candidates:[{v:[0,1],base:2,correct:0,predicted:1,caseCorrect:0,caseAttempted:1},{v:[1,1],base:0,correct:1,predicted:1,caseCorrect:1,caseAttempted:1}]};
 const data={gold:1,goldCases:1,groups:[g]};
 const w=Float64Array.from([0,1]);
 assert.equal(evaluate(data,w,'learned',1).correct,0);
 assert.equal(evaluate(data,w,'learned',0).correct,1);
 const result=[...trainCheckpoints(data,['bad','good'],{checkpoints:[12],grammarWeight:1,rate:.5})][0];
 assert.equal(evaluate(data,result.weights,'learned',1).correct,1);
});
