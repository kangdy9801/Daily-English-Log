import test from 'node:test';import assert from 'node:assert/strict';import {today,diff,validateResult} from '../docs/logic.js';
test('local calendar date',()=>assert.equal(today(new Date(2026,10,25)),'2026-11-25'));
test('word diff reconstructs original and correction',()=>{const a='I study English.',b='I studied English.';const d=diff(a,b);assert.equal(d.before.map(x=>x.text).join(''),a);assert.equal(d.after.map(x=>x.text).join(''),b);assert.equal(d.before.filter(x=>x.changed).map(x=>x.text).join(''),'study');assert.equal(d.after.filter(x=>x.changed).map(x=>x.text).join(''),'studied');});
test('empty or unchanged diff',()=>{assert.deepEqual(diff('',''),{before:[],after:[]});assert.ok(diff('Hello.','Hello.').before.every(x=>!x.changed));});
test('result validation',()=>{assert.throws(()=>validateResult({sentences:[]}));const s={original:'Hi.',corrected:'Hi.',ipa:'/haɪ/',grammar:'올바른 표현'};assert.deepEqual(validateResult({sentences:[s]}),[s]);});
import {monthGrid,shiftMonth,monthCounts,collectStudy,sortStudy,toCSV,escapeHtml,studyHtml} from '../docs/logic.js';
test('month grid starts on Sunday and pads weeks',()=>{const g=monthGrid(2026,11);assert.equal(g[0],'2026-11-01');assert.equal(g.length%7,0);const d=monthGrid(2026,12);assert.equal(d.indexOf('2026-12-01'),2);assert.equal(d.filter(Boolean).length,31);});
test('shift month across years',()=>{assert.equal(shiftMonth('2026-12',1),'2027-01');assert.equal(shiftMonth('2026-01',-1),'2025-12');});
test('month counts newest first',()=>assert.deepEqual(monthCounts(['2026-11-25','2026-12-09','2026-11-26']),[['2026-12',1],['2026-11',2]]));
test('collect study notes dedupes across diaries',()=>{
 const gp=(pattern,example)=>({pattern,meaning:'뜻',explanation:'설명',example,translation:'번역'});
 const rows=[
  {diary_date:'2026-12-09',sentences:[{grammarPoints:[gp('seem to be + 동사-ing','X seemed to be heading to class.')],vocabulary:[{word:'head to',pronunciationKo:'헤드 투',meaning:'~로 향하다'}]}]},
  {diary_date:'2026-11-25',sentences:[{grammarPoints:[gp('Seem to be  + 동사-ing','He seems to be sleeping.')],vocabulary:[{word:'Head to',pronunciationKo:'헤드 투',meaning:'~로 향하다'},{word:'approach',pronunciationKo:'어프로치',meaning:'다가오다'}]}]},
  {diary_date:'2026-11-20',sentences:[{original:'a',corrected:'a',ipa:'',grammar:'old'}]},
 ];
 const s=collectStudy(rows);assert.equal(s.diaryCount,2);assert.equal(s.grammar.length,1);assert.equal(s.grammar[0].examples.length,2);assert.deepEqual(s.grammar[0].dates,['2026-11-25','2026-12-09']);
 assert.equal(s.vocabulary.length,2);const sorted=sortStudy(s.vocabulary,'count',x=>x.word);assert.equal(sorted[0].dates.length,2);
 assert.deepEqual(sortStudy(s.vocabulary,'abc',x=>x.word).map(x=>x.word),['approach','Head to']);
 const html=studyHtml({...s,vocabulary:s.vocabulary});assert.ok(html.includes('seem to be')||html.includes('Seem to be'));});
test('csv and html escaping',()=>{assert.equal(toCSV([['a,b','x"y']]),'﻿"a,b","x""y"');assert.equal(escapeHtml('<b>&"'),'&lt;b&gt;&amp;&quot;');});
import {groupByMonth,monthName} from '../docs/logic.js';
test('group by first-appearance month, newest first',()=>{const g=groupByMonth([{dates:['2026-11-02','2026-12-01']},{dates:['2026-12-03']},{dates:['2026-11-20']}]);assert.deepEqual(g.map(([m,i])=>[m,i.length]),[['2026-12',1],['2026-11',2]]);assert.equal(monthName('2026-12'),'2026년 12월');});

import {diaryGrammar} from '../docs/logic.js';
test('diary grammar merges whole-diary and per-sentence notes without repeats',()=>{
 const n=(pattern)=>({pattern,meaning:'뜻',explanation:'설명',example:'ex',translation:'번역'});
 const sentences=[{grammarPoints:[n('used to + 동사원형')],review:{grammarNotes:[n('Used to  + 동사원형'),n('end up -ing')]}},{review:{grammarNotes:[n('be about to + 동사원형'),{pattern:'',meaning:'x'}]}},{}];
 assert.deepEqual(diaryGrammar(sentences).map(x=>x.pattern),['used to + 동사원형','end up -ing','be about to + 동사원형']);
 const s=collectStudy([{diary_date:'2026-12-09',sentences}]);assert.equal(s.grammar.length,3);});
