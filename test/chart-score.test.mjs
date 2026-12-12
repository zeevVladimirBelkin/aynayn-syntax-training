// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chartScorer} from '../lib/chart-score.mjs';
import {featuresV2,positionsFromText} from '../lib/features-v2.mjs';
import {dot} from '../lib/features.mjs';
import {createFastChartScorer} from '../lib/fast-chart-score.mjs';
test('cached chart score equals offline feature dot product',()=>{
 const text='abc def ghi jkl',p=positionsFromText(text);
 const leaf=(i,partOfSpeech,features={})=>({...p[i],partOfSpeech,features,dependents:[]});
 const tree={...leaf(0,'verb',{voice:'active',aspect:'perfect',person:3}),dependents:[{role:'subject',node:{...leaf(1,'noun',{number:'plural',definite:true,expectedCase:'nominative'}),dependents:[{role:'adjective',node:leaf(2,'adjective',{number:'singular',gender:'feminine',definite:true,expectedCase:'nominative'})}]}},{role:'object',node:leaf(3,'noun',{expectedCase:'accusative'})}]};
 const x=featuresV2(tree,0,p),w=Object.fromEntries(Object.keys(x).map((k,i)=>[k,Math.sin(i+1)])),score=chartScorer(w,text);
 const fast=createFastChartScorer(w);
 for(const t of [tree,tree.dependents[0].node,tree,tree.dependents[1].node]){
  const expected=dot(w,featuresV2(t,0,p));
  assert.ok(Math.abs(score(t)-expected)<1e-10);
  assert.ok(Math.abs(fast(text)(t)-expected)<1e-10);
 }
});
