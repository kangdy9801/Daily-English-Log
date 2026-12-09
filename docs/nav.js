// Left-side index tabs shared by every page. To add or rename a page, edit TABS only.
const TABS = [
  {href: './index.html', no: '01', en: 'DIARY', title: '일기장', sub: '쓰기 · 달력', color: '#f0b429',
    icon: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>'},
  {href: './study.html', no: '02', en: 'STUDY', title: '문법 · 단어', sub: '모아 보기', color: '#5fa055',
    icon: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 11.5h5"/>'},
  {href: './notes.html', no: '03', en: 'NOTES', title: '메모장', sub: '비고', color: '#3f86c4',
    icon: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/>'},
];

const here = location.pathname.split('/').pop() || 'index.html';
const main = document.querySelector('main');
const layout = document.createElement('div');
layout.className = 'layout';
const nav = document.createElement('nav');
nav.className = 'side-tabs';
nav.setAttribute('aria-label', '페이지');
nav.innerHTML = TABS.map(t => {
  const active = t.href.endsWith(here);
  return `<a class="side-tab${active ? ' active' : ''}" href="${t.href}" style="--tab:${t.color}"${active ? ' aria-current="page"' : ''}>
    <span class="tab-cap"></span>
    <span class="tab-no"><b>${t.no}</b><small>${t.en}</small></span>
    <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg>
    <span class="tab-text"><b>${t.title}</b><small>${t.sub}</small></span>
  </a>`;
}).join('');
main.before(layout);
layout.append(nav, main);
document.documentElement.style.setProperty('--page-accent', (TABS.find(t => t.href.endsWith(here)) || TABS[0]).color);
