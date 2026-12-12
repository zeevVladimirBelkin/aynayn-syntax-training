// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Copyright (c) 2026 Zeev Belkin.
const udCase={Nom:'nominative',Acc:'accusative',Gen:'genitive'};
const nominals=new Set(['NOUN','PROPN','ADJ','NUM']);
export const roleMap={
 adjective:'amod',adverb:'advmod',apposition:'appos',auxiliary:'aux','clausal-complement':'ccomp','clausal-subject':'csubj','clausal-modifier':'advcl',conjunct:'conj',copula:'cop',coordinator:'cc',demonstrative:'det',marker:'mark',modifier:'nmod',negation:'advmod',numeral:'nummod','counted-noun':'nmod',object:'obj',oblique:'obl',parataxis:'parataxis',particle:'advmod',possessor:'nmod',preposition:'case','relative-clause':'acl',subject:'nsubj'
};
export function parseConllu(data) {
  const sentences=[];
  for(const block of data.replace(/^\uFEFF/,'').split(/\r?\n\s*\r?\n/)){
    const entries=block.split(/\r?\n/).filter(l=>/^\d+(?:-\d+)?\t/.test(l)).map(l=>l.split('\t'));
    if(!entries.length)continue;
    const words=new Map(),tokens=[];let text='',last=0;
    for(const [id,form,,pos,,feats,head,relation,,misc] of entries){
      const [a,b]=id.split('-').map(Number);
      if(b!==undefined||a>last){
        const bare=form.replace(/[\u064b-\u0652\u0670]/gu,'');
        const start=text.length,end=start+bare.length;
        const prev=tokens.at(-1);
        if(prev?.end===start&&/[\p{L}\p{M}\p{Nd}]/u.test(text.at(-1))&&/^[\p{L}\p{Nd}]/u.test(bare)){
          prev.end=end;prev.last=b??a;
        }else tokens.push({start,end,first:a,last:b??a});
        text+=bare+(misc?.split('|').includes('SpaceAfter=No')?'':' ');
        last=b??a;
      }
      if(b===undefined)words.set(a,{pos,head:Number(head),relation:relation.split(':')[0],case:udCase[/(?:^|\|)Case=([^|]+)/.exec(feats)?.[1]]});
    }
    const surface=new Map(),cases=new Map(),arcs=new Set();
    for(const t of tokens){
      const c=[];t.punctuation=true;
      for(let i=t.first;i<=t.last;i++){
        const w=words.get(i); if(!w)throw Error('Missing token '+i);
        surface.set(i,t);t.punctuation&&=w.pos==='PUNCT';
        if(nominals.has(w.pos)&&w.case)c.push(w.case);
      }
      if(c.length===1)cases.set(t.first,c[0]);
    }
    for(const [id,w] of words){const h=surface.get(w.head),d=surface.get(id);if(h&&h!==d&&!h.punctuation&&w.pos!=='PUNCT')arcs.add(h.first+'>'+d.first+':'+w.relation);}
    sentences.push({text:text.trimEnd(),tokens,arcs,cases});
  }
  return sentences;
}
export function treeLabels(tree,sentence){
  const arcs=new Set(),cases=new Map();let unaligned=0;
  const nominal=new Set(['noun','proper-noun','adjective','participle','nominal','numeral']);
  function visit(node){
    const h=sentence.tokens.find(t=>t.start<=node.start&&t.end>=node.end);
    if(h&&nominal.has(node.partOfSpeech)&&node.features?.expectedCase){
      const c=cases.get(h.first)??new Set();c.add(node.features.expectedCase);cases.set(h.first,c);
    }
    for(const e of node.dependents){
      const d=visit(e.node);
      if(!h||!d)unaligned++;
      else if(h!==d&&!h.punctuation&&!d.punctuation)arcs.add(h.first+'>'+d.first+':'+(roleMap[e.role]??e.role));
    }
    return h;
  }
  visit(tree);
  let correct=0,caseCorrect=0,caseAttempted=0;
  for(const a of arcs)correct+=sentence.arcs.has(a);
  for(const [id,c] of cases)if(sentence.cases.has(id)){caseAttempted++;caseCorrect+=c.size===1&&c.has(sentence.cases.get(id));}
  return {correct,predicted:arcs.size+unaligned,caseCorrect,caseAttempted};
}
