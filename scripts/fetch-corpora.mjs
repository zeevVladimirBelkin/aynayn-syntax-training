// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
export const sources = {
  'padt-train': ['UD_Arabic-PADT','ar_padt-ud-train.conllu','8ff723a058b4e164ead11e91109125bd45dc6136'],
  'padt-dev': ['UD_Arabic-PADT','ar_padt-ud-dev.conllu','c2fba0cb39cf10a5e9b09a3bb83d9bcfd9f73e2d'],
  'padt-test': ['UD_Arabic-PADT','ar_padt-ud-test.conllu','a2684675edf31170ed1cc80798009a55bce58264'],
  'pud-test': ['UD_Arabic-PUD','ar_pud-ud-test.conllu','075361d5425ea0d43ff6b4f5459a306e26df6fbf']
};
export function blobHash(bytes) {
  return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
}
const wanted = process.argv.slice(2);
await fs.mkdir('corpora',{recursive:true});
for (const key of wanted.length?wanted:Object.keys(sources)) {
  if (!Object.hasOwn(sources,key)) throw Error('Unknown corpus: '+key);
  const [repo,name,sha] = sources[key], dest=path.join('corpora',name);
  const existing=await fs.readFile(dest).catch(()=>null);
  if (existing && blobHash(existing)===sha) { console.log(key+' verified'); continue; }
  const sibling=await fs.readFile(path.join('../web_extension/.tmp-tashkeel-corpus','syntax-ud217-'+name)).catch(()=>null);
  if (sibling && blobHash(sibling)===sha) await fs.writeFile(dest,sibling);
  else {
    const url='https://raw.githubusercontent.com/UniversalDependencies/'+repo+'/r2.17/'+name;
    const temp=dest+'.download';
    execFileSync('curl',['--fail','--location','--retry','2','--silent','--show-error','--output',temp,url],{stdio:'inherit'});
    const bytes=await fs.readFile(temp);
    if(blobHash(bytes)!==sha) throw Error('Unexpected blob: '+url);
    await fs.rename(temp,dest);
  }
  console.log(key+' '+sha);
}
