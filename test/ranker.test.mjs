// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseConllu,treeLabels} from '../lib/conllu.mjs';
import {features,dot} from '../lib/features.mjs';
import {train,evaluate} from '../lib/ranker.mjs';
test('surface alignment and labeled arcs',()=>{
 const s=parseConllu('1\tA\t_\tVERB\t_\t_\t0\troot\t_\t_\n2\tB\t_\tNOUN\t_\tCase=Nom\t1\tnsubj\t_\t_\n')[0];
 const tree={start:0,end:1,partOfSpeech:'verb',dependents:[{role:'subject',node:{start:2,end:3,partOfSpeech:'noun',features:{expectedCase:'nominative'},dependents:[]}}]};
 assert.deepEqual(treeLabels(tree,s),{correct:1,predicted:1,caseCorrect:1,caseAttempted:1});
 assert.equal(features(tree,0,s.tokens)['role:subject'],1);
});
test('pairwise learner favors correct structures and is deterministic',()=>{
 const data={gold:1,goldCases:1,groups:[{candidates:[{x:{bad:1},correct:0,predicted:1,caseCorrect:0,caseAttempted:1},{x:{good:1},correct:1,predicted:1,caseCorrect:1,caseAttempted:1}]}]};
 const w=train(data.groups);
 assert.deepEqual(w,train(data.groups));assert.ok(dot(w,{good:1})>dot(w,{bad:1}));
 assert.equal(evaluate(data,w).f1,100);assert.equal(evaluate(data,w,'baseline').f1,0);
});
