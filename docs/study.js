import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import {SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY} from './config.js';
import {today, collectStudy, sortStudy, matchesQuery, datesLabel, studyHtml, toCSV, groupByMonth, monthName, studyKey} from './logic.js';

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
// "외웠어요" marks are kept in this browser only (no DB change needed).
const known = {g: new Set(store.get('study.known.g', [])), v: new Set(store.get('study.known.v', []))};
const saveKnown = () => { store.set('study.known.g', [...known.g]); store.set('study.known.v', [...known.v]); };
for (const id of ['sort', 'group', 'known']) { const v = store.get('study.' + id, null); if (v) $(id).value = v; }

function speak(s) {
  if (!('speechSynthesis' in window)) return status('이 브라우저는 음성 재생을 지원하지 않습니다.', true);
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(s); u.lang = 'en-US'; u.rate = 0.9;
  const v = speechSynthesis.getVoices().find(v => v.lang === 'en-US' && v.localService); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
const listen = text => { const b = el('button', '▶', 'listen mini'); b.type = 'button'; b.title = '듣기'; b.setAttribute('aria-label', `${text} 듣기`); b.onclick = e => { e.preventDefault(); e.stopPropagation(); speak(text); }; return b; };
function knownToggle(type, label, onChange) {
  const k = studyKey(label), b = el('button', '', 'known-btn'); b.type = 'button';
  const paint = () => { const on = known[type].has(k); b.textContent = on ? '✓ 외웠어요' : '외웠어요'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); };
  b.onclick = e => { e.preventDefault(); e.stopPropagation(); known[type].has(k) ? known[type].delete(k) : known[type].add(k); saveKnown(); paint(); onChange?.(); };
  paint(); return b;
}

// month filter -> collect -> search -> known filter -> sort
function view() {
  const month = $('month').value, q = $('search').value, by = $('sort').value, kf = $('known').value;
  const data = collectStudy(month ? rows.filter(r => r.diary_date.startsWith(month + '-')) : rows);
  const keep = (type, label) => kf === 'all' || (kf === 'done') === known[type].has(studyKey(label));
  return {
    diaryCount: data.diaryCount,
    totalG: data.grammar.length, totalV: data.vocabulary.length,
    grammar: sortStudy(data.grammar.filter(x => matchesQuery(x, q) && keep('g', x.pattern)), by, x => x.pattern),
    vocabulary: sortStudy(data.vocabulary.filter(x => matchesQuery(x, q) && keep('v', x.word)), by, x => x.word),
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
      foot.append(knownToggle('g', x.pattern, () => { d.classList.toggle('is-known', known.g.has(studyKey(x.pattern))); renderStats(view()); }));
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
      const paint = () => { const on = known.v.has(k); b.textContent = on ? '✓' : ''; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = on ? '외운 단어 (누르면 해제)' : '외웠으면 체크'; b.setAttribute('aria-label', `${x.word} ${b.title}`); tr.classList.toggle('is-known', on); };
      b.onclick = () => { known.v.has(k) ? known.v.delete(k) : known.v.add(k); saveKnown(); paint(); renderStats(view()); };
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
  if ($('known').value === 'done') return `아직 외운 것으로 표시한 ${kind}가 없어요.`;
  if ($('known').value === 'todo') return `외울 ${kind}를 모두 외웠어요! 🎉`;
  return `아직 모인 ${kind}가 없어요. 일기를 AI로 교정하고 저장하면 여기에 쌓여요.`;
}

function render() {
  const v = view(), isG = tab === 'grammar', list = isG ? v.grammar : v.vocabulary;
  renderStats(v);
  $('gCount').textContent = v.grammar.length; $('vCount').textContent = v.vocabulary.length;
  for (const [id, on] of [['tabGrammar', isG], ['tabVocab', !isG]]) { $(id).classList.toggle('active', on); $(id).setAttribute('aria-selected', on); }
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
$('tabGrammar').onclick = () => { tab = 'grammar'; store.set('study.tab', tab); reset(); };
$('tabVocab').onclick = () => { tab = 'vocab'; store.set('study.tab', tab); reset(); };
for (const id of ['month', 'sort', 'group', 'known']) $(id).onchange = () => { if (id !== 'month') store.set('study.' + id, $(id).value); reset(); };
let timer; $('search').oninput = () => { clearTimeout(timer); timer = setTimeout(reset, 150); };
$('more').onclick = () => { limit += PAGE; render(); };
$('toggleAll').onclick = () => { expandAll = !expandAll; document.querySelectorAll('#grammarPanel details').forEach(d => d.open = expandAll); $('toggleAll').textContent = expandAll ? '모두 접기' : '모두 펼치기'; };

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const suffix = v => (v.month || 'all') + '-' + today();
$('dlHtml').onclick = () => {
  const v = view();
  download(`english-study-notes-${suffix(v)}.html`, studyHtml(v, {period: v.period, generated: today(), known}), 'text/html;charset=utf-8');
  status('정리본을 다운로드했어요. 파일을 열어 인쇄하면 PDF로도 저장할 수 있어요.');
};
$('dlCsv').onclick = () => {
  const v = view();
  const csv = toCSV([['단어/표현', '한국어 발음', '뜻', '처음 나온 달', '나온 날', '횟수', '외움'], ...v.vocabulary.map(x => [x.word, x.pronunciationKo, x.meaning, x.dates[0].slice(0, 7), x.dates.join(' '), x.dates.length, known.v.has(studyKey(x.word)) ? 'O' : ''])]);
  download(`english-vocabulary-${suffix(v)}.csv`, csv, 'text/csv;charset=utf-8');
  status('단어장 CSV를 다운로드했어요. 엑셀이나 Anki로 불러올 수 있어요.');
};
// Print everything in the current view, expanded.
$('print').onclick = () => { const old = limit; limit = Infinity; expandAll = true; render(); setTimeout(() => { window.print(); limit = old; render(); }, 50); };

async function start() {
  if (!configured) return status('설정 필요: docs/config.js에 Supabase URL과 공개 키를 입력하세요.', true);
  const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const {data: {session}, error} = await db.auth.getSession();
  if (error) throw error;
  const user = session?.user;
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
  status(rows.length ? '' : '아직 저장된 일기가 없습니다.');
}
start().catch(e => status(e?.message || String(e), true));
