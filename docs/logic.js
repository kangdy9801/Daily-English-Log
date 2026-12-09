export function today(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function validateResult(data){if(!data||!Array.isArray(data.sentences)||!data.sentences.length||data.sentences.length>100||!data.sentences.every(s=>s&&['original','corrected','ipa','grammar'].every(k=>typeof s[k]==='string'&&s[k].length<=12000)&&s.original.trim()&&s.corrected.trim()))throw Error('교정 결과 형식 오류');return data.sentences;}
// Word/punctuation token LCS, bounded to prevent quadratic work on long sentences.
export function diff(a,b){const tokenize=s=>s.match(/\s+|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu)||[];const x=tokenize(a),y=tokenize(b);if(x.length*y.length>100000)return {before:[{text:a,changed:a!==b}],after:[{text:b,changed:a!==b}]};const n=x.length,m=y.length,t=Array.from({length:n+1},()=>new Uint16Array(m+1));for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)t[i][j]=x[i]===y[j]?1+t[i+1][j+1]:Math.max(t[i+1][j],t[i][j+1]);let i=0,j=0,before=[],after=[];while(i<n||j<m){if(i<n&&j<m&&x[i]===y[j]){before.push({text:x[i++],changed:false});after.push({text:y[j++],changed:false});}else if(j===m||(i<n&&t[i+1][j]>=t[i][j+1]))before.push({text:x[i++],changed:true});else after.push({text:y[j++],changed:true});}return {before,after};}

// ---- Calendar helpers ----
const pad=n=>String(n).padStart(2,'0');
// Cells for a Sunday-first month view: 'YYYY-MM-DD' strings, null for padding cells.
export function monthGrid(year,month){const lead=new Date(year,month-1,1).getDay(),days=new Date(year,month,0).getDate();const cells=Array(lead).fill(null);for(let d=1;d<=days;d++)cells.push(`${year}-${pad(month)}-${pad(d)}`);while(cells.length%7)cells.push(null);return cells;}
export function shiftMonth(ym,delta){const [y,m]=ym.split('-').map(Number);const d=new Date(y,m-1+delta,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`;}
// [['2026-12', 3], ['2026-11', 5]] newest month first.
export function monthCounts(dates){const c=new Map();for(const d of dates){const ym=String(d).slice(0,7);c.set(ym,(c.get(ym)||0)+1);}return [...c].sort((a,b)=>b[0].localeCompare(a[0]));}

// ---- Study notes: collect grammar points and vocabulary from all saved diaries ----
const txt=v=>typeof v==='string'?v.trim():'';
const keyOf=s=>s.toLowerCase().replace(/[’']/g,"'").replace(/\s+/g,' ').trim();
// 일기 하나의 핵심 문법 전체: 전체 핵심 문법(grammarPoints) + 문장별 핵심 문법(review.grammarNotes), 같은 패턴은 한 번만
export function diaryGrammar(sentences){const out=[],seen=new Set();if(!Array.isArray(sentences))return out;
 const add=p=>{const pattern=txt(p?.pattern);if(!pattern||!txt(p?.meaning))return;const k=keyOf(pattern);if(seen.has(k))return;seen.add(k);out.push({pattern,meaning:txt(p.meaning),explanation:txt(p.explanation),example:txt(p.example),translation:txt(p.translation),pronunciationKo:txt(p.pronunciationKo)});};
 (Array.isArray(sentences[0]?.grammarPoints)?sentences[0].grammarPoints:[]).forEach(add);
 for(const s of sentences)(Array.isArray(s?.review?.grammarNotes)?s.review.grammarNotes:[]).forEach(add);
 return out;}
export function collectStudy(rows){
 const grammar=new Map(),vocab=new Map();let diaryCount=0;
 const sorted=[...(rows||[])].filter(r=>r&&r.diary_date).sort((a,b)=>String(a.diary_date).localeCompare(String(b.diary_date)));
 for(const r of sorted){
  const first=Array.isArray(r.sentences)?r.sentences[0]:null;if(!first)continue;
  const points=diaryGrammar(r.sentences),words=Array.isArray(first.vocabulary)?first.vocabulary:[];
  if(points.length||words.length)diaryCount++;
  for(const p of points){const pattern=txt(p?.pattern);if(!pattern)continue;const k=keyOf(pattern);
   const g=grammar.get(k)||{pattern,meaning:'',explanation:'',examples:[],dates:[]};
   g.meaning=txt(p.meaning)||g.meaning;g.explanation=txt(p.explanation)||g.explanation;
   const ex=txt(p.example);if(ex&&!g.examples.some(e=>e.text===ex))g.examples.push({text:ex,translation:txt(p.translation),date:r.diary_date});
   if(!g.dates.includes(r.diary_date))g.dates.push(r.diary_date);grammar.set(k,g);}
  for(const w of words){const word=txt(w?.word);if(!word)continue;const k=keyOf(word);
   const v=vocab.get(k)||{word,pronunciationKo:'',meaning:'',dates:[]};
   v.pronunciationKo=txt(w.pronunciationKo)||v.pronunciationKo;v.meaning=txt(w.meaning)||v.meaning;
   if(!v.dates.includes(r.diary_date))v.dates.push(r.diary_date);vocab.set(k,v);}
 }
 return {grammar:[...grammar.values()],vocabulary:[...vocab.values()],diaryCount};
}
export function sortStudy(items,by,label){const last=x=>x.dates[x.dates.length-1]||'';const a=[...items];
 if(by==='abc')a.sort((x,y)=>label(x).localeCompare(label(y),'en',{sensitivity:'base'}));
 else if(by==='count')a.sort((x,y)=>y.dates.length-x.dates.length||last(y).localeCompare(last(x)));
 else a.sort((x,y)=>last(y).localeCompare(last(x))||label(x).localeCompare(label(y)));return a;}
export function matchesQuery(item,q){q=q.trim().toLowerCase();if(!q)return true;return JSON.stringify(item).toLowerCase().includes(q);}
export function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
// CSV with BOM so Excel opens Korean correctly.
export function toCSV(rows){return '﻿'+rows.map(r=>r.map(v=>{const s=String(v??'');return /[",\n\r]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}).join(',')).join('\r\n');}
const shortDate=d=>`${Number(d.slice(5,7))}/${Number(d.slice(8,10))}`;
export function datesLabel(dates){return dates.map(shortDate).join(', ');}
export const studyKey=s=>keyOf(String(s??''));
// Group items by the month they first appeared (dates[0]); newest month first, item order kept.
export function groupByMonth(items){const m=new Map();for(const x of items){const ym=String(x.dates[0]||'').slice(0,7)||'기타';if(!m.has(ym))m.set(ym,[]);m.get(ym).push(x);}return [...m].sort((a,b)=>b[0].localeCompare(a[0]));}
export const monthName=ym=>/^\d{4}-\d{2}$/.test(ym)?`${ym.slice(0,4)}년 ${Number(ym.slice(5))}월`:ym;
export function studyHtml(view,{title='My English Study Notes',period='전체 기간',generated='',known={g:new Set(),v:new Set()}}={}){
 const e=escapeHtml,gGroups=groupByMonth(view.grammar),vGroups=groupByMonth(view.vocabulary);let n=0;
 const mark=(set,k)=>set.has(k)?' <span class="ok">✓</span>':'';
 const g=gGroups.map(([ym,items])=>`<section class="grp" id="g-${e(ym)}"><h3 class="grp-h">${e(monthName(ym))} <span>${items.length}개</span></h3>${items.map(x=>`<article class="card"><h4><span class="no">${++n}</span>${e(x.pattern)}${mark(known.g,studyKey(x.pattern))}</h4>${x.meaning?`<p class="meaning">${e(x.meaning)}</p>`:''}${x.explanation?`<p>${e(x.explanation)}</p>`:''}${x.examples.length?`<ul>${x.examples.map(ex=>`<li><span class="en">${e(ex.text)}</span>${ex.translation?` <span class="ko">${e(ex.translation)}</span>`:''} <span class="date">${e(shortDate(ex.date))}</span></li>`).join('')}</ul>`:''}</article>`).join('')}</section>`).join('')||'<p class="muted">아직 모인 문법이 없습니다.</p>';
 n=0;
 const v=vGroups.length?`<table><thead><tr><th class="c-no">#</th><th>단어 / 표현</th><th>발음</th><th>뜻</th><th class="c-date">나온 날</th></tr></thead>${vGroups.map(([ym,items])=>`<tbody id="v-${e(ym)}"><tr class="grp-row"><td colspan="5">${e(monthName(ym))} · ${items.length}개</td></tr>${items.map(x=>`<tr><td class="c-no">${++n}</td><td class="en">${e(x.word)}${mark(known.v,studyKey(x.word))}</td><td>${e(x.pronunciationKo)}</td><td>${e(x.meaning)}</td><td class="date">${e(datesLabel(x.dates))}</td></tr>`).join('')}</tbody>`).join('')}</table>`:'<p class="muted">아직 모인 단어가 없습니다.</p>';
 const toc=(groups,prefix)=>groups.map(([ym,items])=>`<a href="#${prefix}-${e(ym)}">${e(monthName(ym))} (${items.length})</a>`).join(' · ');
 return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title><style>body{margin:0;background:#eeece8;color:#292927;font:14px/1.6 system-ui,sans-serif}main{max-width:820px;margin:24px auto;padding:44px;background:#fff}h1{font:normal 34px/1.2 Georgia,serif;margin:0 0 4px}h2{font-size:18px;border-top:2px solid #292927;padding-top:18px;margin-top:36px}.toc{font-size:12px;color:#716e68;margin:-6px 0 10px}.toc a{color:#3b5a8a;text-decoration:none}.grp-h{font-size:13px;color:#716e68;letter-spacing:.04em;border-bottom:1px solid #e5e2dc;padding-bottom:6px;margin:26px 0 4px}.grp-h span{font-weight:400}h4{font:18px/1.4 Georgia,serif;margin:0}.no{display:inline-block;min-width:26px;font:11px system-ui;color:#a09c94}.ok{color:#285c43;font:12px system-ui}.muted,.date{color:#716e68;font-size:12px}.meaning{color:#b33130;font-weight:600;margin:2px 0 2px 26px}.card{padding:10px 0;border-bottom:1px dashed #e5e2dc;break-inside:avoid}.card p{margin:4px 0 4px 26px}ul{margin:4px 0 0 26px;padding-left:16px}.en{font-family:Georgia,serif}.ko{color:#716e68;font-size:12px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #eeece8;padding:6px 5px}th{background:#f7f7f5}.c-no{width:34px;color:#a09c94}.c-date{width:18%}.grp-row td{background:#faf9f6;font-weight:600;color:#716e68;font-size:12px;padding-top:12px}tr{break-inside:avoid}@media print{body{background:#fff}main{margin:0;padding:0}.toc{display:none}}@media(max-width:600px){main{margin:0;padding:22px}}</style></head><body><main><p class="muted">STUDY NOTES · ${e(period)}${generated?` · ${e(generated)} 저장`:''}</p><h1>${e(title)}</h1><p class="muted">일기 ${view.diaryCount}편 · 문법 ${view.grammar.length}개 · 단어 ${view.vocabulary.length}개 · ✓ = 외운 항목</p><h2>1. 핵심 문법 · 표현</h2><p class="toc">${toc(gGroups,'g')}</p>${g}<h2>2. 단어 · 표현</h2><p class="toc">${toc(vGroups,'v')}</p>${v}</main></body></html>`;
}
