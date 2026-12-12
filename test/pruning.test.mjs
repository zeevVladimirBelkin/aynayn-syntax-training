// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pruningSampler} from '../lib/pruning-sample.mjs';
import {trainPruning,pairAccuracy} from '../lib/pruning-ranker.mjs';
test('pruning collection bounded, distinct rejected nodes and survivors',()=>{
 const s=pruningSampler(0,{stride:1,maxGroups:1,top:2,random:2});
 const cell=s.cell(0,8,3,n=>n.id);
 const a={kind:'noun',node:{id:1},score:5},b={kind:'noun',node:{id:2},score:3};
 for(let i=2;i<30;i++)cell.reject({kind:'noun',node:{id:i},score:4-i},0);
 cell.finish(new Map([['noun',{readings:new Map([['a',a],['b',b]])}]]),()=>0);
 assert.equal(s.groups.length,1);
 const c=s.groups[0].candidates;assert.ok(c.length<=6);
 assert.equal(new Set(c.map(x=>x.node.id)).size,c.length);
 assert.ok(c.some(x=>x.kept)&&c.some(x=>!x.kept));
});
test('pruning learner accounts for grammar offset and learns a missed candidate',()=>{
 const groups=[{candidates:[{v:[0,1],base:0,kept:true,correct:0,predicted:1,caseCorrect:0,caseAttempted:0},{v:[1,1],base:-.01,kept:false,correct:1,predicted:1,caseCorrect:0,caseAttempted:0}]}];
 const args={rate:.1,checkpoints:[3]};
 const a=[...trainPruning(groups,['bad','good'],{},args)][0].weights,b=[...trainPruning(groups,['bad','good'],{},args)][0].weights;
 assert.deepEqual(a,b);assert.equal(pairAccuracy(groups,a).hardCorrect,1);
});
