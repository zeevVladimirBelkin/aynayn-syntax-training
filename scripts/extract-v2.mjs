// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {loadResearchParser} from '../lib/chart-adapter.mjs';
import {parseConllu,treeLabels} from '../lib/conllu.mjs';
import {positionsFromText,featuresV2} from '../lib/features-v2.mjs';

const [corpus,directory,workerArg='4',extension='../web_extension',shardArg]=process.argv.slice(2);
if(!corpus||!directory)throw Error('Usage: node scripts/extract-v2.mjs <corpus> <cache-dir> [workers] [extension-root]');
const workers=Number(workerArg);
if(!Number.isInteger(workers)||workers<1||workers>16)throw Error('workers must be an integer in 1..16');
const root=path.resolve(extension);
const revision=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dirty=execFileSync('git',['-C',root,'status','--porcelain','--untracked-files=no','--','src/lex'],{encoding:'utf8'}).trim();
if(dirty)throw Error('Parser sources must be committed: '+dirty);
const modelPath=process.env.AYNAYN_CANDIDATE_MODEL;
const modelBytes=modelPath?await fs.readFile(modelPath):null;
const model=modelBytes?JSON.parse(modelBytes):null;
if(model&&model.revision!==revision)throw Error('Candidate model revision mismatch');
const policy=model?{modelSha256:createHash('sha256').update(modelBytes).digest('hex'),alpha:1,grammarWeight:1}:null;
await fs.mkdir(directory,{recursive:true});
if(shardArg===undefined){
 const tasks=Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,[fileURLToPath(import.meta.url),corpus,directory,String(workers),extension,String(i)],{stdio:'inherit'});
   child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error('Shard '+i+' failed: '+code)));
 }));
 await Promise.all(tasks);
 const shards=await Promise.all(Array.from({length:workers},async(_,i)=>JSON.parse(await fs.readFile(path.join(directory,'shard-'+i+'.json'),'utf8'))));
 if(shards.some((s,i)=>s.revision!==revision||s.schema!==2||s.shard!==i||s.workers!==workers||s.corpus!==path.basename(corpus)||JSON.stringify(s.policy??null)!==JSON.stringify(policy)))throw Error('Inconsistent shards');
 const counts=['sentences','complete','gold','goldCases','groupCount'];
 const meta={schema:2,revision,policy,corpus:path.basename(corpus),workers,...Object.fromEntries(counts.map(k=>[k,shards.reduce((a,s)=>a+s[k],0)]))};
 await fs.writeFile(path.join(directory,'manifest.json'),JSON.stringify(meta,null,2));
 console.log(JSON.stringify(meta));
}else{
 const shard=Number(shardArg);
 if(!Number.isInteger(shard)||shard<0||shard>=workers)throw Error('Invalid shard');
 const prev=globalThis.fetch;
 globalThis.fetch=async url=>{const u=new URL(url);if(u.protocol!=='file:')throw Error('Unexpected parser fetch '+u);return {ok:true,text:()=>fs.readFile(u,'utf8')};};
 let parser;
 try{if(model){const research=await loadResearchParser(root,model.weights,1,1);parser={analyzeArabicSyntax:research.analyze};}else{parser=await import(pathToFileURL(path.join(root,'src/lex/syntax/arabic.js')).href);await parser.prepareArabicSyntax();}}finally{globalThis.fetch=prev;}
 const sentences=parseConllu(await fs.readFile(corpus,'utf8'));
 const groups=[],names=[],ids=new Map();
 function encode(x){const v=[];for(const [k,n] of Object.entries(x)){let id=ids.get(k);if(id===undefined){id=names.length;ids.set(k,id);names.push(k);}if(n)v.push(id,n);}return v;}
 let count=0,complete=0,gold=0,goldCases=0;
 for(let index=shard;index<sentences.length;index+=workers){
  const s=sentences[index],positions=positionsFromText(s.text),parsed=parser.analyzeArabicSyntax(s.text);
  count++;gold+=s.arcs.size;goldCases+=s.cases.size;complete+=parsed.length===1&&parsed[0].status==='complete';
  for(const sent of parsed)for(const g of sent.trees.length?[sent]:sent.fragments){
   if(!g.trees.length)continue;
   groups.push({sentence:index,candidates:g.trees.map((t,rank)=>({v:encode(featuresV2(t,rank,positions)),...treeLabels(t,s)}))});
  }
  if(count%200===0)console.error('Shard '+shard+': '+count+' sentences');
 }
 const out={schema:2,revision,policy,corpus:path.basename(corpus),workers,shard,sentences:count,complete,gold,goldCases,groupCount:groups.length,names,groups};
 await fs.writeFile(path.join(directory,'shard-'+shard+'.json'),JSON.stringify(out));
 console.log('Shard '+shard+': '+count+' sentences, '+groups.length+' groups');
}
