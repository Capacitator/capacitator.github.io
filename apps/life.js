/* life.log: Sufal's whole life as one organised timeline, sorted into tracks
   (work in India, teaching, master's, cooking club, Taiwan, Mandarin, videos & posts).
   ALL facts come from data/life.json. Edit that file (or run tools/new_entry.py), not this one.
   Guide with copy-paste templates: docs/LIFE.md.
   Entries with status "todo" are known gaps and are drawn dashed and muted. Nothing is invented here.
   Language: every UI string goes through T(english, chinese); data fields go through P(obj, key).
   The shell re-mounts the window when the language changes, so nothing translated is cached. */
(function () {
  'use strict';
  var OS = window.SufalOS;
  if (!OS) return;

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var TINTS = { white: 1, pink: 1, blue: 1, yellow: 1, mint: 1 };
  var TYPES = { job: 1, activity: 1, photo: 1, instagram: 1, threads: 1, youtube: 1, note: 1 };
  var cache = null;   // normalised model, once data/life.json has loaded (makes the second hover instant)
  var uid = 0;

  /* ---------- language ---------- */

  function T(en, zh) { return (OS.t ? OS.t(en, zh) : en); }

  // data field in the current language: obj[key + '_zh'] in Chinese when it exists, else obj[key]
  function P(obj, key) {
    if (!obj) return '';
    var v = OS.pick ? OS.pick(obj, key) : obj[key];
    if (OS.isPlaceholder(v)) v = obj[key];   // a blank / placeholder translation falls back to the original
    if (OS.isPlaceholder(v)) return '';      // "PLACEHOLDER" is never shown as if it were content
    return (typeof v === 'string' || typeof v === 'number') ? String(v).trim() : '';
  }

  function has(v) { return !OS.isPlaceholder(v); }

  function typeLabel(type) {
    switch (type) {
      case 'job': return T('job', '工作');
      case 'activity': return T('activity', '活動');
      case 'photo': return T('photo', '照片');
      case 'instagram': return 'Instagram';
      case 'threads': return 'Threads';
      case 'youtube': return 'YouTube';
      default: return T('note', '筆記');
    }
  }

  /* ---------- dates ---------- */

  // "2026", "2026-11" or "2026-11-23" -> { y, m, d, key }. Anything else -> null (the entry is "undated").
  function parseDate(s) {
    var m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(s === null || s === undefined ? '' : s).trim());
    if (!m) return null;
    var y = +m[1], mo = m[2] ? +m[2] : 0, d = m[3] ? +m[3] : 0;
    if (mo > 12 || d > 31 || (m[2] && mo < 1) || (m[3] && d < 1)) return null;
    return { y: y, m: mo, d: d, key: y * 10000 + mo * 100 + d };
  }

  function fmtDate(dt) {
    if (!dt) return '';
    if (dt.d) return T(dt.d + ' ' + MONTHS[dt.m - 1] + ' ' + dt.y, dt.y + '年' + dt.m + '月' + dt.d + '日');
    if (dt.m) return T(MONTHS[dt.m - 1] + ' ' + dt.y, dt.y + '年' + dt.m + '月');
    return T(String(dt.y), dt.y + '年');
  }

  // what the card shows: "2025 – now", "Mar 2021 – Jun 2023", "Nov 2026", or "date to fill in"
  function whenText(e) {
    if (!e.date) return T('date to fill in', '日期待補');
    var start = fmtDate(e.date);
    if (e.present) return start + ' – ' + T('now', '現在');
    if (e.end && e.end.key !== e.date.key) return start + ' – ' + fmtDate(e.end);
    return start;
  }

  /* ---------- data ---------- */

  function load() {
    return OS.data('life').then(function (raw) { cache = normalise(raw); return cache; });
  }

  // Only same-site relative paths or https URLs count as a real image. Everything else is a placeholder tile.
  function imgUrl(v) {
    if (!has(v) || typeof v !== 'string') return '';
    v = v.trim();
    if (/^https:\/\//i.test(v)) return v;
    if (/^[\w][\w\-./%]*$/.test(v) && v.indexOf('..') < 0) return v;
    return '';
  }

  function hash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h;
  }

  function normalise(raw) {
    raw = (raw && typeof raw === 'object') ? raw : {};
    var tracks = [], byId = {};
    (Array.isArray(raw.tracks) ? raw.tracks : []).forEach(function (t) {
      if (!t || typeof t.id !== 'string' || byId[t.id]) return;
      var track = { id: t.id, raw: t, tint: TINTS[t.tint] ? t.tint : 'white', count: 0 };
      byId[t.id] = track; tracks.push(track);
    });

    var entries = [];
    (Array.isArray(raw.entries) ? raw.entries : []).forEach(function (r, i) {
      if (!r || typeof r !== 'object') return;
      var tid = typeof r.track === 'string' && r.track ? r.track : 'other';
      if (!byId[tid]) {   // an entry in a track nobody declared still shows up, under its own id
        byId[tid] = { id: tid, raw: { name: tid }, tint: 'white', count: 0 };
        tracks.push(byId[tid]);
      }
      var date = parseDate(r.date);
      var present = String(r.end || '').trim().toLowerCase() === 'present';
      var status = String(r.status || '').trim().toLowerCase();
      var snap = (r.snapshot && typeof r.snapshot === 'object') ? r.snapshot : null;
      var images = [];
      (Array.isArray(r.images) ? r.images : []).forEach(function (im) {
        if (typeof im === 'string') im = { src: im };
        if (!im || typeof im !== 'object' || !has(im.src)) return;
        images.push({ src: imgUrl(im.src), raw: im });   // src '' = unusable path -> placeholder tile
      });
      byId[tid].count++;
      entries.push({
        id: String(r.id || 'entry-' + i), raw: r, track: byId[tid],
        type: TYPES[r.type] ? r.type : 'note',
        date: date, end: present ? null : parseDate(r.end), present: present,
        todo: status === 'todo', planned: status === 'planned',
        highlight: r.highlight === true,
        images: images, snap: snap,
        url: has(r.url) ? String(r.url).trim() : '',
        n: i
      });
    });

    // newest first; entries without a date go last, in file order
    entries.sort(function (a, b) {
      if (!a.date || !b.date) return (a.date ? 0 : 1) - (b.date ? 0 : 1) || a.n - b.n;
      return (b.date.key - a.date.key) || a.n - b.n;
    });

    var profiles = (Array.isArray(raw.profiles) ? raw.profiles : []).filter(function (p) { return p && has(p.name); });
    return { tracks: tracks, entries: entries, profiles: profiles };
  }

  // the latest thing that really happened: dated, not a gap, not a plan
  function latest(model) {
    for (var i = 0; i < model.entries.length; i++) {
      var e = model.entries[i];
      if (e.date && !e.todo && !e.planned) return e;
    }
    return null;
  }

  function trackName(t) { return P(t.raw, 'name') || t.id; }

  /* ---------- pictures ---------- */

  // A picture that can never be a broken-image icon: the patterned box is the fallback, the <img> sits on top
  // and removes itself if it fails to load.
  function picture(os, src, alt, seed, missingText) {
    var box = os.el('span', { class: 'lf-pic lf-pat-' + (hash(seed) % 4) });
    var label = os.el('span', { class: 'lf-pic__none', text: missingText });
    box.appendChild(label);
    if (src) {
      var img = os.el('img', { src: src, alt: alt, loading: 'lazy', decoding: 'async' });
      img.addEventListener('load', function () { box.classList.add('has-img'); });
      img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); box.classList.remove('has-img'); });
      box.appendChild(img);
    }
    return box;
  }

  /* ---------- lightbox (on <body> so it covers the screen; carries .app-life for the scoped CSS) ---------- */

  function Lightbox(os) {
    var self = this, list = [], index = 0, opener = null, node = null, lbId = 'lf-lb-title-' + (++uid);

    var title = os.el('h3', { class: 'os-title lf-lb__title', id: lbId });
    var count = os.el('span', { class: 'lf-lb__count' });
    var stage = os.el('div', { class: 'lf-lb__stage' });
    var cap = os.el('p', { class: 'lf-lb__cap' });
    var live = os.el('span', { class: 'lf-sr', 'aria-live': 'polite' });
    var closeBtn = os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: T('close', '關閉') + ' ×', 'aria-label': T('Close (Escape)', '關閉（Esc）'), onclick: function () { self.close(); } });
    var prevBtn = os.el('button', { class: 'os-btn', type: 'button', text: '← ' + T('previous', '上一張'), 'aria-label': T('Previous picture (left arrow)', '上一張（左方向鍵）'), onclick: function () { self.step(-1); } });
    var nextBtn = os.el('button', { class: 'os-btn', type: 'button', text: T('next', '下一張') + ' →', 'aria-label': T('Next picture (right arrow)', '下一張（右方向鍵）'), onclick: function () { self.step(1); } });
    var panel = os.el('div', { class: 'lf-lb__panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': lbId, tabindex: '-1' }, [
      os.el('div', { class: 'lf-lb__bar' }, [os.el('span', { class: 'os-cjk', lang: 'zh-Hant', 'aria-hidden': 'true', text: '生' }), count, closeBtn]),
      stage, title, cap,
      os.el('div', { class: 'lf-lb__nav' }, [prevBtn, os.el('span', { class: 'os-muted lf-lb__keys', text: T('← → to flip, Esc to close', '← → 換張，Esc 關閉') }), nextBtn]),
      live
    ]);

    function show() {
      var it = list[index];
      if (!it) return;
      stage.textContent = '';
      stage.appendChild(picture(os, it.src, it.alt, it.seed, T('This picture has not been uploaded yet. It lives on in my head.', '這張照片還沒上傳，目前只存在我的腦海裡。')));
      title.textContent = it.title;
      cap.textContent = it.alt;
      cap.hidden = !it.alt;
      count.textContent = (index + 1) + ' / ' + list.length;
      prevBtn.disabled = index === 0;
      nextBtn.disabled = index === list.length - 1;
      live.textContent = (it.alt || it.title) + ', ' + (index + 1) + ' / ' + list.length;
    }

    function onKey(ev) {
      var k = ev.key;
      // preventDefault is what tells the shell "this Escape was mine, do not close the window" (see ARCHITECTURE.md)
      if (k === 'Escape' || k === 'Esc') { ev.preventDefault(); self.close(); return; }
      if (k === 'ArrowLeft') { ev.preventDefault(); self.step(-1); return; }
      if (k === 'ArrowRight') { ev.preventDefault(); self.step(1); return; }
      if (k === 'Home') { ev.preventDefault(); index = 0; show(); return; }
      if (k === 'End') { ev.preventDefault(); index = list.length - 1; show(); return; }
      if (k === 'Tab') {   // keep focus inside the lightbox
        var f = Array.prototype.filter.call(panel.querySelectorAll('button'), function (b) { return !b.disabled; });
        if (!f.length) { ev.preventDefault(); panel.focus(); return; }
        var first = f[0], last = f[f.length - 1], cur = document.activeElement;
        if (ev.shiftKey && (cur === first || cur === panel)) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && (cur === last || !panel.contains(cur))) { ev.preventDefault(); first.focus(); }
      }
    }

    this.open = function (items, start, from) {
      list = items.slice();
      if (!list.length) return;
      index = Math.max(0, Math.min(start || 0, list.length - 1));
      opener = from || document.activeElement;
      if (!node) {
        node = os.el('div', { class: 'app-life lf-lb', onkeydown: onKey, onclick: function (ev) { if (ev.target === node) self.close(); } }, panel);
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
      if (node.parentNode) node.parentNode.removeChild(node);
      node = null;
      if (!silent && opener && document.body.contains(opener) && opener.focus) opener.focus();
      opener = null;
    };
  }

  /* ---------- card pieces ---------- */

  // every picture of an entry, in lightbox order: the saved snapshot first (if any), then the photos
  function gallery(e) {
    var title = P(e.raw, 'title') || T('untitled', '未命名');
    var items = [];
    if (e.snap && has(e.snap.image)) {
      items.push({ src: imgUrl(e.snap.image), alt: T('Saved snapshot of the post', '貼文的存檔截圖'), title: title, seed: e.id + ':snap', snap: true });
    }
    e.images.forEach(function (im, i) {
      items.push({ src: im.src, alt: P(im.raw, 'alt'), title: title, seed: e.id + ':' + i });
    });
    return items;
  }

  function thumbStrip(os, e, items, lb) {
    var photos = items.filter(function (it) { return !it.snap; });
    if (!photos.length) return null;
    return os.el('div', { class: 'lf-thumbs', role: 'group', 'aria-label': T('Photos', '照片') }, photos.map(function (it, i) {
      var btn = os.el('button', {
        class: 'lf-thumb', type: 'button',
        'aria-label': T('Open photo ' + (i + 1) + ' of ' + photos.length, '打開第 ' + (i + 1) + ' 張照片，共 ' + photos.length + ' 張') + (it.alt ? ': ' + it.alt : ''),
        onclick: function () { lb.open(items, items.indexOf(it), btn); }
      }, picture(os, it.src, '', it.seed, T('no photo yet', '還沒有照片')));
      return btn;
    }));
  }

  // Instagram / Threads: the copy saved in this repo (so the entry survives if the post is deleted) + the original link
  function snapshotBlock(os, e, items, lb) {
    var s = e.snap || {};
    var author = has(s.author) ? String(s.author) : '';
    var captured = parseDate(s.capturedAt);
    var caption = P(s, 'caption');
    var snapItem = items.filter(function (it) { return it.snap; })[0];
    var where = e.type === 'threads' ? 'Threads' : 'Instagram';

    var shot;
    if (snapItem) {
      shot = os.el('button', {
        class: 'lf-snap__shot', type: 'button', 'aria-label': T('Open the saved snapshot', '打開存檔截圖'),
        onclick: function () { lb.open(items, items.indexOf(snapItem), shot); }
      }, picture(os, snapItem.src, '', snapItem.seed, T('snapshot not saved yet', '截圖還沒存')));
    } else {
      shot = os.el('div', { class: 'lf-snap__shot' }, picture(os, '', '', e.id + ':snap', T('snapshot not saved yet', '截圖還沒存')));
    }

    return os.el('figure', { class: 'lf-snap' }, [
      os.el('div', { class: 'lf-snap__head' }, [
        os.el('span', { class: 'lf-label', text: T('saved copy', '存檔備份') + ' · ' + where }),
        author ? os.el('span', { class: 'lf-snap__author', text: author }) : null,
        captured ? os.el('span', { class: 'os-muted', text: T('saved ' + fmtDate(captured), fmtDate(captured) + ' 存檔') }) : null
      ]),
      shot,
      os.el('figcaption', { class: 'lf-snap__cap' + (caption ? '' : ' lf-gap'), text: caption || T('Caption to be pasted in.', '貼文文字待補。') }),
      os.el('div', { class: 'os-row' }, os.link(e.url, T('open original post', '看原始貼文'), { class: 'os-btn--small' }))
    ]);
  }

  function youtubeId(url) {
    var m = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#\/]|$)/i.exec(url || '');
    return m ? m[1] : '';
  }

  // YouTube: saved thumbnail (or a pattern) as the poster. Nothing is requested from YouTube until the visitor clicks.
  function youtubeBlock(os, e) {
    var id = youtubeId(e.url);
    var title = P(e.raw, 'title') || 'YouTube';
    // No saved snapshot: use YouTube's own thumbnail so the timeline reads as a wall of the actual videos.
    var poster = picture(os, (e.snap && e.snap.image) ? imgUrl(e.snap.image) : (id ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : ''), '', e.id + ':yt', id ? '' : T('video link not added yet', '影片連結還沒加'));
    var frame = os.el('div', { class: 'lf-yt__frame' });
    if (id) {
      var play = os.el('button', {
        class: 'lf-yt__play', type: 'button', 'aria-label': T('Play the video here: ', '在這裡播放影片：') + title,
        onclick: function () {
          frame.textContent = '';
          frame.appendChild(os.el('iframe', {
            src: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0', title: title,
            allow: 'accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true,
            referrerpolicy: 'strict-origin-when-cross-origin'
          }));
        }
      }, [poster, os.el('span', { class: 'lf-yt__btn', 'aria-hidden': 'true' }, [os.el('span', { class: 'lf-yt__tri' }), T('play here', '在這裡播放')])]);
      frame.appendChild(play);
    } else {
      frame.appendChild(poster);
    }
    return os.el('div', { class: 'lf-yt' }, [
      frame,
      os.el('div', { class: 'os-row' }, [
        os.link(e.url, T('open on YouTube', '到 YouTube 看'), { class: 'os-btn--small' }),
        id ? os.el('span', { class: 'os-muted', text: T('The player only loads when you press play.', '按下播放才會載入播放器。') }) : null
      ])
    ]);
  }

  function card(os, e, lb) {
    var title = P(e.raw, 'title'), place = P(e.raw, 'place'), text = P(e.raw, 'text');
    var dateNote = P(e.raw, 'dateNote'), caveat = P(e.raw, 'caveat');
    var items = gallery(e);
    var social = e.type === 'instagram' || e.type === 'threads';

    var paras = text ? text.split(/\n\s*\n/).map(function (p) { return os.el('p', { class: 'lf-card__text', text: p }); }) : null;

    return os.el('li', { class: 'lf-item' },
      os.el('article', {
        class: 'lf-card lf-tint-' + e.track.tint + (e.todo ? ' is-todo' : '') + (e.planned ? ' is-planned' : '') + (e.highlight ? ' is-highlight' : ''),
        'data-key': /^[\w.-]{1,120}$/.test(String(e.id)) ? e.id : null,   // lets a link open this one entry: #life/<id> (os.reveal)
        'aria-label': (title || T('untitled', '未命名')) + (e.todo ? ' (' + T('to fill in', '待補') + ')' : '')
      }, [
        os.el('div', { class: 'lf-card__meta' }, [
          os.el('span', { class: 'os-tag lf-tag lf-tint-' + e.track.tint, text: trackName(e.track) }),
          os.el('span', { class: 'os-tag os-tag--soon', text: typeLabel(e.type) }),
          e.highlight ? os.el('span', { class: 'os-tag lf-tag--hi', text: T('highlight', '精選') }) : null,
          e.planned ? os.el('span', { class: 'os-tag os-tag--soon', text: T('planned', '計畫中') }) : null,
          e.todo ? os.el('span', { class: 'os-tag os-tag--soon lf-tag--todo', text: T('to fill in', '待補') }) : null
        ]),
        os.el('div', { class: 'lf-card__when' + (e.date ? '' : ' lf-gap') }, [
          whenText(e),
          dateNote ? os.el('span', { class: 'os-muted', text: ' (' + dateNote + ')' }) : null
        ]),
        os.el('h4', { class: 'lf-card__title' + (title ? '' : ' lf-gap'), text: title || T('Title to be filled in', '標題待補') }),
        place ? os.el('div', { class: 'lf-card__place os-cjk' }, [os.el('span', { class: 'lf-label', text: T('where', '地點') }), ' ', place])
              : (e.todo ? os.el('div', { class: 'lf-card__place lf-gap' }, [os.el('span', { class: 'lf-label', text: T('where', '地點') }), ' ', T('to be filled in', '待補')]) : null),
        paras,
        caveat ? os.el('p', { class: 'lf-card__caveat', text: caveat }) : null,
        social ? snapshotBlock(os, e, items, lb) : null,
        e.type === 'youtube' ? youtubeBlock(os, e) : null,
        thumbStrip(os, e, items, lb),
        (!social && e.type !== 'youtube' && e.url) ? os.el('div', { class: 'os-row' }, os.link(e.url, T('open link', '打開連結'), { class: 'os-btn--small' })) : null
      ])
    );
  }

  /* ---------- the app ---------- */

  OS.registerApp({
    id: 'life',
    title: 'life.log',
    title_zh: '人生.log',
    label: 'life.log',
    label_zh: '人生.log',
    icon: '生',
    tint: 'pink',
    width: 560,
    height: 600,
    order: 25,
    // page: the plain page with the same content. The desktop icon becomes a real link to it (see docs/ARCHITECTURE.md).
    page: 'life/',

    // Hover card: how many entries per track + the latest thing that actually happened.
    peek: function (el, os) {
      function draw(model) {
        el.textContent = '';
        el.appendChild(os.el('strong', { text: T('My whole life, filed.', '我的人生，歸檔完畢。') }));
        el.appendChild(os.el('div', { class: 'lf-peek__tracks' }, model.tracks.map(function (t) {
          return os.el('span', { class: 'lf-peek__track lf-tint-' + t.tint }, [trackName(t), ' ', os.el('b', { text: String(t.count) })]);
        })));
        var last = latest(model);
        if (last) {
          el.appendChild(os.el('span', { class: 'lf-peek__last' }, [
            os.el('span', { class: 'lf-label', text: T('latest', '最新') }), ' ',
            fmtDate(last.date) + ': ' + (P(last.raw, 'title') || T('untitled', '未命名'))
          ]));
        }
      }
      if (cache) { draw(cache); return; }
      el.appendChild(os.el('span', { class: 'os-muted', text: T('Looking up my own life…', '正在翻我自己的人生…') }));
      load().then(draw).catch(function () {
        el.textContent = '';
        el.appendChild(os.el('span', { class: 'os-muted', text: T('Could not load my life. Relatable.', '載入不了我的人生。很真實。') }));
      });
    },

    mount: function (el, os) {
      var alive = true, lb = new Lightbox(os);
      this._kill = function () { alive = false; lb.close(true); };

      var state = { on: {}, hi: false };   // on = selected track ids (none selected = all)
      var model = null, chips = [], allChip = null;

      el.appendChild(os.el('div', { class: 'lf-head' }, [
        os.el('h3', { class: 'os-title', text: T('My life, in order. Mostly.', '我的人生，照順序排。大致上。') }),
        os.el('p', { class: 'lf-intro', text: T(
          'Everything I have done, filed by an organising freak with an unorganised life. Dashed cards are gaps I still owe myself.',
          '我做過的每件事，由一個生活很亂的整理狂負責歸檔。虛線的卡片是我還欠自己的空白。') })
      ]));

      var profileRow = os.el('div', { class: 'os-row lf-profiles' });
      var chipRow = os.el('div', { class: 'lf-chips', role: 'group', 'aria-label': T('Filter by track', '依分類篩選') });
      var hiBtn = os.el('button', {
        class: 'lf-toggle', type: 'button', 'aria-pressed': 'false',
        onclick: function () { state.hi = !state.hi; hiBtn.setAttribute('aria-pressed', state.hi ? 'true' : 'false'); render(); }
      }, [os.el('span', { class: 'lf-toggle__box', 'aria-hidden': 'true' }), T('highlights only', '只看精選')]);
      var countEl = os.el('span', { class: 'os-muted lf-count', role: 'status', 'aria-live': 'polite' });
      var listEl = os.el('div', { class: 'lf-timeline' }, os.el('p', { class: 'os-muted', text: T('Loading my life. It took me 28 years too.', '人生載入中。我自己也花了 28 年。') }));

      el.appendChild(profileRow);
      el.appendChild(chipRow);
      el.appendChild(os.el('div', { class: 'lf-bar' }, [hiBtn, countEl]));
      el.appendChild(listEl);

      function anyOn() { for (var k in state.on) if (state.on[k]) return true; return false; }

      function visible() {
        var some = anyOn();
        return model.entries.filter(function (e) {
          return (!some || state.on[e.track.id]) && (!state.hi || e.highlight);
        });
      }

      function syncChips() {
        var some = anyOn();
        allChip.setAttribute('aria-pressed', some ? 'false' : 'true');
        chips.forEach(function (c) { c.btn.setAttribute('aria-pressed', state.on[c.id] ? 'true' : 'false'); });
      }

      function buildChips() {
        chipRow.textContent = '';
        chips = [];
        function chip(label, n, tint, onclick) {
          return os.el('button', { class: 'lf-chip' + (tint ? ' lf-tint-' + tint : ''), type: 'button', 'aria-pressed': 'false', onclick: onclick },
            [label, os.el('span', { class: 'lf-chip__n', text: String(n) })]);
        }
        allChip = chip(T('All', '全部'), model.entries.length, '', function () { state.on = {}; syncChips(); render(); });
        chipRow.appendChild(allChip);
        model.tracks.forEach(function (t) {
          var btn = chip(trackName(t), t.count, t.tint, function () {
            state.on[t.id] = !state.on[t.id];   // multi-select: tap several tracks to combine them
            syncChips(); render();
          });
          chips.push({ id: t.id, btn: btn });
          chipRow.appendChild(btn);
        });
        syncChips();
      }

      function buildProfiles() {
        profileRow.textContent = '';
        if (!model.profiles.length) { profileRow.hidden = true; return; }
        profileRow.appendChild(os.el('span', { class: 'lf-label', text: T('the live versions', '現場直播版') }));
        model.profiles.forEach(function (p) {
          var label = String(p.name) + (has(p.handle) ? ' ' + p.handle : '');
          profileRow.appendChild(os.link(p.url, label, { class: 'os-btn--small' }));
        });
      }

      function render() {
        var list = visible();
        listEl.textContent = '';
        var gaps = list.filter(function (e) { return e.todo; }).length;
        countEl.textContent = (list.length === model.entries.length
          ? T(list.length + (list.length === 1 ? ' entry' : ' entries'), '共 ' + list.length + ' 筆')
          : T(list.length + ' of ' + model.entries.length, model.entries.length + ' 筆中的 ' + list.length + ' 筆'))
          + (gaps ? T(' · ' + gaps + ' to fill in', ' · ' + gaps + ' 筆待補') : '');

        if (!list.length) {
          listEl.appendChild(os.el('p', { class: 'os-card lf-empty', text: T('Nothing here yet. I was busy living it.', '這裡還空空的。我忙著過生活，還沒空寫。') }));
          return;
        }
        var group = null, ol = null;
        list.forEach(function (e) {
          var g = e.date ? String(e.date.y) : 'none';
          if (g !== group) {
            group = g;
            listEl.appendChild(os.el('h3', { class: 'os-title lf-year' + (e.date ? '' : ' lf-year--none') },
              e.date ? T(String(e.date.y), e.date.y + ' 年') : T('No date yet', '日期待補')));
            if (!e.date) listEl.appendChild(os.el('p', { class: 'os-muted lf-year__sub', text: T('These happened. I just have not written down when.', '這些事真的發生過，只是我還沒寫下是什麼時候。') }));
            ol = os.el('ol', { class: 'lf-list' });
            listEl.appendChild(ol);
          }
          ol.appendChild(card(os, e, lb));
        });
      }

      function ready(m) {
        if (!alive) return;
        model = m;
        buildProfiles();
        buildChips();
        render();
      }
      function fail() {
        if (!alive) return;
        listEl.textContent = '';
        listEl.appendChild(os.el('p', { class: 'os-muted', text: T('Could not load my life. Blame the wifi, not me. (This needs a web server: opening the file directly will not work.)', '載入不了我的人生。怪 wifi，不要怪我。（需要透過網頁伺服器開啟，直接點檔案不行。）') }));
        listEl.appendChild(os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: T('try again', '再試一次'), onclick: go }));
      }
      function go() { load().then(ready).catch(fail); }

      if (cache) ready(cache); else go();
    },

    unmount: function () {
      if (this._kill) this._kill();
      this._kill = null;
    }
  });
})();
