// find.exe: search for the whole desktop (the Sufal OS answer to Spotlight).
// Finds apps, the real pages (CV, price tools), life.log entries, writing.txt posts and poems, and opens them.
// There is no server and nothing you type leaves the browser: it searches the same data/*.json files the apps read.
//
// Ways in: Ctrl K or ⌘K, "/" when you are not typing somewhere, the Find button in the menu bar (on phones: the
// Find bar above the icons), File > Find anything…, os.find('words') from another app, or ?q=words on the home address.
// "sasta <trip>", "saman <thing>" and "flights <trip>" hand the words to that price tool (which opens other sites
// with the search filled in; none of them fetch prices themselves).
//
// This is not a window app, so there is no registerApp() here. Styles: apps/spotlight.css (scoped under .app-find,
// plus .os-find and .os-findbar for the two buttons).
(function () {
  'use strict';
  var os = window.SufalOS;
  var desktop = document.querySelector('.os-desktop');
  var menubar = document.querySelector('.os-menubar');
  if (!os || !desktop || !menubar) return; // not the desktop page

  var MAX = 30;                 // rows shown
  var ui = null;                // built on first open
  var items = [];               // everything that can be found, in the current language
  var shown = [];               // what the list shows right now
  var sel = 0;
  var lastFocus = null;
  var raw = {};                 // life / writing / poems JSON once loaded
  var dataState = '';           // '' | 'loading' | 'done'
  var uid = 0;

  function T(en, zh) { return os.t(en, zh); }
  function P(obj, key) { var v = os.pick(obj, key); return (typeof v === 'string' && !os.isPlaceholder(v)) ? v : ''; }

  // Extra words an app can be found by (search only, never shown). A new app can bring its own: registerApp({ keywords: '...' }).
  var WORDS = {
    miscalc: 'calculator calc maths math sum wrong 計算機 算數 數學',
    about: 'who bio biography me timeline india taichung 自我介紹 時間軸 我是誰',
    life: 'life log history timeline jobs study trips videos youtube 人生 紀錄 經歷 影片',
    writing: 'writing substack essays diary blog posts rants 寫作 文章 日記 隨想',
    poems: 'poems poem poetry verse 詩 詩集',
    memories: 'photos photo gallery archive pictures album 相簿 照片 回憶',
    links: 'links social instagram youtube tiktok substack github contact email 連結 社群 聯絡 信箱',
    book: 'book call meeting calendar hire schedule 預約 約時間 合作',
    coffee: 'chai tea coffee tip tips donate support money 奶茶 打賞 贊助',
    shop: 'shop store buy products gumroad 商店 買東西',
    mandarin: 'mandarin chinese learn word zhuyin pinyin flashcard 中文 注音 拼音 單字',
    now: 'now currently doing status update 近況 現在 最近',
    trash: 'trash bin rubbish abandoned projects 垃圾桶 回收',
    terminal: 'terminal shell command line console cli 終端機 指令 命令列',
    readme: 'readme read me help about this site plain text sitemap faq 說明 讀我 網站地圖'
  };

  /* ------------------------------------------------------------------ what can be found */

  function niceDate(d) {
    var m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(d || ''));
    if (!m) return '';
    var mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (os.lang() === 'zh') return m[1] + ' 年' + (m[2] ? ' ' + (+m[2]) + ' 月' : '') + (m[3] ? ' ' + (+m[3]) + ' 日' : '');
    return (m[3] ? (+m[3]) + ' ' : '') + (m[2] ? mon[+m[2] - 1] + ' ' : '') + m[1];
  }

  function collect() {
    var out = [];
    os.apps().forEach(function (id) {
      var a = os.app(id);
      if (!a || a.hidden) return;
      out.push({ kind: 'app', rank: 25, icon: a.icon, tint: a.tint, title: a.title, sub: T('app on this desktop', '桌面上的 app'),
        words: a.keywords + ' ' + (WORDS[id] || ''), run: function () { os.open(id); } });
    });
    os.sites().forEach(function (s) {
      out.push({ kind: 'site', rank: 22, icon: s.icon, tint: s.tint, title: s.name, sub: s.blurb + ' ' + s.note, words: s.keywords, href: s.url });
    });
    out.push({ kind: 'cmd', rank: 5, icon: os.lang() === 'zh' ? '英' : '中', tint: 'yellow',
      title: T('Switch to Chinese (中文)', '切換成英文 (English)'), sub: T('the whole desktop, in Traditional Chinese', '整個桌面改成英文'),
      words: 'language lang chinese english mandarin translate switch 中文 英文 語言 切換 翻譯', run: function () { os.setLang(os.lang() === 'zh' ? 'en' : 'zh'); } });
    out.push({ kind: 'cmd', rank: 5, icon: '齊', tint: 'white', title: T('Tidy windows', '整理視窗'), sub: T('stack the open windows neatly', '把開著的視窗排整齊'),
      words: 'tidy arrange cascade windows clean 整理 排列 視窗', run: function () { os.tidy(); } });
    out.push({ kind: 'cmd', rank: 5, icon: '關', tint: 'white', title: T('Close all windows', '關閉所有視窗'), sub: T('an empty desktop, for once', '難得一次，桌面清空'),
      words: 'close all windows quit clear 關閉 全部 視窗', run: function () { os.closeAll(); } });

    var w = raw.writing;
    if (w && Array.isArray(w.posts)) {
      var names = {};
      (w.sections || []).forEach(function (s) { names[s.id] = os.pick(s, 'name') || s.id; });
      w.posts.forEach(function (p) {
        if (!p || !p.id || os.isPlaceholder(p.title)) return;
        out.push({ kind: 'post', rank: 8, icon: '寫', tint: 'pink', title: String(p.title), date: String(p.date || ''),
          sub: [names[p.section] || '', niceDate(p.date)].filter(Boolean).join(' · '),
          words: [p.subtitle, p.excerpt, names[p.section], p.section].filter(Boolean).join(' '), run: function () { os.open('writing', p.id); } });
      });
    }
    var po = raw.poems;
    if (po && Array.isArray(po.poems)) {
      po.poems.forEach(function (p) {
        var title = P(p, 'title');
        if (!p || !p.id || !title) return;
        var text = os.pick(p, 'text');
        out.push({ kind: 'poem', rank: 8, icon: '詩', tint: 'white', title: title, date: String(p.date || ''), sub: niceDate(p.date),
          words: [P(p, 'note'), Array.isArray(text) ? text.join(' ') : String(text || ''), p.title, p.title_zh].filter(Boolean).join(' '),
          run: function () { os.open('poems', p.id); } });
      });
    }
    var l = raw.life;
    if (l && Array.isArray(l.entries)) {
      var tracks = {};
      (l.tracks || []).forEach(function (t) { tracks[t.id] = os.pick(t, 'name') || t.id; });
      l.entries.forEach(function (e) {
        var title = P(e, 'title');
        if (!e || !e.id || !title || e.status === 'todo') return;   // a gap still to be filled in is nothing to find
        var video = e.type === 'youtube';
        out.push({ kind: video ? 'video' : 'life', rank: video ? 0 : 4, icon: video ? '影' : '生', tint: video ? 'blue' : 'pink', title: title, date: String(e.date || ''),
          sub: [niceDate(e.date), P(e, 'place'), tracks[e.track] || ''].filter(Boolean).join(' · '),
          words: [e.title, e.title_zh, P(e, 'text'), P(e, 'place'), tracks[e.track], e.type].filter(Boolean).join(' '),
          run: function () { os.open('life', e.id); } });
      });
    }
    out.forEach(function (it) { it._t = fold(it.title); it._w = fold(it.words + ' ' + it.sub); });
    return out;
  }

  function loadData() {
    if (dataState) return;
    dataState = 'loading';
    function keep(name) { return os.data(name).then(function (d) { raw[name] = d; }, function () {}); }
    Promise.all([keep('life'), keep('writing'), keep('poems')]).then(function () {
      dataState = 'done';
      if (isOpen()) { items = collect(); render(); }
    });
  }

  /* ------------------------------------------------------------------ matching */

  // lower case, accents off, so "resume" finds "résumé"
  function fold(s) {
    s = String(s || '').toLowerCase();
    try { s = s.normalize('NFKD').replace(/[̀-ͯ]/g, ''); } catch (e) {}
    return s;
  }

  function subseq(needle, hay) { // every letter of needle, in order, somewhere in hay: "wrtng" finds "writing"
    var i = 0, j = 0;
    while (i < needle.length && j < hay.length) { if (needle.charAt(i) === hay.charAt(j)) i++; j++; }
    return i === needle.length;
  }

  function score(it, tokens) {
    var total = 0;
    for (var n = 0; n < tokens.length; n++) {
      var tok = tokens[n], best = 0, i = it._t.indexOf(tok);
      if (i === 0) best = 100;
      else if (i > 0) best = /[\s\-_.,:：/()（）「」'"]/.test(it._t.charAt(i - 1)) ? 80 : 60;
      if (!best) {
        i = it._w.indexOf(tok);
        if (i === 0 || (i > 0 && /\s/.test(it._w.charAt(i - 1)))) best = 40;
        else if (i > 0) best = 25;
      }
      // loose spelling ("wrtng") only for the short names of apps, pages and commands: in a long title almost anything matches
      if (!best && tok.length >= 3 && it.rank >= 5 && it.kind !== 'post' && it.kind !== 'poem' && subseq(tok, it._t)) best = 10;
      if (!best) return 0;   // every word has to match somewhere
      total += best;
    }
    return total + it.rank;
  }

  // "sasta dilli se mumbai" -> a row that hands the trip to the price tool
  function handOff(q) {
    var m = /^\s*(sasta|saman|flights?)\s+(\S.*)$/i.exec(q);
    if (!m) return null;
    var id = /^sasta$/i.test(m[1]) ? 'sasta' : /^saman$/i.test(m[1]) ? 'saman' : 'flights';
    var site = os.sites().filter(function (s) { return s.id === id; })[0];
    if (!site || !site.search) return null;
    var words = m[2].trim().slice(0, 200);
    return { kind: 'go', icon: site.icon, tint: site.tint, title: site.name + ': ' + words,
      sub: T('Opens ' + site.name + ' with this typed in. It opens other sites with the search filled in; it does not fetch prices itself.',
             '用這句話開啟 ' + site.name + '。它會幫你在其他網站填好搜尋，本身不抓價格。'),
      href: site.search + encodeURIComponent(words) };
  }

  // a sum typed into the box gets the house answer: the wrong one, from miscalc.exe
  var sums = {};
  function sum(q) {
    var text = q.trim();
    if (typeof window.miscalc !== 'function' || !/\d/.test(text) || !/[+\-*/x×÷]/.test(text) || !/^[\d\s.+\-*/x×÷()]+$/.test(text)) return null;
    var key = os.lang() + ':' + text;
    if (!sums[key]) { try { sums[key] = window.miscalc(text, null, os.lang()).text; } catch (e) { return null; } }
    return { kind: 'cmd', icon: '算', tint: 'white', title: sums[key],
      sub: T('Answered by miscalc.exe. Wrong, as promised.', '由 亂算機.exe 回答。保證算錯。'), run: function () { os.open('miscalc'); } };
  }

  function search(q) {
    var tokens = fold(q).split(/\s+/).filter(Boolean).slice(0, 8);
    if (!tokens.length) { // nothing typed: the launcher (apps, pages, commands)
      return { rows: items.filter(function (it) { return it.kind === 'app' || it.kind === 'site' || it.kind === 'cmd'; }), total: -1 };
    }
    var hits = [];
    items.forEach(function (it) { var s = score(it, tokens); if (s > 0) hits.push({ it: it, s: s }); });
    hits.sort(function (a, b) { return (b.s - a.s) || (a.it.date < b.it.date ? 1 : a.it.date > b.it.date ? -1 : 0); });
    var rows = hits.map(function (h) { return h.it; });
    var go = handOff(q) || sum(q);
    if (go) rows.unshift(go);
    return { rows: rows, total: rows.length };
  }

  /* ------------------------------------------------------------------ the panel */

  function kindTag(it) {
    var k = it.kind;
    if (k === 'app') return { text: 'app', cls: 'os-tag' };
    if (k === 'site') return { text: T('page', '網頁') + ' ↗︎', cls: 'os-tag os-tag--blue' };
    if (k === 'go') return { text: T('go', '前往') + ' ↗︎', cls: 'os-tag os-tag--blue' };
    if (k === 'cmd') return { text: T('do', '執行'), cls: 'os-tag os-tag--soon' };
    if (k === 'post') return { text: T('writing', '文章'), cls: 'os-tag os-tag--pink' };
    if (k === 'poem') return { text: T('poem', '詩'), cls: 'os-tag os-tag--pink' };
    if (k === 'video') return { text: T('video', '影片'), cls: 'os-tag os-tag--blue' };
    return { text: 'life.log', cls: 'os-tag os-tag--pink' };
  }

  function build() {
    if (ui) return;
    var n = ++uid;
    ui = {};
    ui.input = os.el('input', {
      class: 'os-input fd__input', id: 'fd-input-' + n, type: 'text', inputmode: 'search', enterkeyhint: 'go',
      role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'fd-list-' + n, 'aria-autocomplete': 'list',
      autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '120'
    });
    ui.label = os.el('label', { class: 'os-sr', 'for': 'fd-input-' + n });
    ui.status = os.el('p', { class: 'os-muted fd__status', role: 'status', 'aria-live': 'polite' });
    ui.list = os.el('ul', { class: 'fd__list', id: 'fd-list-' + n, role: 'listbox' });
    ui.keys = os.el('p', { class: 'os-muted fd__keys' });
    ui.name = os.el('b');
    ui.close = os.el('button', { type: 'button', class: 'os-win__ctl fd__close', text: '×', onclick: function () { close(); } });
    ui.panel = os.el('div', { class: 'fd__panel', role: 'dialog', 'aria-modal': 'true' }, [
      os.el('div', { class: 'fd__bar' }, [os.el('span', { lang: 'zh-Hant', 'aria-hidden': 'true', text: '找' }), ui.name, ui.close]),
      os.el('div', { class: 'fd__body' }, [ui.label, ui.input, ui.status, ui.list, ui.keys])
    ]);
    ui.root = os.el('div', { class: 'app-find fd', hidden: true }, ui.panel);
    ui.root.addEventListener('pointerdown', function (ev) { if (ev.target === ui.root) { ev.preventDefault(); close(); } });
    ui.root.addEventListener('keydown', onKey);
    ui.input.addEventListener('input', function () { sel = 0; render(); });
    // the pointer picks a row only when it really moves, so a list that re-draws under a still mouse does not jump
    ui.list.addEventListener('mousemove', function (ev) {
      var li = ev.target.closest && ev.target.closest('.fd__item');
      if (!li) return;
      var i = +li.getAttribute('data-i');
      if (i !== sel) { sel = i; mark(false); }
    });
    ui.list.addEventListener('click', function (ev) {
      var li = ev.target.closest && ev.target.closest('.fd__item');
      if (li) go(shown[+li.getAttribute('data-i')], ev);
    });
    document.body.appendChild(ui.root);
    words();
  }

  // every word the panel and the two buttons carry, in the current language
  function words() {
    var label = T('Find', '搜尋');
    btn.setAttribute('aria-label', T('Find anything on this desktop', '在這個桌面上找東西') + ' (' + os.kbd() + ')');
    btnText.textContent = label;
    btnKey.textContent = os.kbd();
    bar.setAttribute('aria-label', T('Find anything on this desktop', '在這個桌面上找東西'));
    barText.textContent = T('Find an app, a post, a video, a tool…', '搜尋 app、文章、影片、工具…');
    if (!ui) return;
    ui.name.textContent = T('find.exe', '找東西.exe');
    ui.panel.setAttribute('aria-label', T('find.exe: search this desktop', '找東西.exe：搜尋這個桌面'));
    ui.label.textContent = T('Search this desktop', '搜尋這個桌面');
    ui.input.setAttribute('placeholder', T('temple, poem, chai, sasta dilli se mumbai…', '廟、詩、奶茶、sasta dilli se mumbai…'));
    ui.list.setAttribute('aria-label', T('Results', '搜尋結果'));
    ui.close.setAttribute('aria-label', T('Close find.exe (Esc)', '關閉 找東西.exe (Esc)'));
    ui.close.setAttribute('title', T('Close (Esc)', '關閉 (Esc)'));
    ui.keys.textContent = T('↑ ↓ to move · Enter to open · Esc to close', '↑ ↓ 移動 · Enter 開啟 · Esc 關閉');
  }

  function render() {
    var q = ui.input.value, res = search(q);
    shown = res.rows.slice(0, MAX);
    if (sel >= shown.length) sel = Math.max(0, shown.length - 1);
    ui.list.textContent = '';
    shown.forEach(function (it, i) {
      var tag = kindTag(it);
      ui.list.appendChild(os.el('li', { class: 'fd__item fd__item--' + it.kind, role: 'option', id: ui.list.id + '-' + i, 'data-i': String(i), 'aria-selected': i === sel ? 'true' : 'false' }, [
        os.el('span', { class: 'fd__tile fd__tile--' + it.tint, lang: 'zh-Hant', 'aria-hidden': 'true', text: it.icon }),
        os.el('span', { class: 'fd__text' }, [
          os.el('span', { class: 'fd__title', text: it.title }),
          it.sub ? os.el('span', { class: 'os-muted fd__sub', text: it.sub }) : null
        ]),
        os.el('span', { class: tag.cls + ' fd__kind', text: tag.text })
      ]));
    });
    var loading = dataState === 'loading' ? T(' Still loading the life log…', ' 人生紀錄還在載入…') : '';
    var text;
    if (res.total < 0) text = T('Apps, pages and things to do. Type to search the life log, the writing and the poems too.', 'app、網頁和可以做的事。打字還能搜尋人生紀錄、文章和詩。');
    else if (!res.total) text = T('Nothing found. I looked everywhere. Twice.', '找不到。我到處都找過了，兩次。') + loading;
    else if (res.total > shown.length) text = T(res.total + ' found, showing the best ' + shown.length + '.', '找到 ' + res.total + ' 筆，先顯示最相關的 ' + shown.length + ' 筆。') + loading;
    else text = T(res.total === 1 ? '1 found.' : res.total + ' found.', '找到 ' + res.total + ' 筆。') + loading;
    ui.status.textContent = text;
    mark(false);
  }

  function mark(scroll) {
    var kids = ui.list.children;
    for (var i = 0; i < kids.length; i++) kids[i].setAttribute('aria-selected', i === sel ? 'true' : 'false');
    if (kids[sel]) {
      ui.input.setAttribute('aria-activedescendant', kids[sel].id);
      if (scroll) { try { kids[sel].scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    } else ui.input.removeAttribute('aria-activedescendant');
  }

  function go(it, ev) {
    if (!it) return;
    if (it.href) {
      if (ev && (ev.metaKey || ev.ctrlKey)) { window.open(it.href, '_blank', 'noopener'); return; } // new tab, the panel stays
      close(false);
      window.location.href = it.href;
      return;
    }
    close(false);          // the thing we open takes the focus
    try { it.run(); } catch (e) { if (window.console) console.error('[find]', e); }
  }

  function onKey(ev) {
    var k = ev.key;
    // preventDefault tells the shell "this Escape was mine, do not close the window behind" (see docs/ARCHITECTURE.md)
    if (k === 'Escape' || k === 'Esc') { ev.preventDefault(); ev.stopPropagation(); close(); return; }
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      ev.preventDefault();
      if (!shown.length) return;
      sel = (sel + (k === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length;
      mark(true);
      return;
    }
    if (k === 'Enter') { ev.preventDefault(); go(shown[sel], ev); return; }
    if (k === 'Tab') { // two stops only: the box and the close button
      ev.preventDefault();
      (document.activeElement === ui.input ? ui.close : ui.input).focus();
    }
  }

  function isOpen() { return !!ui && !ui.root.hidden; }

  function open(q) {
    build();
    var typed = typeof q === 'string' ? q.slice(0, 120) : null;
    if (isOpen()) {
      if (typed !== null) { ui.input.value = typed; sel = 0; render(); }
      ui.input.focus();
      return;
    }
    lastFocus = document.activeElement;
    items = collect();
    ui.root.hidden = false;
    document.documentElement.classList.add('fd-open');
    btn.setAttribute('aria-expanded', 'true');
    ui.input.value = typed || '';
    sel = 0;
    loadData();
    render();
    ui.input.focus();
    try { ui.input.select(); } catch (e) {}
  }

  function close(restore) {
    if (!isOpen()) return;
    ui.root.hidden = true;
    document.documentElement.classList.remove('fd-open');
    btn.setAttribute('aria-expanded', 'false');
    dropQuery();
    if (restore !== false && lastFocus && lastFocus.focus && document.body.contains(lastFocus)) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); }
    }
    lastFocus = null;
  }

  /* ------------------------------------------------------------------ ?q=words in the address */

  function queryFromUrl() {
    var m = /[?&]q=([^&#]*)/.exec(String(window.location.search || ''));
    if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim().slice(0, 120); } catch (e) { return ''; }
  }

  function dropQuery() { // once the panel closes, the address goes back to the plain one
    var loc = window.location;
    if (!/[?&]q=/.test(loc.search) || !window.history || !window.history.replaceState) return;
    var rest = loc.search.replace(/^\?/, '').split('&').filter(function (p) { return p && !/^q=/.test(p); }).join('&');
    try { window.history.replaceState(null, '', loc.pathname + (rest ? '?' + rest : '') + loc.hash); } catch (e) {}
  }

  /* ------------------------------------------------------------------ the two buttons + keys */

  var btnText = os.el('span', { class: 'os-find__label' });
  var btnKey = os.el('kbd', { class: 'os-find__kbd', 'aria-hidden': 'true' });
  var btn = os.el('button', { type: 'button', class: 'os-find', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: function () { open(); } },
    [os.el('span', { lang: 'zh-Hant', 'aria-hidden': 'true', text: '找' }), btnText, btnKey]);
  var barText = os.el('span', { class: 'os-findbar__text' });
  var bar = os.el('button', { type: 'button', class: 'os-findbar', 'aria-haspopup': 'dialog', onclick: function () { open(); } },
    [os.el('span', { lang: 'zh-Hant', 'aria-hidden': 'true', text: '找' }), barText]);

  var clock = menubar.querySelector('.os-clock');
  if (clock) menubar.insertBefore(btn, clock); else menubar.appendChild(btn);
  var icons = desktop.querySelector('.os-icons');
  if (icons) desktop.insertBefore(bar, icons); else desktop.insertBefore(bar, desktop.firstChild);
  words();

  document.addEventListener('keydown', function (ev) {
    var k = ev.key;
    if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey && (k === 'k' || k === 'K')) {
      ev.preventDefault();
      if (isOpen()) close(); else open();
      return;
    }
    if (k === '/' && !ev.metaKey && !ev.ctrlKey && !ev.altKey && !isOpen()) { // "/" when nobody is typing
      var a = document.activeElement, tag = a && a.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (a && a.isContentEditable)) return;
      ev.preventDefault();
      open();
    }
  });

  os.onLang(function () {
    words();
    if (isOpen()) { items = collect(); render(); }
  });

  os.find = open;   // os.find() or os.find('words'); the File menu and terminal.exe use it

  var q0 = queryFromUrl();
  if (q0) {
    var start = function () { setTimeout(function () { open(q0); }, 0); };
    if (document.readyState === 'loading' || document.readyState === 'interactive') document.addEventListener('DOMContentLoaded', start);
    else start();
  }
})();
