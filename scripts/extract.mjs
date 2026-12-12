// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {parseConllu,treeLabels} from '../lib/conllu.mjs';
import {features} from '../lib/features.mjs';
const [corpus,output,limitArg,extension='../web_extension']=process.argv.slice(2);
if(!corpus||!output)throw Error('Usage: npm run extract -- <conllu> <cache.json> [sample-size] [extension-root]');
const limit=limitArg?Number(limitArg):Infinity;
if(!(limit>0))throw Error('Invalid sample size');
const root=path.resolve(extension),source=path.join(root,'src');
const revision=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dirty=execFileSync('git',['-C',root,'status','--porcelain','--untracked-files=no','--','src/lex'],{encoding:'utf8'}).trim();
if(dirty)throw Error('Parser sources must be committed: '+dirty);
const previousFetch=globalThis.fetch;
globalThis.fetch=async url=>{
  const u=new URL(url);
  if(u.protocol!=='file:')throw Error('Unexpected parser fetch '+u);
  return {ok:true,text:()=>fs.readFile(u,'utf8')};
};
let parser;
try{
 parser=await import(pathToFileURL(path.join(source,'lex/syntax/arabic.js')).href);
 await parser.prepareArabicSyntax();
}finally{globalThis.fetch=previousFetch;}
const sentences=parseConllu(await fs.readFile(corpus,'utf8'));
const count=Math.min(limit,sentences.length),groups=[];let complete=0,gold=0,goldCases=0;
for(let j=0;j<count;j++){
 const index=Math.floor(j*sentences.length/count),s=sentences[index],parsed=parser.analyzeArabicSyntax(s.text);
 gold+=s.arcs.size;goldCases+=s.cases.size;
 complete+=parsed.length===1&&parsed[0].status==='complete';
 for(const sentence of parsed)for(const group of sentence.trees.length?[sentence]:sentence.fragments){
  if(!group.trees.length)continue;
  groups.push({sentence:index,candidates:group.trees.map((t,rank)=>({x:features(t,rank,s.tokens),...treeLabels(t,s)}))});
 }
 if((j+1)%100===0)console.error('Extracted '+(j+1)+'/'+count+' sentences');
}
await fs.mkdir(path.dirname(output),{recursive:true});
await fs.writeFile(output,JSON.stringify({schema:1,revision,corpus:path.basename(corpus),sentences:count,complete,gold,goldCases,groups}));
console.log(JSON.stringify({revision,corpus:path.basename(corpus),sentences:count,complete,gold,goldCases,groups:groups.length,output}));
