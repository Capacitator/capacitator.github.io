/* Sufal OS shell: app registry, desktop icons, hover peek, window manager, menus, clock, deep links.
   No framework, no build step. The app contract is documented in docs/ARCHITECTURE.md.
   Global: window.SufalOS */
(function (window, document) {
  'use strict';

  // No prototype on the lookup tables: an id such as "constructor" (from a crafted link, /#constructor) must find nothing.
  var apps = Object.create(null);   // id -> app definition
  var regCount = 0;
  var wins = Object.create(null);   // id -> { app, el, body, z, max }
  var zTop = 10;
  var activeId = null;
  var cascadeN = 0;
  var ready = false;
  var booting = true;
  var wanted = [];          // ids to open as soon as they are registered (defaults + deep link)
  var dataCache = Object.create(null);
  var renderQueued = false;
  var dom = {};             // menubar, desktop, icons, extras, windows, taskbar, peek, toasts, lang, sticky
  var pendingItems = [];    // desktop items added before the DOM was ready
  var mqSmall = window.matchMedia ? window.matchMedia('(max-width: 760px)') : { matches: false };
  var mqHover = window.matchMedia ? window.matchMedia('(hover: hover)') : { matches: true };
  var TINTS = { white: 1, pink: 1, blue: 1, yellow: 1 };
  var DEFAULT_OPEN = ['about', 'miscalc']; // last one ends up on top
  var LANG_KEY = 'sufalos.lang';
  var lang = 'en';          // 'en' or 'zh' (Traditional Chinese, Taiwan usage). See "language" below.
  var langSubs = [];        // callbacks from os.onLang(), for things that live outside a window
  var wantKey = null;       // { id, key } from a deep link like #writing/<post id>, used once that app opens

  // Real pages on this domain that are not apps. ONE list, read by the desktop (shortcut icons with the little
  // arrow), the Help menu, find.exe (apps/spotlight.js), terminal.exe (apps/terminal.js) and readme.txt through
  // os.sites(). search = address that takes a typed query (each tool reads it from the URL and runs it).
  // None of these tools fetch prices themselves: they open other sites with the search filled in. Keep the
  // wording here to what the pages really do.
  var SITES = [
    { id: 'pro', kind: 'page', icon: '履', tint: 'white', name: 'The serious CV', name_zh: '正式履歷', label: 'serious cv', label_zh: '正式履歷',
      url: 'pro/', menu: 'Boring mode (formal CV)', menu_zh: '正經模式（正式履歷）',
      blurb: 'Boring mode, for employers.', blurb_zh: '正經模式，給雇主看的。',
      note: 'The formal one-page CV: what I do, what I am available for, and how to reach me.',
      note_zh: '正式的一頁履歷：我在做什麼、可以接什麼案子、怎麼聯絡我。',
      keywords: 'cv resume résumé formal hire work speaker writer coaching 履歷 工作 接案' },
    { id: 'sasta', kind: 'tool', icon: '飛', tint: 'yellow', name: 'Sasta', label: 'sasta',
      url: 'sasta/', search: 'sasta/?q=', menu: 'Sasta (cheap flight finder)', menu_zh: 'Sasta（便宜機票搜尋）',
      blurb: 'Flight price finder.', blurb_zh: '找便宜機票。',
      note: 'Type a trip in Hinglish, Hindi or English and it opens the flight sites with your search filled in.',
      note_zh: '用 Hinglish、印地語或英文打一句行程，它會把各家訂票網站的搜尋填好再打開。',
      example: 'dilli se mumbai 25 dec 2 log', keywords: 'flight flights cheap ticket travel fare udaan hinglish hindi 機票 便宜 航班' },
    { id: 'saman', kind: 'tool', icon: '買', tint: 'pink', name: 'Sasta saman', label: 'sasta saman',
      url: 'sasta/saman/', search: 'sasta/saman/?q=', menu: 'Sasta saman (shopping prices)', menu_zh: 'Sasta saman（購物比價）',
      blurb: 'Shopping and grocery price finder.', blurb_zh: '購物和生鮮雜貨比價。',
      note: 'One line opens the search on Amazon, Flipkart, Blinkit, Zepto and more. Type in the prices you see and it works out the cheapest per kg, and keeps a price log in your browser.',
      note_zh: '打一行字，就在 Amazon、Flipkart、Blinkit、Zepto 等平台開好搜尋。把看到的價格打進去，它會算出每公斤哪家最便宜，價格紀錄存在你的瀏覽器裡。',
      example: '1 kg atta', keywords: 'shopping grocery groceries price compare tracker track log per kg amazon flipkart blinkit zepto instamart bigbasket kirana 購物 比價 雜貨 價格 紀錄' },
    { id: 'flights', kind: 'tool', icon: '票', tint: 'blue', name: 'Sasti Flight', label: 'sasti flight',
      url: 'flights/', search: 'flights/?q=', menu: 'Sasti Flight (flights + card offers)', menu_zh: 'Sasti Flight（機票＋刷卡優惠）',
      blurb: 'Flight search with card offers.', blurb_zh: '機票搜尋，連刷卡優惠一起算。',
      note: 'Shows the same flight in other countries\' editions, counts the forex fee, and ranks Indian bank card offers.',
      note_zh: '比較其他國家版本的票價、把海外刷卡手續費算進去，再幫印度銀行卡優惠排名。',
      example: 'kal delhi se mumbai 2 log', keywords: 'flight flights cheap card offer bank forex markup country edition 機票 信用卡 優惠 手續費' },
    { id: 'taiwan-tools', kind: 'tool', icon: '工', tint: 'white', name: 'Taiwan Tools', label: 'taiwan tools',
      url: 'https://capacitator.github.io/taiwan-tools/', menu: 'Taiwan Tools (calculators)', menu_zh: 'Taiwan Tools（在台生活計算工具）',
      blurb: 'Calculators for foreigners in Taiwan.', blurb_zh: '給在台外國人的計算工具。',
      note: 'Electricity bills, landlord rates, bill splitting, tax and APRC day counts. Free, in English.',
      note_zh: '電費、房東收的電費、分攤帳單、報稅和 APRC 的天數。免費，英文介面。',
      keywords: 'taiwan calculator electricity bill landlord rent split tax 183 days aprc arc foreigner 台灣 電費 房東 稅 居留' }
  ];

  function siteById(id) {
    for (var i = 0; i < SITES.length; i++) if (SITES[i].id === id) return SITES[i];
    return null;
  }

  // What apps get from os.sites(): plain copies with the words already in the current language.
  function siteView(s) {
    return {
      id: s.id, kind: s.kind, icon: s.icon, tint: s.tint, url: s.url, search: s.search || '', example: s.example || '',
      name: String(pick(s, 'name')), label: String(pick(s, 'label')), blurb: String(pick(s, 'blurb')), note: String(pick(s, 'note')),
      keywords: [s.name, s.name_zh, s.label, s.label_zh, s.blurb, s.blurb_zh, s.keywords].filter(Boolean).join(' ')
    };
  }

  /* ------------------------------------------------------------------ language */

  // Order: ?lang=zh / ?lang=en in the URL (so a Chinese link can be shared), then the saved choice, then English.
  (function () {
    var q = /[?&]lang=(en|zh)\b/i.exec(String(window.location.search || ''));
    if (q) { lang = q[1].toLowerCase(); return; }
    try { if (window.localStorage.getItem(LANG_KEY) === 'zh') lang = 'zh'; } catch (e) {}
  })();
  document.documentElement.setAttribute('lang', lang === 'zh' ? 'zh-Hant' : 'en');

  // t('English', '中文') -> the string for the current language. No Chinese given -> English.
  function t(en, zh) {
    return (lang === 'zh' && typeof zh === 'string' && zh !== '') ? zh : en;
  }

  // pick(obj, 'note') -> obj.note_zh in Chinese mode when that field is real (a non-placeholder string,
  // or a non-empty array for list fields such as bio_zh), otherwise obj.note.
  function pick(obj, key) {
    if (!obj) return undefined;
    if (lang === 'zh') {
      var v = obj[key + '_zh'];
      if (typeof v === 'string' ? !isPlaceholder(v) : (Array.isArray(v) && v.length > 0)) return v;
    }
    return obj[key];
  }

  function appTitle(app) { return String(pick(app, 'title')); }
  function appLabel(app) { return String(pick(app, 'label')); }

  function setLang(next) {
    next = next === 'zh' ? 'zh' : 'en';
    if (next === lang) return lang;
    lang = next;
    try { window.localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    // if the address carries ?lang=..., keep it true so a reload (or a copied link) matches what is on screen
    try {
      var loc = window.location;
      if (/[?&]lang=/i.test(loc.search) && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', loc.pathname + loc.search.replace(/([?&]lang=)[^&]*/i, '$1' + lang) + loc.hash);
      }
    } catch (e) {}
    document.documentElement.setAttribute('lang', lang === 'zh' ? 'zh-Hant' : 'en');
    if (ready) applyLang();
    return lang;
  }

  // Re-draw everything the shell owns, then re-mount every open window in place (same position, size, z-order).
  function applyLang() {
    closeMenu();
    hidePeek();
    buildMenus();
    renderChrome();
    renderIcons();
    Object.keys(wins).forEach(function (id) { remount(wins[id]); });
    renderTaskbar();
    langSubs.slice().forEach(function (fn) { safe(fn, null, lang, os); });
  }

  // Draw one open window again from scratch, in place: unmount -> empty -> mount. Position, size and z-order stay.
  function remount(w) {
    if (typeof w.app.unmount === 'function') safe(w.app.unmount, w.app, w.body, os);
    w.body.textContent = '';
    dressWin(w);
    mountBody(w);
    clamp(w);
  }

  // The fixed bits of the page that carry words: clock, language switch, labels for screen readers.
  function renderChrome() {
    var clock = dom.menubar.querySelector('.os-clock');
    if (clock) clock.setAttribute('title', t('Taichung time (Asia/Taipei)', '台中時間 (Asia/Taipei)'));
    var nav = dom.menubar.querySelector('.os-menus');
    if (nav) nav.setAttribute('aria-label', t('Joke menus', '搞笑選單'));
    if (dom.icons) dom.icons.setAttribute('aria-label', t('Apps', '應用程式'));
    if (dom.taskbar) dom.taskbar.setAttribute('aria-label', t('Open windows', '已開啟的視窗'));
    // the page <h1>: English is whatever index.html says (one source of truth), Chinese is set here
    if (dom.h1) dom.h1.textContent = lang === 'zh' ? 'Sufal OS：Sufal Chhabra 的個人網站' : dom.h1En;
    if (dom.lang) {
      // the button names the language you would switch TO, written in that language
      dom.lang.textContent = lang === 'zh' ? 'EN' : '中文';
      dom.lang.setAttribute('lang', lang === 'zh' ? 'en' : 'zh-Hant');
      dom.lang.setAttribute('aria-label', lang === 'zh' ? 'Switch to English（切換成英文）' : '切換成中文 (Switch to Chinese)');
      dom.lang.setAttribute('title', lang === 'zh' ? 'English' : '中文（台灣）');
    }
    if (dom.sticky) dom.sticky.textContent = t('Too much money? Open chai.exe. Fix that.', '錢太多？打開「請我喝奶茶」，我幫你解決。');
  }

  /* ------------------------------------------------------------------ helpers */

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    var k, v;
    if (attrs) {
      for (k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class' || k === 'className') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'style' && typeof v === 'object') { for (var s in v) node.style[s] = v[s]; }
        else if (k === 'dataset' && typeof v === 'object') { for (var d in v) node.dataset[d] = v[d]; }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      }
    }
    append(node, children);
    return node;
  }

  function append(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { for (var i = 0; i < child.length; i++) append(node, child[i]); return; }
    if (child.nodeType) node.appendChild(child);
    else node.appendChild(document.createTextNode(String(child)));
  }

  function isPlaceholder(v) {
    if (v === null || v === undefined) return true;
    if (typeof v !== 'string') return false;
    var s = v.trim();
    return s === '' || /^placeholder/i.test(s);
  }

  function data(name) {
    if (!/^[\w-]+$/.test(String(name))) return Promise.reject(new Error('Bad data name: ' + name));
    if (dataCache[name]) return dataCache[name];
    var p;
    try {
      p = window.fetch('data/' + name + '.json').then(function (res) {
        if (!res.ok) throw new Error('data/' + name + '.json: HTTP ' + res.status);
        return res.json();
      });
    } catch (err) { p = Promise.reject(err); }
    dataCache[name] = p;
    p.catch(function () { delete dataCache[name]; }); // allow a retry later
    return p;
  }

  function toast(text) {
    if (!dom.toasts) return;
    var t = el('div', { class: 'os-toast', text: String(text) });
    dom.toasts.appendChild(t);
    while (dom.toasts.children.length > 3) dom.toasts.removeChild(dom.toasts.firstChild);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3600);
  }

  // Safe outbound link. Placeholder or dodgy URL -> a disabled "coming soon" button, never a broken link.
  function link(url, label, attrs) {
    var cls = 'os-btn' + (attrs && attrs.class ? ' ' + attrs.class : '');
    if (isPlaceholder(url) || !/^(https?:\/\/|mailto:)/i.test(String(url).trim())) {
      return soonButton({ class: cls + ' is-disabled', title: t('coming soon', '敬請期待') }, [label, t(' · coming soon', ' · 敬請期待')]);
    }
    return el('a', { class: cls, href: String(url).trim(), target: '_blank', rel: 'noopener noreferrer' }, label);
  }

  // A "not connected yet" button that carries real content. It stays focusable (aria-disabled, not disabled)
  // so keyboard and screen-reader users can still reach and read it; activating it only shows a toast.
  function soonButton(attrs, children, message) {
    var a = { type: 'button', 'aria-disabled': 'true' }, k;
    if (attrs) for (k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) a[k] = attrs[k];
    if (!a['class']) a['class'] = 'os-btn is-disabled';
    var b = el('button', a, children);
    b.addEventListener('click', function (ev) {
      ev.preventDefault();
      toast(message || t('Not connected yet. Soon.', '還沒接上，快了。'));
    });
    return b;
  }

  // Title text as nodes, with any Chinese run wrapped in <span lang="zh-Hant"> so screen readers switch
  // voice and browsers pick Traditional glyph shapes ("學中文 (mandarin)" -> [span 學中文, " (mandarin)"]).
  function titleNodes(text) {
    var out = [], re = /[\u3400-\u9fff\uf900-\ufaff]+/g, at = 0, m;
    text = String(text);
    while ((m = re.exec(text))) {
      if (m.index > at) out.push(text.slice(at, m.index));
      out.push(el('span', { lang: 'zh-Hant', text: m[0] }));
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push(text.slice(at));
    return out;
  }

  function addDesktopItem(node) {
    if (!node) return node;
    if (dom.extras) dom.extras.appendChild(node); else pendingItems.push(node);
    return node;
  }

  function safe(fn, self, a, b) {
    try { return fn.call(self, a, b); }
    catch (err) { if (window.console) console.error('[SufalOS]', err); }
  }

  /* ------------------------------------------------------------------ registry */

  function registerApp(app) {
    if (!app || typeof app.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(app.id)) {
      if (window.console) console.warn('[SufalOS] registerApp: bad or missing id', app);
      return os;
    }
    app._n = apps[app.id] ? apps[app.id]._n : regCount++;
    if (!app.title) app.title = app.id;
    if (!app.label) app.label = app.id;
    if (!app.icon) app.icon = '？';
    if (!TINTS[app.tint]) app.tint = 'white';
    // page: the plain static page with the same content (for example 'about/'). Only a relative path inside the site counts.
    if (typeof app.page !== 'string' || !/^[a-z0-9][\w\-./]*$/i.test(app.page) || app.page.indexOf('..') >= 0) app.page = '';
    apps[app.id] = app;
    if (ready) {
      queueRender();
      var i = wanted.indexOf(app.id);
      if (i >= 0) { // a default / deep-linked app that registered late: open it without rewriting the hash
        wanted.splice(i, 1);
        var was = booting; booting = true;
        open(app.id, { quiet: true });
        booting = was;
        if (wantKey && wantKey.id === app.id) { reveal(app.id, wantKey.key); wantKey = null; }
      }
    }
    return os;
  }

  function sortedApps() {
    var list = [];
    for (var id in apps) list.push(apps[id]);
    list.sort(function (a, b) {
      var oa = typeof a.order === 'number' ? a.order : 1000 + a._n;
      var ob = typeof b.order === 'number' ? b.order : 1000 + b._n;
      return oa - ob || a._n - b._n;
    });
    return list;
  }

  function queueRender() {
    if (renderQueued) return;
    renderQueued = true;
    setTimeout(function () { renderQueued = false; renderIcons(); }, 0);
  }

  function renderIcons() {
    if (!dom.icons) return;
    // remember which icon had keyboard focus, so a re-draw (late app, language change) does not drop it
    var act = document.activeElement, focusedSel = '';
    if (act && act.getAttribute && dom.icons.contains(act)) {
      if (act.getAttribute('data-app')) focusedSel = '[data-app="' + act.getAttribute('data-app') + '"]';
      else if (act.getAttribute('data-site')) focusedSel = '[data-site="' + act.getAttribute('data-site') + '"]';
    }
    hidePeek();
    dom.icons.textContent = '';
    sortedApps().forEach(function (app) {
      if (app.hidden) return;
      var kids = [
        el('span', { class: 'os-icon__tile os-icon__tile--' + app.tint, lang: 'zh-Hant', 'aria-hidden': 'true', text: app.icon }),
        el('span', { class: 'os-icon__label', text: appLabel(app) })
      ];
      var cls = 'os-icon' + (wins[app.id] ? ' is-open' : ''), name = t('Open ', '開啟 ') + appTitle(app);
      // An app with a plain static twin (app.page) gets a real link: search engines can follow it and
      // "open in new tab" gives the plain page. A normal click still opens the window (see bindIcons).
      var btn = app.page
        ? el('a', { class: cls, href: app.page, role: 'button', draggable: 'false', 'data-app': app.id, 'aria-label': name }, kids)
        : el('button', { type: 'button', class: cls, 'data-app': app.id, 'aria-label': name }, kids);
      dom.icons.appendChild(el('li', { style: { display: 'contents' } }, btn));
    });
    // Shortcuts to the real pages (SITES), after the apps. Plain links: a click leaves the desktop, so the tile
    // carries a small arrow and the name says so.
    SITES.forEach(function (s) {
      dom.icons.appendChild(el('li', { style: { display: 'contents' } }, el('a', {
        class: 'os-icon os-icon--link', href: s.url, draggable: 'false', 'data-site': s.id,
        'aria-label': String(pick(s, 'name')) + t(' (opens a page)', '（開啟網頁）')
      }, [
        el('span', { class: 'os-icon__tile os-icon__tile--' + s.tint, lang: 'zh-Hant', 'aria-hidden': 'true', text: s.icon }),
        el('span', { class: 'os-icon__label', text: String(pick(s, 'label')) })
      ])));
    });
    if (focusedSel) { var again = dom.icons.querySelector(focusedSel); if (again) quietFocus(again); }
  }

  function iconFor(id) {
    return dom.icons ? dom.icons.querySelector('[data-app="' + id + '"]') : null;
  }

  /* ------------------------------------------------------------------ hover peek */

  var peekTimer = null, peekFor = null, peekMuted = false;

  function quietFocus(node) { // focus without popping the peek card
    peekMuted = true;
    try { node.focus({ preventScroll: true }); } catch (e) { node.focus(); }
    peekMuted = false;
  }

  function schedulePeek(btn, delay) {
    clearTimeout(peekTimer);
    peekTimer = setTimeout(function () { showPeek(btn); }, delay);
  }

  function showPeek(btn) {
    var id = btn.getAttribute('data-app'), app = apps[id];
    var site = app ? null : siteById(btn.getAttribute('data-site'));
    if ((!app && !site) || !dom.peek || !document.body.contains(btn)) return;
    peekFor = btn;
    dom.peek.textContent = '';
    if (site) { // a shortcut to a real page: say what the page does before the visitor leaves the desktop
      dom.peek.appendChild(el('div', { class: 'os-peek__bar' }, [el('span', { lang: 'zh-Hant', text: site.icon }), el('b', null, titleNodes(String(pick(site, 'name'))))]));
      dom.peek.appendChild(el('div', { class: 'os-peek__body' }, [
        el('strong', { text: String(pick(site, 'blurb')) }),
        el('span', { text: String(pick(site, 'note')) }),
        site.example ? el('span', { class: 'os-muted', text: t('Try: ', '試試：') + site.example }) : null
      ]));
      dom.peek.appendChild(el('div', { class: 'os-peek__hint', text: t('a real page · click to go there', '這是一個網頁 · 點一下前往') }));
    } else {
      var body = el('div', { class: 'os-peek__body app-' + id + ' app-' + id + '--peek' });
      dom.peek.appendChild(el('div', { class: 'os-peek__bar' }, [el('span', { lang: 'zh-Hant', text: app.icon }), el('b', null, titleNodes(appTitle(app)))]));
      dom.peek.appendChild(body);
      dom.peek.appendChild(el('div', { class: 'os-peek__hint', text: wins[id] ? t('already open · click to focus', '已經開著 · 點一下切過去') : t('click to open', '點一下開啟') }));
      if (typeof app.peek === 'function') safe(app.peek, app, body, os);
      if (!body.childNodes.length) body.textContent = t('Mystery app. Click it. What is the worst that could happen?', '神秘的 app。點點看嘛，還能多糟？');
    }
    placePeek(btn);
    dom.peek.classList.add('is-on');
    dom.peek.removeAttribute('aria-hidden');
    btn.setAttribute('aria-describedby', dom.peek.id); // screen readers hear the card as the icon's description
  }

  function placePeek(btn) {
    var r = btn.getBoundingClientRect(), p = dom.peek;
    var w = p.offsetWidth, h = p.offsetHeight;
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    // the taskbar sits above the card, so stop at its top edge when it is showing
    if (dom.taskbar && !dom.taskbar.hidden) {
      var tb = dom.taskbar.getBoundingClientRect();
      if (tb.height && tb.top < vh) vh = tb.top;
    }
    var minTop = (dom.menubar ? dom.menubar.getBoundingClientRect().bottom : 0) + 8;
    var left = r.right + 12, top = r.top - 6;
    if (left + w > vw - 8) left = r.left - w - 12;
    if (left < 8) { left = Math.max(8, Math.min(r.left, vw - w - 8)); top = r.bottom + 8; }
    if (top + h > vh - 8) top = vh - h - 8;
    if (top < minTop) top = minTop;
    p.style.left = Math.round(left) + 'px';
    p.style.top = Math.round(top) + 'px';
  }

  function hidePeek() {
    clearTimeout(peekTimer);
    if (peekFor) peekFor.removeAttribute('aria-describedby');
    peekFor = null;
    if (dom.peek) { dom.peek.classList.remove('is-on'); dom.peek.setAttribute('aria-hidden', 'true'); }
  }

  function bindIcons() {
    var box = dom.icons;
    box.addEventListener('click', function (ev) {
      var btn = ev.target.closest && ev.target.closest('.os-icon');
      if (!btn) return;
      hidePeek();
      if (btn.getAttribute('data-site')) return; // a shortcut to a real page: the link does the work
      if (btn.tagName === 'A') {
        // an app that also has a plain page (app.page): Ctrl / Cmd / Shift click goes there, as the browser intends
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
      }
      open(btn.getAttribute('data-app'));
    });
    // Space works on link icons too, the way it always worked on the button icons
    box.addEventListener('keydown', function (ev) {
      if (ev.key !== ' ' && ev.key !== 'Spacebar') return;
      var btn = ev.target.closest && ev.target.closest('a.os-icon');
      if (!btn) return;
      ev.preventDefault();
      hidePeek();
      if (btn.getAttribute('data-site')) btn.click();
      else open(btn.getAttribute('data-app'));
    });
    // pointerover/out bubble; we only react when the pointer really enters or leaves a whole icon -> no flicker.
    box.addEventListener('pointerover', function (ev) {
      if (ev.pointerType === 'touch' || !mqHover.matches) return; // touch: tap just opens
      var btn = ev.target.closest && ev.target.closest('.os-icon');
      if (!btn || (ev.relatedTarget && btn.contains(ev.relatedTarget))) return;
      if (peekFor === btn) return;
      schedulePeek(btn, peekFor ? 90 : 380);
    });
    box.addEventListener('pointerout', function (ev) {
      var btn = ev.target.closest && ev.target.closest('.os-icon');
      if (!btn || (ev.relatedTarget && btn.contains(ev.relatedTarget))) return;
      var next = ev.relatedTarget && ev.relatedTarget.closest && ev.relatedTarget.closest('.os-icon');
      if (next) { clearTimeout(peekTimer); return; } // moving straight to another icon: keep card until it swaps
      hidePeek();
    });
    box.addEventListener('focusin', function (ev) {
      var btn = ev.target.closest && ev.target.closest('.os-icon');
      if (!btn || peekMuted) return;
      var kb = true;
      try { kb = btn.matches(':focus-visible'); } catch (e) {}
      if (kb) schedulePeek(btn, 250);
    });
    box.addEventListener('focusout', hidePeek);
    window.addEventListener('scroll', hidePeek, true);
  }

  /* ------------------------------------------------------------------ window manager */

  function isSmall() { return !!mqSmall.matches; }

  function open(id, opts) {
    var app = apps[id];
    if (!app) return false; // unregistered ids are ignored silently
    opts = opts || {};
    hidePeek();
    if (wins[id]) { focusWin(id, { dom: !opts.quiet, scroll: !opts.quiet }); return true; }

    var body = el('div', { class: 'os-win__body app-' + id });
    var maxBtn = el('button', { type: 'button', class: 'os-win__ctl os-win__max', text: '□' });
    var closeBtn = el('button', { type: 'button', class: 'os-win__ctl os-win__close', text: '×' });
    var bar = el('header', { class: 'os-win__bar' }, [
      el('span', { class: 'os-win__glyph', lang: 'zh-Hant', 'aria-hidden': 'true', text: app.icon }),
      el('h2', { class: 'os-win__title' }),
      maxBtn, closeBtn
    ]);
    var node = el('section', { class: 'os-win is-new', role: 'dialog', tabindex: '-1', 'data-app': id }, [bar, body]);
    var w = { app: app, el: node, body: body, z: 0, max: false };
    wins[id] = w;
    dressWin(w);

    // size + cascade position (ignored by CSS on small screens)
    var dw = dom.desktop.clientWidth, dh = dom.desktop.clientHeight;
    var width = Math.min(app.width || 420, Math.max(260, dw - 16));
    node.style.width = width + 'px';
    if (app.height) node.style.height = Math.min(app.height, Math.max(200, dh - 16)) + 'px';
    var x0 = 210, ir = dom.icons.getBoundingClientRect(), dr = dom.desktop.getBoundingClientRect();
    if (!isSmall() && ir.width) x0 = Math.round(ir.right - dr.left) + 26;
    var x = typeof opts.x === 'number' ? opts.x : x0 + (cascadeN % 6) * 34;
    var y = typeof opts.y === 'number' ? opts.y : 20 + (cascadeN % 6) * 34;
    if (typeof opts.x !== 'number') cascadeN++;
    node.style.left = x + 'px';
    node.style.top = y + 'px';

    // newest first in the DOM so phone sheets stack newest-on-top
    dom.windows.insertBefore(node, dom.windows.firstChild);
    clamp(w);

    closeBtn.addEventListener('click', function () { close(id); });
    maxBtn.addEventListener('click', function () { toggleMax(id); });
    bar.addEventListener('dblclick', function (ev) { if (!ev.target.closest('button')) toggleMax(id); });
    node.addEventListener('pointerdown', function () { focusWin(id); }, true);
    node.addEventListener('focusin', function () { focusWin(id); });
    bindDrag(w, bar);
    setTimeout(function () { node.classList.remove('is-new'); }, 300);

    mountBody(w);

    focusWin(id, { dom: !opts.quiet, scroll: !opts.quiet });
    renderTaskbar();
    fit(w); // after mount and after the taskbar appeared: both change how much room there is
    var ic = iconFor(id); if (ic) ic.classList.add('is-open');
    return true;
  }

  // Title bar words and screen-reader names of one window, in the current language.
  function dressWin(w) {
    var title = appTitle(w.app);
    var h = w.el.querySelector('.os-win__title'), mx = w.el.querySelector('.os-win__max'), cl = w.el.querySelector('.os-win__close');
    w.el.setAttribute('aria-label', title);
    h.textContent = '';
    append(h, titleNodes(title));
    mx.textContent = w.max ? '❐' : '□';
    mx.setAttribute('aria-label', (w.max ? t('Restore ', '還原 ') : t('Maximize ', '放大 ')) + title);
    mx.setAttribute('title', w.max ? t('Restore', '還原') : t('Maximize', '放大'));
    cl.setAttribute('aria-label', t('Close ', '關閉 ') + title);
    cl.setAttribute('title', t('Close (Esc)', '關閉 (Esc)'));
  }

  function mountBody(w) {
    if (typeof w.app.mount === 'function') safe(w.app.mount, w.app, w.body, os);
    else w.body.appendChild(el('p', { class: 'os-muted', text: t('This app forgot to bring content. Relatable.', '這個 app 忘了帶內容來。我懂。') }));
  }

  // Bring ONE item inside an open window into view and mark it for a moment. An app opts in by putting
  // data-key="<item id>" on the item (life.log entries, writing.txt posts, poems.txt poems). Used by deep links
  // such as #writing/<post id>, by find.exe and by terminal.exe. Content usually arrives with a fetch, so this
  // looks again for about five seconds; a window that is already showing other items (a filter is on) is
  // drawn again once, which puts every item back.
  function reveal(id, key, n) {
    var w = wins[id];
    key = String(key === null || key === undefined ? '' : key);
    if (!w || !/^[\w.-]{1,120}$/.test(key)) return false;
    n = n || 0;
    var node = w.body.querySelector('[data-key="' + key + '"]');
    if (!node) {
      if (n === 0 && w.body.querySelector('[data-key]')) remount(w);
      if (n < 50) setTimeout(function () { if (wins[id] === w) reveal(id, key, n + 1); }, 100);
      return false;
    }
    // Scroll it into view now, and again a few times while pictures and fonts above it finish loading and
    // push it around. The moment the reader scrolls by hand, we stop.
    var last = null;
    var place = function () {
      if (isSmall()) {
        try { node.scrollIntoView({ block: 'start' }); } catch (e) { node.scrollIntoView(); }
        last = window.pageYOffset;
      } else {
        w.body.scrollTop += node.getBoundingClientRect().top - w.body.getBoundingClientRect().top - 10;
        last = w.body.scrollTop;
      }
    };
    place();
    [250, 700, 1500].forEach(function (ms) {
      setTimeout(function () {
        if (wins[id] !== w || !w.body.contains(node)) return;
        if (Math.abs((isSmall() ? window.pageYOffset : w.body.scrollTop) - last) > 2) return;
        place();
      }, ms);
    });
    node.classList.add('is-found');
    setTimeout(function () { node.classList.remove('is-found'); }, 2600);
    if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1');
    try { node.focus({ preventScroll: true }); } catch (e) {}
    // the address now points at this one item, so it can be copied and shared (File > Copy link to this window)
    if (!booting && activeId === id && window.history && window.history.replaceState) {
      try { window.history.replaceState(null, '', '#' + id + '/' + key); } catch (e) {}
    }
    return true;
  }

  function focusWin(id, o) {
    var w = wins[id];
    if (!w) return;
    o = o || {};
    if (activeId !== id || !w.z) {
      w.z = ++zTop;
      w.el.style.zIndex = w.z;
      for (var k in wins) wins[k].el.classList.toggle('is-active', k === id);
      activeId = id;
      syncHash();
      renderTaskbar();
    }
    if (o.dom && !w.el.contains(document.activeElement)) {
      try { w.el.focus({ preventScroll: true }); } catch (e) { w.el.focus(); }
    }
    if (o.scroll && isSmall() && w.el.scrollIntoView) {
      var smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      try { w.el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }); } catch (e) { w.el.scrollIntoView(); }
    }
  }

  function close(id) {
    var w = wins[id];
    if (!w) return false;
    var hadFocus = w.el.contains(document.activeElement);
    if (typeof w.app.unmount === 'function') safe(w.app.unmount, w.app, w.body, os);
    if (w.el.parentNode) w.el.parentNode.removeChild(w.el);
    delete wins[id];
    var ic = iconFor(id); if (ic) ic.classList.remove('is-open');
    if (!Object.keys(wins).length) cascadeN = 0; // empty desktop: the next window starts at the top again
    if (activeId === id) {
      activeId = null;
      var top = null;
      for (var k in wins) if (!top || wins[k].z > wins[top].z) top = k;
      if (top) focusWin(top); else syncHash();
    }
    if (hadFocus) {
      if (ic) quietFocus(ic);
      else if (activeId) wins[activeId].el.focus();
    }
    renderTaskbar();
    return true;
  }

  function closeAll() { Object.keys(wins).forEach(close); }

  function toggleMax(id) {
    var w = wins[id];
    if (!w || isSmall()) return;
    w.max = !w.max;
    w.el.classList.toggle('os-win--max', w.max);
    dressWin(w);
    if (!w.max) clamp(w);
  }

  // Keep at least the title bar reachable, and never let a window run past the bottom of the desktop:
  // max-height follows the window's top edge, so the end of its scroll area is always on screen.
  function clamp(w) {
    if (isSmall() || w.max) return;
    var dw = dom.desktop.clientWidth, dh = dom.desktop.clientHeight;
    var ww = w.el.offsetWidth;
    var x = parseFloat(w.el.style.left) || 0, y = parseFloat(w.el.style.top) || 0;
    x = Math.max(90 - ww, Math.min(x, dw - 90));
    y = Math.max(0, Math.min(y, dh - 36));
    w.el.style.left = Math.round(x) + 'px';
    w.el.style.top = Math.round(y) + 'px';
    w.el.style.maxHeight = Math.max(200, dh - Math.round(y) - 8) + 'px'; // phones override this in os.css
  }

  // Stricter than clamp(): used when a window opens or is re-tiled (not while dragging).
  // Pulls the whole window on screen if it fits, moving it up/left before letting max-height shrink it.
  function fit(w) {
    if (isSmall() || w.max) return;
    var dw = dom.desktop.clientWidth, dh = dom.desktop.clientHeight;
    var x = parseFloat(w.el.style.left) || 0, y = parseFloat(w.el.style.top) || 0;
    w.el.style.maxHeight = '';
    var ww = w.el.offsetWidth, wh = w.el.offsetHeight;
    if (x + ww > dw - 8) x = Math.max(0, dw - ww - 8);
    if (y + wh > dh - 8) y = Math.max(8, dh - wh - 8);
    w.el.style.left = Math.round(x) + 'px';
    w.el.style.top = Math.round(y) + 'px';
    clamp(w);
  }

  function tidy() {
    var n = 0, x0 = 210, ir = dom.icons.getBoundingClientRect(), dr = dom.desktop.getBoundingClientRect();
    if (ir.width) x0 = Math.round(ir.right - dr.left) + 26;
    Object.keys(wins).sort(function (a, b) { return wins[a].z - wins[b].z; }).forEach(function (id) {
      var w = wins[id];
      if (w.max) toggleMax(id);
      w.el.style.left = (x0 + (n % 6) * 34) + 'px';
      w.el.style.top = (20 + (n % 6) * 34) + 'px';
      n++; fit(w);
    });
    cascadeN = n;
  }

  function bindDrag(w, bar) {
    var drag = null;
    bar.addEventListener('pointerdown', function (ev) {
      if (isSmall() || w.max || ev.button > 0 || ev.target.closest('button')) return;
      drag = { id: ev.pointerId, dx: ev.clientX - (parseFloat(w.el.style.left) || 0), dy: ev.clientY - (parseFloat(w.el.style.top) || 0) };
      try { bar.setPointerCapture(ev.pointerId); } catch (e) {}
      w.el.classList.add('is-dragging');
      ev.preventDefault();
      focusWin(w.app.id, { dom: true });
    });
    bar.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      w.el.style.left = (ev.clientX - drag.dx) + 'px';
      w.el.style.top = (ev.clientY - drag.dy) + 'px';
      clamp(w);
    });
    function end(ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      drag = null;
      w.el.classList.remove('is-dragging');
      try { bar.releasePointerCapture(ev.pointerId); } catch (e) {}
    }
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }

  function renderTaskbar() {
    if (!dom.taskbar) return;
    var ids = Object.keys(wins);
    dom.taskbar.textContent = '';
    dom.taskbar.hidden = !ids.length;
    ids.sort(function (a, b) { return wins[a].app._n - wins[b].app._n; }).forEach(function (id) {
      var a = wins[id].app;
      dom.taskbar.appendChild(el('button', {
        type: 'button', class: 'os-task' + (id === activeId ? ' is-active' : ''),
        'aria-label': t('Switch to ', '切換到 ') + appTitle(a), 'aria-pressed': id === activeId ? 'true' : 'false',
        onclick: function () { focusWin(id, { dom: true, scroll: true }); }
      }, [el('span', { class: 'os-task__glyph', lang: 'zh-Hant', 'aria-hidden': 'true', text: a.icon }), titleNodes(appTitle(a))]));
    });
  }

  /* ------------------------------------------------------------------ deep links */

  // "#about" -> { id: 'about', key: '' }.  "#writing/<post id>" -> { id: 'writing', key: '<post id>' } (one item
  // inside the app, see reveal()). Anything else -> { id: '', key: '' } and is ignored.
  function hashParts() {
    var h = '';
    try { h = decodeURIComponent(String(window.location.hash || '').slice(1)); } catch (e) {}
    var m = /^([a-z][a-z0-9-]*)(?:\/([\w.-]{1,120}))?$/.exec(h);
    return m ? { id: m[1], key: m[2] || '' } : { id: '', key: '' };
  }

  function hashId() { return hashParts().id; }

  function syncHash() {
    if (booting || !window.history || !window.history.replaceState) return;
    var want = activeId ? '#' + activeId : '';
    var have = window.location.hash || '';
    if (have === want) return;
    if (activeId && have.indexOf(want + '/') === 0) return; // keep a link to one item of the focused app (#writing/<post id>)
    try { window.history.replaceState(null, '', want || (window.location.pathname + window.location.search)); } catch (e) {}
  }

  // The address that opens what is on screen right now: the focused window, in the current language.
  function shareUrl(id) {
    var loc = window.location, q = lang === 'zh' ? '?lang=zh' : '';
    id = (typeof id === 'string' && apps[id]) ? id : activeId;
    var h = loc.hash || '';
    var frag = id ? (id === activeId && h.indexOf('#' + id + '/') === 0 ? h : '#' + id) : '';   // keeps #writing/<post id>
    return loc.origin + loc.pathname.replace(/index\.html$/, '') + q + frag;
  }

  // Clipboard API first, the old execCommand trick second. Resolves when the text is on the clipboard.
  function copyText(text) {
    function legacy() {
      return new Promise(function (resolve, reject) {
        var ta = el('textarea', { readonly: true, 'aria-hidden': 'true', style: { position: 'fixed', top: '0', left: '-9999px' } });
        ta.value = text;
        document.body.appendChild(ta);
        var ok = false;
        try { ta.select(); ta.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        if (ok) resolve(); else reject(new Error('copy failed'));
      });
    }
    if (window.navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(legacy);
    }
    return legacy();
  }

  function copyLink() {
    var url = shareUrl();
    copyText(url).then(function () {
      toast(t('Link copied: ', '連結複製好了：') + url);
    }, function () {
      toast(t('Your browser would not let me copy. The link is ', '你的瀏覽器不讓我複製。連結是 ') + url);
    });
  }

  /* ------------------------------------------------------------------ menus + clock */

  // Built on every (re)draw so the words follow the language. An item is { label, app }, { label, toast },
  // { label, run } or { label, href } (a real page: drawn as a real link). A null item is skipped.
  function menus() {
    function siteItems(kind) {   // the real pages from SITES, as menu links
      return SITES.filter(function (s) { return s.kind === kind && s.menu; }).map(function (s) {
        return { label: String(pick(s, 'menu')), href: s.url };
      });
    }
    return [
      { label: t('File', '檔案'), items: [
        { label: t('Open miscalc.exe', '開啟 亂算機.exe'), app: 'miscalc' },
        { label: t('Open about.txt', '開啟 關於我.txt'), app: 'about' },
        apps.terminal ? { label: t('Open terminal.exe', '開啟 終端機.exe'), app: 'terminal' } : null,
        typeof os.find === 'function' ? { label: t('Find anything…', '找東西…') + (mqHover.matches ? ' (' + KBD + ')' : ''), run: function () { os.find(); } } : null,
        { label: t('New excuse…', '新增藉口…'), toast: t('New excuse created: "the wifi in Taichung was down".', '已新增藉口：「台中的 wifi 斷了」。') },
        { label: t('Save', '儲存'), toast: t('Saved! (Nowhere. This is a static site.)', '存好了！（存到哪？哪都沒有，這是靜態網站。）') },
        { label: t('Copy link to this window', '複製這個視窗的連結'), run: copyLink },
        { label: t('Close all windows', '關閉所有視窗'), run: closeAll }
      ] },
      { label: t('Edit', '編輯'), items: [
        { label: t('Undo life choices', '復原人生選擇'), toast: t('Cannot undo. I checked. Twice.', '無法復原。我確認過了，兩次。') },
        { label: t('Copy homework', '複製作業'), toast: t('Copied. Changed it a little so nobody notices.', '抄好了。有稍微改一下，這樣就不會被發現。') },
        { label: t('Tidy windows', '整理視窗'), run: tidy },
        { label: t('Find… my keys', '尋找…我的鑰匙'), toast: t('Not on this desktop. Try the other trousers.', '不在這個桌面上。去翻翻另一條褲子的口袋。') }
      ] },
      { label: t('Chai', '奶茶'), items: [
        { label: t('Brew chai', '煮奶茶'), toast: t('Brewing… still brewing… ok go make it yourself.', '煮茶中…還在煮…算了，你自己去煮吧。') },
        { label: t('Buy me chai', '請我喝杯奶茶'), app: 'coffee' },
        { label: t('Spend money on nonsense', '把錢花在沒用的東西上'), app: 'shop' }
      ] },
      { label: t('Help me', '救命'), items: [
        { label: t('Who is this guy?', '這傢伙是誰？'), app: 'about' },
        { label: t('My whole life, sorted', '我的一生，整理好了'), app: 'life' }
      ].concat(siteItems('page'), siteItems('tool'), [
        { label: t('Where is he online?', '網路上哪裡找得到他？'), app: 'links' },
        { label: t('Book him', '約他'), app: 'book' },
        { label: t('Maths help (bad)', '數學求助（很爛）'), app: 'miscalc' },
        // the joke stays; when readme.txt is installed it opens too, because that is the honest answer
        { label: t('About SufalOS', '關於 SufalOS'), app: apps.readme ? 'readme' : null, toast: t('SufalOS. Zero frameworks, zero build steps, several bugs (all features).', 'SufalOS：零框架、零建置步驟，bug 有幾個（全部都是功能）。') }
      ]) }
    ];
  }
  var openMenu = null;
  // what the keyboard shortcut for find.exe is called on this machine
  var KBD = /Mac|iPhone|iPad|iPod/i.test(String((window.navigator && (navigator.platform || navigator.userAgent)) || '')) ? '⌘K' : 'Ctrl K';

  function closeMenu(refocus) {
    if (!openMenu) return;
    openMenu.list.hidden = true;
    openMenu.btn.setAttribute('aria-expanded', 'false');
    if (refocus) openMenu.btn.focus();
    openMenu = null;
  }

  function showMenu(m, focusFirst) {
    if (openMenu === m) return;
    closeMenu();
    openMenu = m;
    m.list.hidden = false;
    m.list.style.left = '0px';
    m.btn.setAttribute('aria-expanded', 'true');
    var r = m.list.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    if (r.right > vw - 8) m.list.style.left = Math.round(vw - 8 - r.right) + 'px';
    if (focusFirst) { var f = m.list.querySelector('.os-menu__item'); if (f) f.focus(); }
  }

  function runItem(item) {
    closeMenu();
    if (item.run) safe(item.run, null);
    if (item.app && !open(item.app)) toast(item.app + t(' is not installed yet. Classic me.', ' 還沒裝好。很有我的風格。'));
    if (item.toast) toast(item.toast);
  }

  function buildMenus() {
    var holder = dom.menubar.querySelector('.os-menus') || dom.menubar;
    var all = [];
    Array.prototype.slice.call(holder.querySelectorAll('.os-menu')).forEach(function (n) { holder.removeChild(n); });
    openMenu = null;
    menus().forEach(function (def, i) {
      var list = el('div', { class: 'os-menu__list', role: 'menu', 'aria-label': def.label, hidden: true });
      var btn = el('button', { type: 'button', class: 'os-menu__btn', 'aria-haspopup': 'true', 'aria-expanded': 'false', text: def.label });
      var m = { btn: btn, list: list };
      all.push(m);
      def.items.forEach(function (item) {
        if (!item) return;
        // tabindex -1: arrows move between items, Tab leaves the menu (WAI-ARIA menu pattern)
        if (item.href) {
          // a real page gets a real link: it can be opened in a new tab, and crawlers can follow it
          list.appendChild(el('a', { class: 'os-menu__item', role: 'menuitem', tabindex: '-1', href: item.href, text: item.label, onclick: function () { closeMenu(); } }));
        } else {
          list.appendChild(el('button', { type: 'button', class: 'os-menu__item', role: 'menuitem', tabindex: '-1', text: item.label, onclick: function () { runItem(item); } }));
        }
      });
      // ev.detail is 0 when the "click" came from Enter/Space: then focus goes to the first item
      btn.addEventListener('click', function (ev) { if (openMenu === m) closeMenu(); else showMenu(m, ev.detail === 0); });
      btn.addEventListener('pointerenter', function (ev) { if (openMenu && openMenu !== m && ev.pointerType !== 'touch') showMenu(m); });
      var wrap = el('div', { class: 'os-menu' }, [btn, list]);
      wrap.addEventListener('keydown', function (ev) {
        var items = Array.prototype.slice.call(list.querySelectorAll('.os-menu__item'));
        var at = items.indexOf(document.activeElement);
        var k = ev.key;
        if (k === 'ArrowDown') { ev.preventDefault(); showMenu(m); items[(at + 1) % items.length].focus(); }
        else if (k === 'ArrowUp') { ev.preventDefault(); showMenu(m); items[at <= 0 ? items.length - 1 : at - 1].focus(); }
        else if ((k === ' ' || k === 'Spacebar') && at >= 0 && items[at].tagName === 'A') { ev.preventDefault(); items[at].click(); } // Space follows a link item, like it presses a button item
        else if (k === 'Tab') { closeMenu(); } // let Tab carry on to the next thing
        else if (k === 'ArrowRight' || k === 'ArrowLeft') {
          ev.preventDefault();
          var n = all[(i + (k === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
          if (openMenu) showMenu(n, true); else n.btn.focus();
        }
      });
      holder.appendChild(wrap);
    });
  }

  function bindMenus() { // once; buildMenus() runs again on every language change
    document.addEventListener('pointerdown', function (ev) {
      if (openMenu && !(ev.target.closest && ev.target.closest('.os-menu'))) closeMenu();
    });
    dom.menubar.addEventListener('focusout', function (ev) {
      if (openMenu && ev.relatedTarget && !(ev.relatedTarget.closest && ev.relatedTarget.closest('.os-menu'))) closeMenu();
    });
  }

  function startClock() {
    var out = dom.menubar.querySelector('.os-clock__time');
    if (!out) return;
    var fmt = null;
    try { fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) {}
    function tick() {
      var now = new Date(), text;
      if (fmt) text = fmt.format(now);
      else { // Taiwan is UTC+8 all year, no daylight saving
        var t = new Date(now.getTime() + 8 * 3600000);
        text = ('0' + t.getUTCHours()).slice(-2) + ':' + ('0' + t.getUTCMinutes()).slice(-2);
      }
      if (out.textContent !== text) out.textContent = text;
    }
    tick();
    setInterval(tick, 5000);
  }

  /* ------------------------------------------------------------------ boot */

  function boot() {
    if (ready) return;
    dom.menubar = document.querySelector('.os-menubar');
    dom.desktop = document.querySelector('.os-desktop');
    if (!dom.menubar || !dom.desktop) return; // not the desktop page (e.g. a stub); stay quiet
    dom.icons = dom.desktop.querySelector('.os-icons');
    dom.extras = dom.desktop.querySelector('.os-extras');
    dom.windows = dom.desktop.querySelector('.os-windows');
    dom.taskbar = document.querySelector('.os-taskbar');
    dom.peek = el('div', { class: 'os-peek', id: 'os-peek', role: 'tooltip', 'aria-hidden': 'true' });
    dom.toasts = el('div', { class: 'os-toasts', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(dom.peek);
    document.body.appendChild(dom.toasts);
    ready = true;

    // index.html carries a plain-text version of the page (the .os-static block) for visitors and crawlers
    // without JavaScript. With the class "os-js" on <html> the CSS puts it away, except its <h1>, which stays as
    // the page heading for screen readers. The same text is what readme.txt shows (apps/readme.js).
    dom.h1 = dom.desktop.querySelector('h1');
    dom.h1En = dom.h1 ? dom.h1.textContent : '';
    document.documentElement.classList.add('os-js');

    dom.lang = el('button', { type: 'button', class: 'os-lang', onclick: function () { setLang(lang === 'zh' ? 'en' : 'zh'); } });
    dom.menubar.appendChild(dom.lang);
    dom.sticky = el('button', {
      type: 'button', class: 'os-sticky',
      onclick: function () { if (!open('coffee')) toast(t('The chai is still brewing. Keep the money warm for me.', '奶茶還在煮。錢先幫我保溫一下。')); }
    });

    buildMenus();
    bindMenus();
    renderChrome();
    startClock();
    bindIcons();
    renderIcons();
    pendingItems.forEach(function (n) { dom.extras.appendChild(n); });
    pendingItems = [];

    addDesktopItem(dom.sticky);

    // default windows, then the deep link on top (#about, or #writing/<post id> for one item inside an app)
    var link = hashParts(), target = link.id;
    var first = DEFAULT_OPEN.filter(function (id) { return id !== target; });
    wanted = first.slice();
    if (target) wanted.push(target);
    if (target && link.key) wantKey = link;
    layoutDefaults(first);
    if (target && apps[target]) {
      wanted.splice(wanted.indexOf(target), 1); booting = false; open(target);
      if (link.key) { reveal(target, link.key); wantKey = null; }
    }
    booting = false; // from here on, focus changes update location.hash

    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' && ev.key !== 'Esc') return;
      if (ev.defaultPrevented) return;
      if (openMenu) { closeMenu(true); return; }
      if (peekFor) { hidePeek(); return; }
      if (activeId) { ev.preventDefault(); close(activeId); }
    });
    window.addEventListener('hashchange', function () {
      var p = hashParts();
      if (p.id && open(p.id) && p.key) reveal(p.id, p.key);
    });
    window.addEventListener('resize', function () { hidePeek(); for (var k in wins) clamp(wins[k]); });

    // tells the one-line script in index.html that the desktop really started (otherwise it shows the plain text again)
    document.documentElement.classList.add('os-on');
  }

  // Open the default apps side by side when there is room, like the design mock.
  function layoutDefaults(ids) {
    var x = null;
    ids.slice().reverse().forEach(function (id) { // reverse: the last default (miscalc) takes the left slot
      if (!apps[id]) return;
      wanted.splice(wanted.indexOf(id), 1);
      var o = { quiet: true };
      // side by side only when the whole second window fits; otherwise it takes the normal cascade slot
      if (x !== null && x + (apps[id].width || 420) <= dom.desktop.clientWidth - 8) { o.x = x; o.y = 44; }
      open(id, o);
      var w = wins[id];
      if (w && !isSmall()) x = (parseFloat(w.el.style.left) || 0) + w.el.offsetWidth + 26;
    });
    // put the last default on top / first on phones
    var topId = ids[ids.length - 1];
    if (wins[topId]) {
      focusWin(topId);
      if (dom.windows.firstChild !== wins[topId].el) dom.windows.insertBefore(wins[topId].el, dom.windows.firstChild);
    }
  }

  // What one app may know about another (find.exe and terminal.exe list them): words in the current language.
  function appView(a) {
    return {
      id: a.id, title: appTitle(a), label: appLabel(a), icon: a.icon, tint: a.tint, hidden: !!a.hidden, page: a.page || '',
      keywords: [a.title, a.title_zh, a.label, a.label_zh, a.keywords].filter(Boolean).join(' ')
    };
  }

  var os = {
    registerApp: registerApp,
    // open(id) opens or focuses a window. open(id, key) also brings one item inside it into view (see reveal()).
    open: function (id, key) { var ok = open(id); if (ok && key) reveal(id, key); return ok; },
    close: close,
    focus: function (id) { focusWin(id, { dom: true, scroll: true }); },
    isOpen: function (id) { return !!wins[id]; },
    apps: function () { return sortedApps().map(function (a) { return a.id; }); },
    app: function (id) { return apps[id] ? appView(apps[id]) : null; },   // { id, title, label, icon, tint, hidden, page, keywords } or null
    sites: function () { return SITES.map(siteView); },                   // the real pages (CV, price tools, Taiwan Tools)
    closeAll: closeAll,
    tidy: tidy,
    shareUrl: shareUrl,           // address of the focused window (or of the given app id), in the current language
    copy: copyText,               // copy(text) -> Promise
    kbd: function () { return KBD; },   // '⌘K' or 'Ctrl K'
    data: data,
    el: el,
    isPlaceholder: isPlaceholder,
    link: link,
    soonButton: soonButton,
    toast: toast,
    addDesktopItem: addDesktopItem,
    lang: function () { return lang; },
    setLang: setLang,
    t: t,
    pick: pick,
    onLang: function (fn) { if (typeof fn === 'function') langSubs.push(fn); return os; }
  };

  // keep anything a script registered on a stub object before os.js loaded (defensive; normal order is os.js first)
  var early = window.SufalOS && window.SufalOS._queue;
  window.SufalOS = os;
  if (early && early.length) early.forEach(registerApp);

  // Deferred scripts run while readyState is "interactive", BEFORE DOMContentLoaded. Waiting for the event
  // lets every apps/*.js register first, so default windows and deep links resolve in one pass.
  if (document.readyState === 'complete') boot();
  else {
    document.addEventListener('DOMContentLoaded', boot);
    window.addEventListener('load', boot); // safety net; boot() only runs once
  }
})(window, document);
