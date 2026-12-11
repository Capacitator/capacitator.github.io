/* memories: Sufal's private photo / video / trip archive. FRONT END ONLY.
   There is no backend and no real lock yet. This file reads data/memories.sample.json (demo data)
   and renders: lock screen -> demo timeline, filters, "on this day", lightbox, disabled album sharing.
   The real plan (storage, login, manifest format) is in docs/MEMORIES.md.
   IMPORTANT: nothing in here is security. The real lock must be done by the host (Cloudflare Access),
   before the browser ever receives a byte. Never ship a real manifest or real media behind this screen. */
(function () {
  'use strict';
  if (!window.SufalOS) return;

  var MANIFEST = 'data/memories.sample.json'; // os.data() only accepts [\w-] names, so we fetch this one ourselves
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var TYPES = { photo: ['photo', '照片'], video: ['video', '影片'], note: ['note', '筆記'] };
  var manifestPromise = null;   // caches the RAW json; it is turned into a model (in the current language) on every use

  // ---------- language helpers (always called at render time, never cached) ----------
  function T(en, zh) { return window.SufalOS.t(en, zh); }
  function typeLabel(type) { return T(TYPES[type][0], TYPES[type][1]); }
  function monthName(m) { return T(MONTHS[m - 1], m + ' 月'); }
  function dayMonth(d, m) { return T(d + ' ' + MONTHS[m - 1], m + ' 月 ' + d + ' 日'); }

  // ---------- data ----------
  function loadRaw() {
    if (manifestPromise) return manifestPromise;
    var p;
    try {
      p = window.fetch(MANIFEST).then(function (res) {
        if (!res.ok) throw new Error(MANIFEST + ': HTTP ' + res.status);
        return res.json();
      });
    } catch (err) { p = Promise.reject(err); }
    manifestPromise = p;
    p.catch(function () { manifestPromise = null; }); // allow a retry
    return p;
  }

  function load() { return loadRaw().then(normalise); }

  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return { y: y, m: mo, d: d };
  }

  function normalise(raw) {
    var os = window.SufalOS;   // os.pick(): title_zh, place_zh, note_zh, tags_zh are used in Chinese mode when present
    var list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.entries) ? raw.entries : []);
    var albums = {};
    ((raw && Array.isArray(raw.albums)) ? raw.albums : []).forEach(function (a) {
      if (a && a.id) albums[a.id] = { id: a.id, title: os.pick(a, 'title') };
    });
    var entries = [];
    list.forEach(function (e, i) {
      if (!e || typeof e !== 'object') return;
      var dt = parseDate(e.date);
      if (!dt) return; // an entry without a date cannot live on a timeline
      var type = TYPES[e.type] ? e.type : 'note';
      var tags = os.pick(e, 'tags');
      entries.push({
        id: String(e.id || 'entry-' + i),
        date: dt,
        title: String(os.pick(e, 'title') || T('untitled', '未命名')),
        place: e.place ? String(os.pick(e, 'place')) : '',
        lat: typeof e.lat === 'number' ? e.lat : null,
        lng: typeof e.lng === 'number' ? e.lng : null,
        type: type,
        src: e.src, thumb: e.thumb,
        album: e.album ? String(e.album) : 'loose',
        tags: Array.isArray(tags) ? tags.map(String) : [],
        isPrivate: e.private !== false, // missing = private. Safer default.
        sample: e.sample === true,
        note: e.note ? String(os.pick(e, 'note')) : ''
      });
    });
    entries.sort(function (a, b) { // newest first
      return (b.date.y - a.date.y) || (b.date.m - a.date.m) || (b.date.d - a.date.d) || (a.id < b.id ? -1 : 1);
    });
    return { demo: !raw || raw.demo !== false, albums: albums, entries: entries };
  }

  // Only same-site relative paths or https URLs count as real media. Everything else is a placeholder tile.
  function mediaUrl(os, v) {
    if (os.isPlaceholder(v)) return null;
    v = String(v).trim();
    if (/^https:\/\//i.test(v)) return v;
    if (/^[\w][\w\-./%]*$/.test(v) && v.indexOf('..') < 0) return v;
    return null;
  }

  function hash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h;
  }

  function fmtDate(dt) { return T(dt.d + ' ' + MONTHS[dt.m - 1] + ' ' + dt.y, dt.y + ' 年 ' + dt.m + ' 月 ' + dt.d + ' 日'); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }   // English only
  function albumTitle(model, id) { return (model.albums[id] && model.albums[id].title) || id; }

  function today() {
    var n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  }

  function daysUntilAnniversary(dt, now) {
    var a = new Date(now.y, now.m - 1, now.d);
    var b = new Date(now.y, dt.m - 1, dt.d);
    if (b < a) b = new Date(now.y + 1, dt.m - 1, dt.d);
    return { days: Math.round((b - a) / 86400000), year: b.getFullYear() };
  }

  // "On this day": entries whose month-day is today; otherwise the nearest upcoming anniversary.
  function onThisDay(entries, now) {
    var hits = entries.filter(function (e) { return e.date.m === now.m && e.date.d === now.d; });
    if (hits.length) return { today: true, days: 0, items: hits.map(function (e) { return { entry: e, years: now.y - e.date.y }; }) };
    var best = null, items = [];
    entries.forEach(function (e) {
      var u = daysUntilAnniversary(e.date, now);
      if (u.days === 0) return;
      if (best === null || u.days < best) { best = u.days; items = []; }
      if (u.days === best) items.push({ entry: e, years: u.year - e.date.y });
    });
    return { today: false, days: best, items: items };
  }

  function ago(dt, now) {
    var days = Math.round((new Date(now.y, now.m - 1, now.d) - new Date(dt.y, dt.m - 1, dt.d)) / 86400000);
    if (days === 0) return T('today', '今天');
    if (days < 0) return T('in ' + plural(-days, 'day') + ' (a memory from the future, impressive)', (-days) + ' 天後（來自未來的回憶，厲害）');
    if (days < 60) return T(plural(days, 'day') + ' ago', days + ' 天前');
    if (days < 365) return T(plural(Math.round(days / 30), 'month') + ' ago', Math.round(days / 30) + ' 個月前');
    var y = Math.floor(days / 365);
    return T((y === 1 ? 'about a year' : 'about ' + y + ' years') + ' ago', '大約 ' + y + ' 年前');
  }

  // ---------- shared bits of UI ----------
  // A patterned stand-in for a photo. Real <img>/<video> only when the manifest has a usable URL.
  function media(os, e, big) {
    var box = os.el('div', { class: 'mem-media mem-pat-' + (hash(e.id) % 4) + ' mem-media--' + e.type + (big ? ' mem-media--big' : '') });
    var url = mediaUrl(os, big ? e.src : (e.thumb || (e.type === 'photo' ? e.src : null)));
    if (url && e.type === 'photo') {
      var img = os.el('img', { src: url, alt: e.title, loading: 'lazy', decoding: 'async' });
      img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); };
      box.appendChild(img);
      box.classList.add('has-media');
    } else if (url && e.type === 'video' && big) {
      box.appendChild(os.el('video', { src: url, controls: true, preload: 'metadata', playsinline: true }));
      box.classList.add('has-media');
    } else if (url && e.type === 'video') {
      var th = os.el('img', { src: url, alt: e.title, loading: 'lazy', decoding: 'async' });
      th.onerror = function () { if (th.parentNode) th.parentNode.removeChild(th); };
      box.appendChild(th);
      box.classList.add('has-media');
    } else if (big) {
      box.appendChild(os.el('span', { class: 'mem-media__none', text: e.type === 'note' ? T('just words, no picture', '只有文字，沒有照片') : T('no ' + e.type + ' uploaded yet', typeLabel(e.type) + '還沒上傳') }));
    }
    box.appendChild(os.el('span', { class: 'mem-media__type', 'aria-hidden': 'true', text: e.type === 'video' ? T('▶ video', '▶ 影片') : typeLabel(e.type) }));
    return box;
  }

  function option(os, value, label) { return os.el('option', { value: value, text: label }); }

  // ---------- lightbox (lives on <body> so it can cover the whole screen; carries .app-memories for scoped CSS) ----------
  function Lightbox(os, model) {
    var self = this, list = [], index = 0, opener = null, node = null;

    var title = os.el('h3', { class: 'os-title mem-lb__title', id: 'mem-lb-title' });
    var count = os.el('span', { class: 'mem-lb__count' });
    var stage = os.el('div', { class: 'mem-lb__stage' });
    var meta = os.el('div', { class: 'mem-lb__meta' });
    var live = os.el('span', { class: 'mem-sr', 'aria-live': 'polite' });
    var closeBtn = os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: T('close ✕', '關閉 ✕'), 'aria-label': T('Close (Escape)', '關閉 (Esc)'), onclick: function () { self.close(); } });
    var prevBtn = os.el('button', { class: 'os-btn', type: 'button', text: T('← newer', '← 較新'), 'aria-label': T('Newer memory (left arrow)', '較新的回憶（左方向鍵）'), onclick: function () { self.step(-1); } });
    var nextBtn = os.el('button', { class: 'os-btn', type: 'button', text: T('older →', '較舊 →'), 'aria-label': T('Older memory (right arrow)', '較舊的回憶（右方向鍵）'), onclick: function () { self.step(1); } });
    var panel = os.el('div', { class: 'mem-lb__panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mem-lb-title', tabindex: '-1' }, [
      os.el('div', { class: 'mem-lb__bar' }, [os.el('span', { class: 'os-cjk', 'aria-hidden': 'true', text: '憶' }), count, closeBtn]),
      stage, title, meta,
      os.el('div', { class: 'mem-lb__nav' }, [prevBtn, os.el('span', { class: 'os-muted mem-lb__keys', text: T('← → to flip, Esc to close', '← → 翻頁，Esc 關閉') }), nextBtn]),
      live
    ]);

    function row(label, value) {
      return os.el('div', { class: 'mem-lb__row' }, [os.el('span', { class: 'mem-lb__k', text: label }), os.el('span', { class: 'mem-lb__v' }, value)]);
    }

    function show() {
      var e = list[index];
      if (!e) return;
      stage.textContent = '';
      stage.appendChild(media(os, e, true));
      title.textContent = e.title;
      count.textContent = (index + 1) + ' / ' + list.length;
      meta.textContent = '';
      meta.appendChild(os.el('div', { class: 'os-row' }, [
        e.sample ? os.el('span', { class: 'os-tag os-tag--soon', text: T('sample', '範例') }) : os.el('span', { class: 'os-tag', text: T('real one', '真的') }),
        os.el('span', { class: 'os-tag ' + (e.isPrivate ? 'os-tag--pink' : 'os-tag--blue'), text: e.isPrivate ? T('private', '私人') : T('shareable', '可分享') }),
        os.el('span', { class: 'os-tag os-tag--soon', text: typeLabel(e.type) })
      ]));
      meta.appendChild(row(T('when', '時間'), fmtDate(e.date) + ' · ' + ago(e.date, today())));
      if (e.place) meta.appendChild(row(T('where', '地點'), os.el('span', { class: 'os-cjk', text: e.place })));
      if (e.lat !== null && e.lng !== null) meta.appendChild(row(T('pin', '座標'), e.lat.toFixed(4) + ', ' + e.lng.toFixed(4) + T(' (map: not built yet)', '（地圖：還沒做）')));
      meta.appendChild(row(T('album', '相簿'), albumTitle(model, e.album)));
      if (e.tags.length) meta.appendChild(row(T('tags', '標籤'), e.tags.map(function (t) { return '#' + t; }).join('  ')));
      if (e.note) meta.appendChild(os.el('p', { class: 'mem-lb__note', text: e.note }));
      prevBtn.disabled = index === 0;
      nextBtn.disabled = index === list.length - 1;
      live.textContent = T(e.title + ', ' + fmtDate(e.date) + ', ' + (index + 1) + ' of ' + list.length, e.title + '，' + fmtDate(e.date) + '，第 ' + (index + 1) + ' / ' + list.length + ' 筆');
    }

    function onKey(ev) {
      var k = ev.key;
      if (k === 'Escape' || k === 'Esc') { ev.preventDefault(); ev.stopPropagation(); self.close(); return; }
      if (k === 'ArrowLeft') { ev.preventDefault(); self.step(-1); return; }
      if (k === 'ArrowRight') { ev.preventDefault(); self.step(1); return; }
      if (k === 'Home') { ev.preventDefault(); index = 0; show(); return; }
      if (k === 'End') { ev.preventDefault(); index = list.length - 1; show(); return; }
      if (k === 'Tab') { // keep focus inside the lightbox
        var f = Array.prototype.filter.call(panel.querySelectorAll('button, video'), function (b) { return !b.disabled; });
        if (!f.length) { ev.preventDefault(); panel.focus(); return; }
        var first = f[0], last = f[f.length - 1], cur = document.activeElement;
        if (ev.shiftKey && (cur === first || cur === panel)) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && cur === last) { ev.preventDefault(); first.focus(); }
      }
    }

    this.isOpen = function () { return !!node; };
    this.open = function (entries, startId, from) {
      list = entries.slice();
      index = 0;
      for (var i = 0; i < list.length; i++) if (list[i].id === startId) index = i;
      if (!list.length) return;
      opener = from || document.activeElement;
      if (!node) {
        node = os.el('div', { class: 'app-memories mem-lb', onkeydown: onKey, onclick: function (ev) { if (ev.target === node) self.close(); } }, panel);
        document.body.appendChild(node);
      }
      show();
      closeBtn.focus();
    };
    this.step = function (d) {
      var n = index + d;
      if (n < 0 || n >= list.length) return;
      index = n;
      show();
      if (document.activeElement && document.activeElement.disabled) panel.focus();
    };
    this.close = function (silent) {
      if (!node) return;
      var v = node.querySelector('video');
      if (v && v.pause) { try { v.pause(); } catch (err) { /* nothing */ } }
      if (node.parentNode) node.parentNode.removeChild(node);
      node = null;
      if (!silent && opener && document.body.contains(opener) && opener.focus) opener.focus();
      opener = null;
    };
  }

  // ---------- views ----------
  function lockView(el, os, app) {
    el.textContent = '';
    var status = os.el('p', { class: 'os-muted mem-lock__status', role: 'status' });
    var peekBtn = os.el('button', {
      class: 'os-btn os-btn--primary', type: 'button', text: T('peek at the demo', '偷看示範'),
      onclick: function () {
        peekBtn.disabled = true;
        status.textContent = T('Opening the fake vault…', '正在打開假的保險箱…');
        load().then(function (model) {
          if (app._el !== el) return; // window was closed while loading
          demoView(el, os, app, model);
        }).catch(function () {
          peekBtn.disabled = false;
          status.textContent = T('Could not load the sample data. Even my fake memories are unreliable. Try again.', '範例資料載不出來。連我的假回憶都不可靠。再試一次。');
        });
      }
    });

    el.appendChild(os.el('div', { class: 'mem-lock' }, [
      os.el('div', { class: 'mem-lock__glyph os-cjk', 'aria-hidden': 'true', text: '鎖' }),
      os.el('h3', { class: 'os-title', text: T('Memories are private.', '回憶是私人的。') }),
      os.el('p', { text: T('This is my own Google Photos: every photo, video and trip, by date and place, and it reminds me of all of it. You are not me. Probably.', '這是我自己的 Google 相簿：每一張照片、每一支影片、每一趟旅行，按日期和地點排好，還會提醒我這一切。你不是我。應該不是。') }),
      os.el('div', { class: 'os-row mem-lock__actions' }, [
        peekBtn,
        os.el('button', { class: 'os-btn', type: 'button', disabled: true, 'aria-disabled': 'true', text: T('log in · needs hosting', '登入 · 需要主機') })
      ]),
      status,
      os.el('div', { class: 'os-card mem-lock__truth' }, [
        os.el('strong', { text: T('Honest small print', '老實說的小字') }),
        os.el('p', { text: T('This lock screen is decoration. A lock made of JavaScript can be opened with "View Source", so I am not pretending. The real lock will be done by the host (Cloudflare Access), before the page even loads.', '這個上鎖畫面只是裝飾。用 JavaScript 做的鎖，按「檢視原始碼」就能打開，所以我不裝了。真正的鎖會由主機（Cloudflare Access）來做，在網頁載入之前就擋住。') }),
        os.el('p', { text: T('Until then there are zero real photos on this website. The demo shows made-up sample entries, plus one real memory with no picture attached.', '在那之前，這個網站上一張真的照片都沒有。示範裡是編出來的範例，加上一筆真的回憶，但沒有附照片。') })
      ])
    ]));
    if (app._focusLock) { app._focusLock = false; peekBtn.focus(); }
  }

  function demoView(el, os, app, model) {
    el.textContent = '';
    var now = today();
    var state = { album: '', tag: '', place: '' };
    var lb = new Lightbox(os, model);
    app._lb = lb;

    function visible() {
      return model.entries.filter(function (e) {
        return (!state.album || e.album === state.album) &&
               (!state.tag || e.tags.indexOf(state.tag) >= 0) &&
               (!state.place || e.place === state.place);
      });
    }

    // --- demo banner ---
    el.appendChild(os.el('div', { class: 'mem-demo', role: 'note' }, [
      os.el('div', { class: 'mem-demo__text' }, [
        os.el('strong', { text: T('DEMO MODE. ', '示範模式。') }),
        T('Sample data, patterned rectangles, no real photos. Nothing here was protected by anything.', '範例資料、花紋長方形，沒有真的照片。這裡的東西從來沒被任何機制保護過。')
      ]),
      os.el('button', {
        class: 'os-btn os-btn--small', type: 'button', text: T('lock it again', '重新上鎖'),
        onclick: function () { lb.close(true); app._lb = null; app._focusLock = true; lockView(el, os, app); }
      })
    ]));

    // --- on this day ---
    var otd = onThisDay(model.entries, now);
    var otdBox = os.el('section', { class: 'mem-otd', 'aria-label': T('On this day', '歷史上的今天') });
    otdBox.appendChild(os.el('h3', { class: 'os-title mem-otd__h', text: otd.today ? T('On this day', '歷史上的今天') : T('Coming up', '即將到來') }));
    if (!otd.items.length) {
      otdBox.appendChild(os.el('p', { class: 'os-muted', text: T('Nothing to remember yet. Go outside, then come back.', '還沒有東西可以回憶。先出門，再回來。') }));
    } else {
      if (!otd.today) {
        otdBox.appendChild(os.el('p', { class: 'mem-otd__sub', text: T('Nothing happened on ' + now.d + ' ' + MONTHS[now.m - 1] + ' in any year I have on file. Next anniversary is in ' + plural(otd.days, 'day') + ':', '在我有紀錄的每一年裡，' + now.m + ' 月 ' + now.d + ' 日都沒發生什麼事。下一個週年在 ' + otd.days + ' 天後：') }));
      }
      var strip = os.el('div', { class: 'mem-otd__strip' });
      otd.items.forEach(function (it) {
        var e = it.entry;
        var when = otd.today
          ? (it.years === 0 ? T('today, actually', '其實就是今天') : T(it.years === 1 ? '1 year ago today' : it.years + ' years ago today', it.years + ' 年前的今天'))
          : T(it.years === 1 ? 'will be 1 year' : 'will be ' + it.years + ' years', '即將滿 ' + it.years + ' 年') + ' · ' + dayMonth(e.date.d, e.date.m);
        var btn = os.el('button', {
          class: 'mem-otd__item', type: 'button',
          onclick: function () { lb.open(model.entries, e.id, btn); }
        }, [media(os, e, false), os.el('span', { class: 'mem-otd__txt' }, [os.el('strong', { text: e.title }), os.el('span', { class: 'os-muted', text: when })])]);
        strip.appendChild(btn);
      });
      otdBox.appendChild(strip);
    }
    el.appendChild(otdBox);

    // --- filters ---
    var albumIds = [], tags = [], places = [];
    model.entries.forEach(function (e) {
      if (albumIds.indexOf(e.album) < 0) albumIds.push(e.album);
      if (e.place && places.indexOf(e.place) < 0) places.push(e.place);
      e.tags.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); });
    });
    tags.sort(); places.sort();

    function select(key, label, labelZh, values, nameOf) {
      var s = os.el('select', { class: 'os-input mem-filter__sel', 'aria-label': T('Filter by ' + label, '依' + labelZh + '篩選'), onchange: function () { state[key] = s.value; render(); } },
        [option(os, '', T('all ' + label + 's', '所有' + labelZh))].concat(values.map(function (v) { return option(os, v, nameOf ? nameOf(v) : v); })));
      return s;
    }
    var selAlbum = select('album', 'album', '相簿', albumIds, function (id) { return albumTitle(model, id); });
    var selTag = select('tag', 'tag', '標籤', tags, function (t) { return '#' + t; });
    var selPlace = select('place', 'place', '地點', places);
    var clearBtn = os.el('button', {
      class: 'os-btn os-btn--small', type: 'button', text: T('clear', '清除'),
      onclick: function () { state.album = state.tag = state.place = ''; selAlbum.value = selTag.value = selPlace.value = ''; render(); }
    });
    var countEl = os.el('span', { class: 'os-muted mem-filter__count', role: 'status', 'aria-live': 'polite' });
    el.appendChild(os.el('div', { class: 'mem-filter', role: 'group', 'aria-label': T('Filters', '篩選') }, [selAlbum, selTag, selPlace, clearBtn, countEl]));

    // --- albums + (disabled) sharing ---
    var albumList = os.el('ul', { class: 'mem-albums' });
    albumIds.forEach(function (id) {
      var n = model.entries.filter(function (e) { return e.album === id; }).length;
      var hintId = 'mem-share-hint-' + id.replace(/[^\w-]/g, '');
      albumList.appendChild(os.el('li', { class: 'mem-album', dataset: { album: id } }, [
        os.el('button', {
          class: 'mem-album__name', type: 'button', 'aria-label': T('Show only album ', '只看相簿：') + albumTitle(model, id),
          onclick: function () { state.album = state.album === id ? '' : id; selAlbum.value = state.album; render(); }
        }, [os.el('strong', { text: albumTitle(model, id) }), os.el('span', { class: 'os-muted', text: ' ' + n })]),
        os.el('button', { class: 'os-btn os-btn--small mem-album__share', type: 'button', disabled: true, 'aria-disabled': 'true', 'aria-describedby': hintId, text: T('share link', '分享連結') }),
        os.el('span', { class: 'os-tag os-tag--soon mem-album__hint', id: hintId, text: T('needs hosting', '需要主機') })
      ]));
    });
    el.appendChild(os.el('details', { class: 'mem-albumbox' }, [
      os.el('summary', { text: T('Albums and sharing (' + albumIds.length + ')', '相簿與分享（' + albumIds.length + '）') }),
      albumList,
      os.el('p', { class: 'os-muted', text: T('Sharing an album by link needs real storage and a real login first. Neither exists yet, so these buttons are honest about it.', '用連結分享相簿，得先有真的儲存空間和真的登入。兩個都還沒有，所以這些按鈕很誠實。') })
    ]));

    // --- timeline ---
    var timeline = os.el('div', { class: 'mem-timeline' });
    el.appendChild(timeline);
    el.appendChild(os.el('p', { class: 'os-muted mem-foot', text: T('Not built yet: uploads, real login, the map, search, reminders by email. The plan is in docs/MEMORIES.md.', '還沒做的：上傳、真的登入、地圖、搜尋、email 提醒。計畫寫在 docs/MEMORIES.md。') }));

    function tile(e, list) {
      var btn = os.el('button', {
        class: 'mem-tile', type: 'button',
        'aria-label': e.title + ', ' + fmtDate(e.date) + (e.place ? ', ' + e.place : '') + ', ' + typeLabel(e.type) + (e.isPrivate ? T(', private', ', 私人') : ''),
        onclick: function () { lb.open(list, e.id, btn); }
      }, [
        media(os, e, false),
        os.el('span', { class: 'mem-tile__day', 'aria-hidden': 'true', text: String(e.date.d) }),
        e.isPrivate ? os.el('span', { class: 'mem-tile__lock os-cjk', 'aria-hidden': 'true', title: T('private', '私人'), text: '私' }) : null,
        os.el('span', { class: 'mem-tile__cap' }, [
          os.el('span', { class: 'mem-tile__title', text: e.title }),
          e.place ? os.el('span', { class: 'mem-tile__place os-cjk', text: e.place }) : null
        ])
      ]);
      return btn;
    }

    function render() {
      var list = visible();
      timeline.textContent = '';
      countEl.textContent = list.length === model.entries.length
        ? T(list.length === 1 ? '1 memory' : list.length + ' memories', list.length + ' 筆回憶')
        : T(list.length + ' of ' + model.entries.length, model.entries.length + ' 筆中的 ' + list.length + ' 筆');
      clearBtn.disabled = !(state.album || state.tag || state.place);
      Array.prototype.forEach.call(albumList.children, function (li) {
        li.classList.toggle('is-on', !!state.album && li.dataset.album === state.album);
      });
      if (!list.length) {
        timeline.appendChild(os.el('p', { class: 'os-card', text: T('No memories match that. Either the filters are too picky or I have not lived enough.', '沒有符合的回憶。不是篩選條件太挑，就是我活得還不夠多。') }));
        return;
      }
      var year = null, month = null, grid = null;
      list.forEach(function (e) {
        if (e.date.y !== year) {
          year = e.date.y; month = null;
          timeline.appendChild(os.el('h3', { class: 'os-title mem-year', text: String(year) }));
        }
        if (e.date.m !== month) {
          month = e.date.m;
          timeline.appendChild(os.el('h4', { class: 'mem-month', text: monthName(month) }));
          grid = os.el('div', { class: 'mem-grid' });
          timeline.appendChild(grid);
        }
        grid.appendChild(tile(e, list));
      });
    }
    render();
  }

  // ---------- app ----------
  window.SufalOS.registerApp({
    id: 'memories',
    title: 'memories',
    label: 'memories',
    title_zh: '回憶',
    label_zh: '回憶',
    icon: '憶',
    tint: 'pink',
    width: 520,
    height: 600,
    order: 30,

    peek: function (el, os) {
      el.appendChild(os.el('div', { class: 'mem-peek' }, [
        os.el('span', { class: 'mem-peek__glyph os-cjk', 'aria-hidden': 'true', text: '鎖' }),
        os.el('strong', { text: T('Private. Nice try.', '私人的。想得美。') })
      ]));
      var line = os.el('span', { class: 'os-muted', text: T('My own Google Photos. There is a demo inside with fake memories.', '我自己的 Google 相簿。裡面有個示範，放的是假回憶。') });
      el.appendChild(line);
      load().then(function (model) {
        if (!el.isConnected) return;
        var otd = onThisDay(model.entries, today());
        if (!otd.items.length) return;
        var e = otd.items[0].entry;
        el.appendChild(os.el('span', { class: 'mem-peek__otd', text: (otd.today ? T('On this day: ', '歷史上的今天：') : T('Next anniversary in ' + plural(otd.days, 'day') + ': ', '下一個週年在 ' + otd.days + ' 天後：')) + e.title }));
      }).catch(function () { /* the peek is fine without it */ });
    },

    mount: function (el, os) {
      this._el = el;
      this._lb = null;
      this._focusLock = false;
      lockView(el, os, this);
    },

    unmount: function () {
      if (this._lb) this._lb.close(true);
      this._lb = null;
      this._el = null;
    }
  });
})();
