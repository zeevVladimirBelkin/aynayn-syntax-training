// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import {registerHooks} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {chartScorer} from './chart-score.mjs';
import {createFastChartScorer} from './fast-chart-score.mjs';
// Research-only source transformation; no external parser source is copied.
// Raw grammar score remains separate from the learned score: never add the
// whole learned subtree score a second time when combining two children.
export function transformChart(source,{structuralCache=false,observe=false,separateFinal=false,observeFinal=false}={}){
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
 if(observeFinal){
  replace('function trees(entries, bounds) {','function trees(entries, bounds) {\n        globalThis.__aynaynFinalObserver?.(entries,raw);');
  replace('const distinct = new Map(complete.map','globalThis.__aynaynFinalObserver?.(complete,raw);\n            const distinct = new Map(complete.map');
 }
 if(separateFinal){
  replace('let experimentScore, rawScores;','let experimentScore, rawScores, finalScore, finalScores;\nfunction finalValue(c){let s=finalScores.get(c);if(s===undefined){s=finalScore(c.node,raw(c));finalScores.set(c,s);}return s;}\nfunction byFinal(a,b){return finalValue(b)-finalValue(a);}');
  replace('const ranked = [...entries].sort(byScore);','const ranked = [...entries].sort(byFinal);');
  replace('const distinct = new Map(complete.map(({ node }) => [JSON.stringify(node), node]));','const distinct = new Map([...complete].sort(byFinal).map(({ node }) => [JSON.stringify(node), node]));');
  replace('experimentScore=globalThis.__aynaynResearchRanker(text); rawScores=new WeakMap();','experimentScore=globalThis.__aynaynResearchRanker(text); rawScores=new WeakMap(); finalScore=globalThis.__aynaynFinalRanker(text); finalScores=new WeakMap();');
 }
 if(observe){
  if(structuralCache)throw Error('Do not combine structural cache and observation');
  replace('const groups = new Map();','const groups = new Map(); const observer=globalThis.__aynaynPruningObserver?.(tokens[start].start,tokens[start+length-1].end,length,nodeId);');
  replace('if (atCapacity && cellLimited && score <= group.floor) return;','if (atCapacity && cellLimited && score <= group.floor) {observer?.reject(candidate,raw(candidate));return;}');
  replace('if (score <= group.floor) return;','if (score <= group.floor) {observer?.reject(candidate,raw(candidate));return;}');
  replace('group.readings.delete(group.lowest);','const evicted=group.readings.get(group.lowest); observer?.reject(evicted,raw(evicted)); group.readings.delete(group.lowest);');
  replace('truncated[start][length] = cellLimited;','observer?.finish(groups,raw); truncated[start][length] = cellLimited;');
 }
 return source;
}
export async function loadResearchParser(extension,weights,alpha,grammarWeight=1,{observe=false,expectedRevision=null,observeFinal=false,finalWeights=null,finalAlpha=alpha,finalGrammarWeight=grammarWeight}={}){
 const root=path.resolve(extension);
 const actualRevision=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
 let revision=actualRevision;
 if(expectedRevision&&actualRevision!==expectedRevision){
  const tree=rev=>execFileSync('git',['-C',root,'rev-parse',rev+':src/lex'],{encoding:'utf8'}).trim();
  if(tree(expectedRevision)!==tree(actualRevision))throw Error('Parser source tree differs from model revision');
  revision=expectedRevision;
 }
 const dirty=execFileSync('git',['-C',root,'status','--porcelain','--untracked-files=no','--','src/lex'],{encoding:'utf8'}).trim();
 if(dirty)throw Error('Parser source not clean: '+dirty);
 const changed=new Set();
 const changedPaths=args=>execFileSync('git',['-C',root,'diff','--name-only','-z',...args],{encoding:'utf8'}).split('\0').filter(Boolean);
 for(const name of changedPaths(['HEAD']))changed.add(name);
 if(revision!==actualRevision)for(const name of changedPaths([revision,actualRevision]))changed.add(name);
 function checkDependency(url){
  if(!url.startsWith('file:'))return;
  const relative=path.relative(root,fileURLToPath(url)).split(path.sep).join('/');
  if(changed.has(relative))throw Error('Parser dependency changed relative to model: '+relative);
 }
 const chart=pathToFileURL(path.join(root,'src/lex/syntax/chart.js')).href;
 const makeScore=process.env.AYNAYN_FAST_SCORE==='1'?createFastChartScorer(weights):text=>chartScorer(weights,text);
 globalThis.__aynaynResearchRanker=text=>{
   const score=makeScore(text);
   return (node,raw,learned)=>grammarWeight*raw+(learned??(alpha?alpha*score(node):0));
 };
 if(finalWeights){
  const makeFinal=process.env.AYNAYN_FAST_SCORE==='1'?createFastChartScorer(finalWeights):text=>chartScorer(finalWeights,text);
  globalThis.__aynaynFinalRanker=text=>{const score=makeFinal(text);return (node,raw)=>finalGrammarWeight*raw+finalAlpha*score(node);};
 }
 const hook=registerHooks({load(url,context,nextLoad){
  checkDependency(url);
  const result=nextLoad(url,context);
  if(url!==chart||!alpha&&grammarWeight===1&&!finalWeights&&!observe&&!observeFinal)return result;
  const source=typeof result.source==='string'?result.source:Buffer.from(result.source).toString('utf8');
  return {...result,format:'module',source:transformChart(source,{structuralCache:process.env.AYNAYN_STRUCTURAL_CACHE==='1',observe,separateFinal:Boolean(finalWeights),observeFinal})};
 }});
 const prev=globalThis.fetch;
 globalThis.fetch=async url=>{const u=new URL(url);if(u.protocol!=='file:')throw Error('Unexpected parser fetch '+u);checkDependency(u.href);return {ok:true,text:()=>fs.readFile(u,'utf8')};};
 let parser;
 try{parser=await import(pathToFileURL(path.join(root,'src/lex/syntax/arabic.js')).href);await parser.prepareArabicSyntax();}
 finally{globalThis.fetch=prev;hook.deregister();}
 return {revision,actualRevision,analyze:parser.analyzeArabicSyntax};
}
