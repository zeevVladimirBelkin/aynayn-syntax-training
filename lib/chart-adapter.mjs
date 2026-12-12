// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import {registerHooks} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {chartScorer} from './chart-score.mjs';
// Research-only source transformation; no external parser source is copied.
// Raw grammar score remains separate from the learned score: never add the
// whole learned subtree score a second time when combining two children.
export function transformChart(source,{structuralCache=false}={}){
 function replace(old,next){
  if(source.split(old).length!==2)throw Error('Chart adapter anchor mismatch: '+old);
  source=source.replace(old,next);
 }
 replace('function parseSpan(text, tokens, grammar, keepBoundaryCandidates) {',
 'let experimentScore, rawScores;\nfunction raw(candidate){return rawScores.get(candidate) ?? candidate.score ?? 0;}\nfunction rank(candidate, learned){const base=candidate.score??0;const score=experimentScore(candidate.node,base,learned);const result={...candidate,score};rawScores.set(result,base);return result;}\nfunction parseSpan(text, tokens, grammar, keepBoundaryCandidates) {');
 replace('function add(candidate) {',structuralCache?'function add(candidate) {\n                const id=nodeId(candidate.node); let learned=learnedById.get(id); if(learned===undefined){learned=experimentScore(candidate.node,0);learnedById.set(id,learned);} candidate=rank(candidate,learned);':'function add(candidate) {\n                candidate=rank(candidate);');
 if(structuralCache)replace('const structures = new Map();','const structures = new Map(); const learnedById=new Map();');
 replace('const score = (left.score ?? 0) + (right.score ?? 0);','const score = raw(left) + raw(right);');
 replace('combinations.push({ ...candidate, score: (head.score ?? 0) + (dependent.score ?? 0) });','combinations.push(rank({ ...candidate, score: raw(head) + raw(dependent) }));');
 replace('export function analyzeSyntax(text, grammar) {','export function analyzeSyntax(text, grammar) {\n    experimentScore=globalThis.__aynaynResearchRanker(text); rawScores=new WeakMap();');
 return source;
}
export async function loadResearchParser(extension,weights,alpha,grammarWeight=1){
 const root=path.resolve(extension);
 const revision=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
 const dirty=execFileSync('git',['-C',root,'status','--porcelain','--untracked-files=no','--','src/lex'],{encoding:'utf8'}).trim();
 if(dirty)throw Error('Parser source not clean: '+dirty);
 const chart=pathToFileURL(path.join(root,'src/lex/syntax/chart.js')).href;
 globalThis.__aynaynResearchRanker=text=>{
   const score=chartScorer(weights,text);
   return (node,raw,learned)=>grammarWeight*raw+(learned??(alpha?alpha*score(node):0));
 };
 const hook=registerHooks({load(url,context,nextLoad){
  const result=nextLoad(url,context);
  if(url!==chart||!alpha&&grammarWeight===1)return result;
  const source=typeof result.source==='string'?result.source:Buffer.from(result.source).toString('utf8');
  return {...result,format:'module',source:transformChart(source,{structuralCache:process.env.AYNAYN_STRUCTURAL_CACHE==='1'})};
 }});
 const prev=globalThis.fetch;
 globalThis.fetch=async url=>{const u=new URL(url);if(u.protocol!=='file:')throw Error('Unexpected parser fetch '+u);return {ok:true,text:()=>fs.readFile(u,'utf8')};};
 let parser;
 try{parser=await import(pathToFileURL(path.join(root,'src/lex/syntax/arabic.js')).href);await parser.prepareArabicSyntax();}
 finally{globalThis.fetch=prev;hook.deregister();}
 return {revision,analyze:parser.analyzeArabicSyntax};
}
