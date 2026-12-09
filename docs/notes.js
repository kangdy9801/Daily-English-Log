import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import {SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY} from './config.js';

const $ = id => document.getElementById(id);
const status = (s, bad = false) => { $('status').textContent = s; $('status').classList.toggle('error', bad); };
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const configured = !SUPABASE_URL.includes('YOUR-PROJECT') && !SUPABASE_PUBLISHABLE_KEY.includes('YOUR-');
let db, user, notes = [], busy = false;
const open = new Set(); // ids of memos whose body is shown
const firstLine = t => (t || '').split('\n').find(l => l.trim())?.trim() || '';
const titleOf = n => (n.title || '').trim() || firstLine(n.body).slice(0, 60);

const fmt = iso => { const d = new Date(iso); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
const sorted = list => [...list].sort((a, b) => (b.pinned - a.pinned) || b.updated_at.localeCompare(a.updated_at));
function friendly(e) {
  const m = e?.message || String(e);
  if (e?.code === '42P01' || e?.code === 'PGRST205' || /notes/.test(m) && /(does not exist|could not find)/i.test(m))
    return '메모장 테이블이 아직 없어요. Supabase SQL Editor에서 supabase/notes.sql을 한 번 실행해 주세요.';
  if (/title/.test(m) && /(column|schema cache)/i.test(m))
    return '제목 칸이 아직 없어요. Supabase SQL Editor에서 supabase/notes_title.sql을 한 번 실행해 주세요.';
  return m;
}
async function run(fn, done) {
  if (busy) return; busy = true;
  try { await fn(); if (done) status(done); } catch (e) { status(friendly(e), true); } finally { busy = false; }
}

function render() {
  const q = $('noteSearch').value.trim().toLowerCase();
  const list = sorted(notes).filter(n => !q || n.body.toLowerCase().includes(q) || (n.title || '').toLowerCase().includes(q));
  $('noteCount').textContent = q ? `${list.length} / ${notes.length}개` : `${notes.length}개`;
  const root = $('noteList'); root.replaceChildren();
  if (!list.length) { root.append(el('p', q ? '검색 결과가 없어요.' : '아직 메모가 없어요. 위에 첫 메모를 적어 보세요.', 'hint empty')); return; }
  for (const n of list) root.append(row(n, !!q));
  const allOpen = list.every(n => open.has(n.id));
  $('toggleAll').textContent = allOpen ? '▾ 모두 접기' : '▸ 모두 펼치기';
  $('toggleAll').hidden = !!q;
}

function row(n, searching) {
  const shown = searching || open.has(n.id);
  const r = el('div', undefined, 'remark' + (n.pinned ? ' pinned' : '') + (shown ? ' open' : '')); r.setAttribute('role', 'row');
  const date = el('div', undefined, 'remark-date'); date.setAttribute('role', 'cell');
  date.append(el('span', fmt(n.created_at)));
  if (n.updated_at.slice(0, 10) !== n.created_at.slice(0, 10)) date.append(el('small', `수정 ${fmt(n.updated_at)}`));
  const body = el('div', undefined, 'remark-body'); body.setAttribute('role', 'cell');
  const head = el('button', undefined, 'remark-title'); head.type = 'button'; head.setAttribute('aria-expanded', shown);
  const hasTitle = !!(n.title || '').trim();
  head.append(el('span', '▸', 'arrow'), el('span', titleOf(n) || '(제목 없음)', hasTitle ? 'ttl' : 'ttl untitled'));
  head.onclick = () => { if (searching) return; open.has(n.id) ? open.delete(n.id) : open.add(n.id); render(); };
  const text = el('p', n.body, 'remark-text'); text.hidden = !shown;
  body.append(head, text);
  const acts = el('div', undefined, 'remark-actions'); acts.setAttribute('role', 'cell');
  const b = (text, label, fn, cls = '') => { const x = el('button', text, 'icon-btn ' + cls); x.type = 'button'; x.title = label; x.setAttribute('aria-label', label); x.onclick = fn; return x; };
  acts.append(
    b('📌', n.pinned ? '고정 해제' : '위에 고정', () => run(async () => { const {data, error} = await db.from('notes').update({pinned: !n.pinned}).eq('id', n.id).select().single(); if (error) throw error; Object.assign(n, data); render(); }), n.pinned ? 'on' : 'dim'),
    b('✎', '수정', () => edit(r, n)),
    b('✕', '삭제', () => { if (confirm('이 메모를 삭제할까요?')) run(async () => { const {error} = await db.from('notes').delete().eq('id', n.id); if (error) throw error; notes = notes.filter(x => x.id !== n.id); render(); }, '삭제했어요.'); }, 'danger-text'),
  );
  r.append(date, body, acts);
  return r;
}

function edit(r, n) {
  const body = r.querySelector('.remark-body'), acts = r.querySelector('.remark-actions');
  const ti = el('input'); ti.type = 'text'; ti.maxLength = 100; ti.placeholder = '제목'; ti.value = n.title || ''; ti.className = 'edit-title';
  const ta = el('textarea'); ta.value = n.body; ta.maxLength = 5000; ta.rows = Math.min(12, n.body.split('\n').length + 1);
  const save = el('button', '저장', 'primary'), cancel = el('button', '취소');
  const bar = el('div', undefined, 'edit-bar'); bar.append(cancel, save);
  body.replaceChildren(ti, ta, bar); acts.hidden = true; ta.focus();
  cancel.onclick = render;
  save.onclick = () => { const text = ta.value.trim(); if (!text) return status('빈 메모는 저장할 수 없어요. 지우려면 ✕를 누르세요.', true);
    run(async () => { const {data, error} = await db.from('notes').update({title: ti.value.trim(), body: text}).eq('id', n.id).select().single(); if (error) throw error; Object.assign(n, data); render(); }, '저장했어요.'); };
  ti.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ta.focus(); } if (e.key === 'Escape') render(); };
  ta.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save.click(); if (e.key === 'Escape') render(); };
}

$('addForm').onsubmit = e => {
  e.preventDefault();
  const text = $('newNote').value.trim(); if (!text) return $('newNote').focus();
  run(async () => {
    const {data, error} = await db.from('notes').insert({user_id: user.id, title: $('newTitle').value.trim(), body: text, pinned: $('newPinned').checked}).select().single();
    if (error) throw error;
    notes.push(data); $('newTitle').value = ''; $('newNote').value = ''; $('newPinned').checked = false; render();
  }, '메모를 추가했어요.');
};
$('newNote').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('addForm').requestSubmit(); };
$('newTitle').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('newNote').focus(); } };
$('noteSearch').oninput = render;
$('toggleAll').onclick = () => { const q = sorted(notes); if (q.every(n => open.has(n.id))) open.clear(); else q.forEach(n => open.add(n.id)); render(); };

async function start() {
  if (!configured) return status('설정 필요: docs/config.js에 Supabase URL과 공개 키를 입력하세요.', true);
  db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const {data: {session}, error} = await db.auth.getSession();
  if (error) throw error;
  user = session?.user;
  if (!user) { $('login').hidden = false; return status('로그인이 필요합니다.'); }
  $('app').hidden = false;
  const res = await db.from('notes').select('*').eq('user_id', user.id).order('updated_at', {ascending: false}).limit(2000);
  if (res.error) throw res.error;
  notes = res.data; render(); status('');
}
start().catch(e => status(friendly(e), true));
