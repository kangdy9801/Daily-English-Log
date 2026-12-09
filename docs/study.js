import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import {SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY} from './config.js';
import {today, collectStudy, sortStudy, matchesQuery, datesLabel, studyHtml, toCSV, groupByMonth, monthName, studyKey} from './logic.js?v=2';

const PAGE = 30;                       // items rendered per "더 보기"
const $ = id => document.getElementById(id);
const status = (s, bad = false) => { $('status').textContent = s; $('status').classList.toggle('error', bad); };
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const configured = !SUPABASE_URL.includes('YOUR-PROJECT') && !SUPABASE_PUBLISHABLE_KEY.includes('YOUR-');
const store = {get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }};

let rows = [], allStudy = {grammar: [], vocabulary: []};
let tab = store.get('study.tab', 'grammar');
let limit = PAGE;
let expandAll = false;
const TABS = {grammar: 'tabGrammar', gdone: 'tabGDone', vocab: 'tabVocab', done: 'tabDone'};
if (!TABS[tab]) tab = 'grammar';
const isGrammarTab = () => tab === 'grammar' || tab === 'gdone';
const isDoneTab = () => tab === 'gdone' || tab === 'done';

// "외웠어요" marks live in Supabase (table study_known) so every device shows the same.
// This browser keeps a copy only to draw the page instantly before the DB answers.
let db, user, synced = false;
const known = {g: new Set(store.get('study.known.g', [])), v: new Set(store.get('study.known.v', []))};
const cacheKnown = () => { store.set('study.known.g', [...known.g]); store.set('study.known.v', [...known.v]); };
const missingTable = e => e?.code === '42P01' || e?.code === 'PGRST205' || /study_known/.test(e?.message || '') && /(does not exist|could not find)/i.test(e?.message || '');
const SYNC_HELP = '체크가 이 브라우저에만 저장되고 있어요. 모든 기기에서 맞추려면 Supabase SQL Editor에서 supabase/setup.sql을 한 번 실행해 주세요.';

async function loadKnown() {
  const got = {g: new Set(), v: new Set()};
  for (let from = 0; ; from += 1000) {
    const {data, error} = await db.from('study_known').select('kind,item_key').eq('user_id', user.id).range(from, from + 999);
    if (error) throw error;
    for (const r of data) got[r.kind]?.add(r.item_key);
    if (data.length < 1000) break;
  }
  // One time per browser: send up the checks made before syncing existed.
  if (!store.get('study.known.migrated', false)) {
    const up = [];
    for (const kind of ['g', 'v']) for (const k of known[kind]) if (!got[kind].has(k)) { up.push({user_id: user.id, kind, item_key: k}); got[kind].add(k); }
    for (let i = 0; i < up.length; i += 500) {
      const {error} = await db.from('study_known').upsert(up.slice(i, i + 500), {onConflict: 'user_id,kind,item_key', ignoreDuplicates: true});
      if (error) throw error;
    }
    store.set('study.known.migrated', true);
  }
  known.g = got.g; known.v = got.v; cacheKnown(); synced = true;
}

// Flip one mark: show it at once, then save; undo on the screen if saving fails.
async function setKnown(type, k, on) {
  on ? known[type].add(k) : known[type].delete(k); cacheKnown();
  if (!synced) return true;
  const {error} = on
    ? await db.from('study_known').upsert({user_id: user.id, kind: type, item_key: k}, {onConflict: 'user_id,kind,item_key', ignoreDuplicates: true})
    : await db.from('study_known').delete().eq('user_id', user.id).eq('kind', type).eq('item_key', k);
  if (!error) return true;
  on ? known[type].delete(k) : known[type].add(k); cacheKnown(); render();
  status('저장하지 못했어요: ' + (error.message || error) + ' (인터넷 연결을 확인해 주세요)', true);
  return false;
}
// Move a row to the other tab: fade it out, then redraw.
function moved(node, on, label) {
  node.classList.add('leaving'); setTimeout(render, 220);
  const done = tab === 'vocab' || tab === 'done' ? '단어 · 표현 완료' : '핵심 문법 · 표현 완료', todo = done.replace(' 완료', '');
  status(on ? `"${label}" → ${done}로 옮겼어요.` : `"${label}" → ${todo}으로 되돌렸어요.`);
}
for (const id of ['sort', 'group']) { const v = store.get('study.' + id, null); if (v) $(id).value = v; }

function speak(s) {
  if (!('speechSynthesis' in window)) return status('이 브라우저는 음성 재생을 지원하지 않습니다.', true);
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(s); u.lang = 'en-US'; u.rate = 0.9;
  const v = speechSynthesis.getVoices().find(v => v.lang === 'en-US' && v.localService); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
const listen = text => { const b = el('button', '▶', 'listen mini'); b.type = 'button'; b.title = '듣기'; b.setAttribute('aria-label', `${text} 듣기`); b.onclick = e => { e.preventDefault(); e.stopPropagation(); speak(text); }; return b; };
function knownToggle(type, label, node) {
  const k = studyKey(label), b = el('button', '', 'known-btn'); b.type = 'button';
  const paint = () => { const on = known[type].has(k); b.textContent = on ? '✓ 외웠어요 (되돌리기)' : '외웠어요'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); };
  b.onclick = async e => { e.preventDefault(); e.stopPropagation(); const on = !known[type].has(k); on ? known[type].add(k) : known[type].delete(k); paint(); moved(node, on, label); await setKnown(type, k, on); };
  paint(); return b;
}

// month filter -> collect -> search -> sort, then split each list into 외울 것 / 완료
function view() {
  const month = $('month').value, q = $('search').value, by = $('sort').value;
  const data = collectStudy(month ? rows.filter(r => r.diary_date.startsWith(month + '-')) : rows);
  const grammarAll = sortStudy(data.grammar.filter(x => matchesQuery(x, q)), by, x => x.pattern);
  const vocabAll = sortStudy(data.vocabulary.filter(x => matchesQuery(x, q)), by, x => x.word);
  const isG = x => known.g.has(studyKey(x.pattern)), isV = x => known.v.has(studyKey(x.word));
  return {
    diaryCount: data.diaryCount,
    totalG: data.grammar.length, totalV: data.vocabulary.length,
    grammarAll, vocabAll,
    grammarTodo: grammarAll.filter(x => !isG(x)), grammarDone: grammarAll.filter(isG),
    vocabTodo: vocabAll.filter(x => !isV(x)), vocabDone: vocabAll.filter(isV),
    period: month ? monthName(month) : '전체 기간', month,
  };
}

// Split the visible slice into month groups, but show each group's full count.
function sections(list) {
  const shown = list.slice(0, limit);
  if ($('group').value !== 'month') return [[null, shown, list.length]];
  const totals = new Map(groupByMonth(list).map(([ym, items]) => [ym, items.length]));
  return groupByMonth(shown).map(([ym, items]) => [ym, items, totals.get(ym)]);
}

function renderStats(v) {
  const s = $('stats'); s.replaceChildren();
  const tile = (n, label) => { const t = el('div', undefined, 'stat'); t.append(el('strong', String(n)), el('span', label)); return t; };
  const {grammar: allG, vocabulary: allV} = allStudy;
  const learned = allG.filter(x => known.g.has(studyKey(x.pattern))).length + allV.filter(x => known.v.has(studyKey(x.word))).length;
  s.append(tile(v.diaryCount, '교정받은 일기'), tile(v.totalG, '문법 · 표현'), tile(v.totalV, '단어'), tile(`${learned}/${allG.length + allV.length}`, '외운 항목'));
}

function renderGrammar(list, root) {
  if (!list.length) return root.append(el('p', emptyText('문법'), 'hint empty'));
  let n = 0;
  for (const [ym, items, total] of sections(list)) {
    const sec = el('section', undefined, 'group');
    if (ym) sec.append(groupHead(ym, total));
    for (const x of items) {
      n++;
      const d = el('details', undefined, 'g-item'); d.open = expandAll;
      if (known.g.has(studyKey(x.pattern))) d.classList.add('is-known');
      const sum = el('summary');
      const main = el('div', undefined, 'g-main');
      main.append(el('span', x.pattern, 'g-pattern'), el('span', x.meaning, 'g-meaning'));
      const meta = el('div', undefined, 'g-meta');
      if (x.dates.length > 1) meta.append(el('span', `${x.dates.length}회`, 'badge'));
      meta.append(el('span', datesLabel([x.dates[x.dates.length - 1]]), 'date-tag'));
      sum.append(el('span', String(n), 'item-no'), main, meta);
      d.append(sum);
      const body = el('div', undefined, 'g-body');
      if (x.explanation) body.append(el('p', x.explanation, 'explain'));
      const ul = el('ul', undefined, 'example-list');
      x.examples.forEach((ex, i) => {
        const li = el('li'); if (i >= 3) li.hidden = true;
        const line = el('div'); line.append(el('span', ex.text, 'en'), listen(ex.text));
        li.append(line); if (ex.translation) li.append(el('div', ex.translation, 'translation'));
        li.append(el('div', `${ex.date} 일기`, 'date-tag')); ul.append(li);
      });
      if (x.examples.length) body.append(ul);
      const foot = el('div', undefined, 'g-foot');
      if (x.examples.length > 3) { const b = el('button', `예문 ${x.examples.length - 3}개 더 보기`, 'text-btn'); b.type = 'button'; b.onclick = () => { ul.querySelectorAll('li[hidden]').forEach(li => li.hidden = false); b.remove(); }; foot.append(b); }
      foot.append(knownToggle('g', x.pattern, d));
      body.append(foot); d.append(body); sec.append(d);
    }
    root.append(sec);
  }
}

function renderVocab(list, root) {
  if (!list.length) return root.append(el('p', emptyText('단어'), 'hint empty'));
  const t = el('table', undefined, 'study-table vocab-table'), head = el('tr');
  [['', 'c-check'], ['단어 / 표현', 'c-word'], ['한국어 발음', 'c-pron'], ['뜻', 'c-mean'], ['나온 날', 'c-date']].forEach(([x, c]) => head.append(el('th', x, c)));
  const thead = el('thead'); thead.append(head); t.append(thead);
  for (const [ym, items, total] of sections(list)) {
    const body = el('tbody');
    if (ym) { const tr = el('tr', undefined, 'group-row'), td = el('td'); td.colSpan = 5; td.append(groupHead(ym, total, 'span')); tr.append(td); body.append(tr); }
    for (const x of items) {
      const tr = el('tr'); if (known.v.has(studyKey(x.word))) tr.classList.add('is-known');
      const check = el('td', undefined, 'c-check'), b = el('button', '', 'check-btn'); b.type = 'button';
      const k = studyKey(x.word);
      const paint = () => { const on = known.v.has(k); b.textContent = on ? '✓' : ''; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = on ? '체크 해제 (단어 · 표현으로 되돌리기)' : '외웠으면 체크 (완료로 옮기기)'; b.setAttribute('aria-label', `${x.word} ${b.title}`); tr.classList.toggle('is-known', on); };
      b.onclick = async () => { const on = !known.v.has(k); on ? known.v.add(k) : known.v.delete(k); paint(); moved(tr, on, x.word); await setKnown('v', k, on); };
      paint(); check.append(b);
      const word = el('td', undefined, 'c-word'); const w = el('div', undefined, 'w-line'); w.append(el('span', x.word, 'en'), listen(x.word)); word.append(w, el('div', x.pronunciationKo, 'pron-inline'));
      tr.append(check, word, el('td', x.pronunciationKo, 'c-pron'), el('td', x.meaning, 'c-mean'), el('td', `${datesLabel(x.dates.slice(-2))}${x.dates.length > 2 ? ' …' : ''}${x.dates.length > 1 ? ` · ${x.dates.length}회` : ''}`, 'c-date date-tag'));
      body.append(tr);
    }
    t.append(body);
  }
  root.append(t);
}

function groupHead(ym, total, tag = 'h3') { const h = el(tag, undefined, 'group-head'); h.append(el('span', monthName(ym)), el('span', ` · ${total}개`, 'hint')); return h; }
function emptyText(kind) {
  if ($('search').value.trim()) return `"${$('search').value.trim()}"에 맞는 ${kind}가 없어요.`;
  if (tab === 'done') return '아직 완료한 단어가 없어요. 단어 · 표현에서 ☐를 체크하면 여기로 옮겨져요.';
  if (tab === 'gdone') return '아직 완료한 문법이 없어요. 핵심 문법 · 표현에서 항목을 펼쳐 "외웠어요"를 누르면 여기로 옮겨져요.';
  if (tab === 'vocab' && allStudy.vocabulary.length) return '모든 단어를 외웠어요! 🎉 체크한 단어는 "단어 · 표현 완료"에 있어요.';
  if (tab === 'grammar' && allStudy.grammar.length) return '모든 문법을 외웠어요! 🎉 외운 문법은 "핵심 문법 · 표현 완료"에 있어요.';
  return `아직 모인 ${kind}가 없어요. 일기를 AI로 교정하고 저장하면 여기에 쌓여요.`;
}

function render() {
  const v = view(), isG = isGrammarTab();
  const list = {grammar: v.grammarTodo, gdone: v.grammarDone, vocab: v.vocabTodo, done: v.vocabDone}[tab];
  renderStats(v);
  $('gCount').textContent = v.grammarTodo.length; $('gdCount').textContent = v.grammarDone.length;
  $('vCount').textContent = v.vocabTodo.length; $('dCount').textContent = v.vocabDone.length;
  for (const [t, id] of Object.entries(TABS)) { $(id).classList.toggle('active', t === tab); $(id).setAttribute('aria-selected', t === tab); }
  for (const id of ['grammarPanel', 'vocabPanel']) $(id).classList.toggle('done-list', isDoneTab());
  $('grammarPanel').hidden = !isG; $('vocabPanel').hidden = isG;
  const root = isG ? $('grammarPanel') : $('vocabPanel'); root.replaceChildren();
  isG ? renderGrammar(list, root) : renderVocab(list, root);
  const shown = Math.min(limit, list.length);
  $('summary').textContent = list.length ? `${v.period} · ${list.length}개 중 ${shown}개 표시` : v.period;
  $('toggleAll').hidden = !isG || !list.length; $('toggleAll').textContent = expandAll ? '모두 접기' : '모두 펼치기';
  $('more').hidden = shown >= list.length;
  $('more').textContent = `더 보기 (${shown} / ${list.length})`;
}

const reset = () => { limit = PAGE; render(); };
for (const [t, id] of Object.entries(TABS)) $(id).onclick = () => { tab = t; store.set('study.tab', tab); reset(); };
for (const id of ['month', 'sort', 'group']) $(id).onchange = () => { if (id !== 'month') store.set('study.' + id, $(id).value); reset(); };
let timer; $('search').oninput = () => { clearTimeout(timer); timer = setTimeout(reset, 150); };
$('more').onclick = () => { limit += PAGE; render(); };
$('toggleAll').onclick = () => { expandAll = !expandAll; document.querySelectorAll('#grammarPanel details').forEach(d => d.open = expandAll); $('toggleAll').textContent = expandAll ? '모두 접기' : '모두 펼치기'; };

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Every download first asks: 전체 / 외울 것만 / 외운 것만.
const SCOPE = {all: ['전체', 'all'], todo: ['외울 것만', 'todo'], done: ['외운 것만', 'done']};
function pick(v, kind, words) {
  const n = (g, w) => words ? `단어 ${w.length}개` : `문법 ${g.length}개 · 단어 ${w.length}개`;
  $('scopeTitle').textContent = `${kind} — 무엇을 내려받을까요?`;
  $('scopeHint').textContent = `${v.period}${$('search').value.trim() ? ` · 검색 "${$('search').value.trim()}"` : ''} 기준이에요.`;
  $('scAll').textContent = n(v.grammarAll, v.vocabAll); $('scTodo').textContent = n(v.grammarTodo, v.vocabTodo); $('scDone').textContent = n(v.grammarDone, v.vocabDone);
  const dlg = $('scopeDialog');
  return new Promise(res => { dlg.onclose = () => res(SCOPE[dlg.returnValue] ? dlg.returnValue : null); dlg.returnValue = ''; dlg.showModal(); });
}
const scoped = (v, s) => ({...v,
  grammar: {all: v.grammarAll, todo: v.grammarTodo, done: v.grammarDone}[s],
  vocabulary: {all: v.vocabAll, todo: v.vocabTodo, done: v.vocabDone}[s]});
const suffix = (v, s) => `${v.month || 'all'}-${SCOPE[s][1]}-${today()}`;
const notesHtml = (v, s) => studyHtml(scoped(v, s), {period: `${v.period} · ${SCOPE[s][0]}`, generated: today(), known});

$('dlHtml').onclick = async () => {
  const v = view(), s = await pick(v, '정리본 (HTML)'); if (!s) return;
  download(`english-study-notes-${suffix(v, s)}.html`, notesHtml(v, s), 'text/html;charset=utf-8');
  status(`정리본(${SCOPE[s][0]})을 다운로드했어요. 파일을 열어 인쇄하면 PDF로도 저장할 수 있어요.`);
};
$('dlCsv').onclick = async () => {
  const v = view(), s = await pick(v, '단어장 CSV', true); if (!s) return;
  const list = scoped(v, s).vocabulary;
  const csv = toCSV([['단어/표현', '한국어 발음', '뜻', '처음 나온 달', '나온 날', '횟수', '외움'], ...list.map(x => [x.word, x.pronunciationKo, x.meaning, x.dates[0].slice(0, 7), x.dates.join(' '), x.dates.length, known.v.has(studyKey(x.word)) ? 'O' : ''])]);
  download(`english-vocabulary-${suffix(v, s)}.csv`, csv, 'text/csv;charset=utf-8');
  status(`단어장 CSV(${SCOPE[s][0]}, ${list.length}개)를 다운로드했어요. 엑셀이나 Anki로 불러올 수 있어요.`);
};
// Print the chosen range as the same clean notes page, in a new tab.
$('print').onclick = async () => {
  const v = view(), s = await pick(v, '인쇄 / PDF 저장'); if (!s) return;
  const w = window.open('', '_blank');
  if (!w) { download(`english-study-notes-${suffix(v, s)}.html`, notesHtml(v, s), 'text/html;charset=utf-8'); return status('새 창이 막혀서 정리본 파일로 받았어요. 파일을 열어 인쇄해 주세요.'); }
  w.document.write(notesHtml(v, s)); w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
};

async function start() {
  if (!configured) return status('설정 필요: docs/config.js에 Supabase URL과 공개 키를 입력하세요.', true);
  db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const {data: {session}, error} = await db.auth.getSession();
  if (error) throw error;
  user = session?.user;
  if (!user) { $('login').hidden = false; return status('로그인이 필요합니다.'); }
  let offset = 0;
  while (true) {
    const {data, error} = await db.from('diaries').select('diary_date,sentences').eq('user_id', user.id).order('diary_date').range(offset, offset + 499);
    if (error) throw error;
    rows.push(...data); if (data.length < 500) break; offset += 500;
  }
  allStudy = collectStudy(rows);
  const months = [...new Set(rows.map(r => r.diary_date.slice(0, 7)))].sort().reverse();
  for (const ym of months) { const o = el('option', monthName(ym)); o.value = ym; $('month').append(o); }
  $('app').hidden = false;
  render();
  let note = rows.length ? '' : '아직 저장된 일기가 없습니다.', bad = false;
  try { await loadKnown(); render(); }
  catch (e) { if (missingTable(e)) { note = SYNC_HELP; bad = true; } else { note = '체크 기록을 불러오지 못했어요: ' + (e?.message || e); bad = true; } }
  status(note, bad);
}
// Coming back to this tab (e.g. after checking words on the phone): pull the latest checks.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && synced) loadKnown().then(render).catch(() => {});
});
start().catch(e => status(e?.message || String(e), true));
