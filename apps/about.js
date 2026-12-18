/* about.txt: who Sufal is (tab 1) and a year-by-year timeline (tab 2).
   ALL words and facts come from data/about.json and data/timeline.json. Edit those, not this file.
   Unknown values in the JSON are the string "PLACEHOLDER" and are shown as "to be filled in". */
(function () {
  'use strict';
  if (!window.SufalOS) return;

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAY = 86400000;
  function todo() { return window.SufalOS.t('to be filled in', '待補'); }   // a function, not a constant: the language can change
  var cache = null;     // { about, items } once both files have loaded (makes the 2nd hover instant)
  var uid = 0;

  /* ---------- data helpers ---------- */

  function load(os) {
    return Promise.all([os.data('about'), os.data('timeline')]).then(function (r) {
      cache = { about: (r[0] && typeof r[0] === 'object') ? r[0] : {}, items: timelineItems(r[1]) };
      return cache;
    });
  }

  // timeline.json may be a plain array (old shape) or { items: [...] } (current shape)
  function timelineItems(raw) {
    var list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.items) ? raw.items : []);
    return list.filter(function (it) { return it && typeof it === 'object'; });
  }

  function str(v) { return (typeof v === 'string' || typeof v === 'number') ? String(v) : ''; }

  // "2026-11" -> "Nov 2026"; anything else is shown as written
  function prettyWhen(when) {
    var m = /^(\d{4})-(\d{2})$/.exec(when);
    if (m && +m[2] >= 1 && +m[2] <= 12) return window.SufalOS.t(MONTHS[+m[2] - 1] + ' ' + m[1], m[1] + ' 年 ' + (+m[2]) + ' 月');
    return when;
  }

  function isPlanned(it) {
    return str(it.status).toLowerCase() === 'planned' || /planned/i.test(str(it.when));
  }

  // latest thing that has actually happened: the last entry that is not planned
  function latest(items) {
    for (var i = items.length - 1; i >= 0; i--) if (!isPlanned(items[i])) return items[i];
    return null;
  }

  // Day counter. Only from an entry that carries a real date AND a counter label.
  // Returns null when there is nothing honest to show.
  function counterFrom(items, os) {
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (os.isPlaceholder(it.date) || os.isPlaceholder(it.counter)) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(it.date)) continue;
      var t = Date.parse(it.date + 'T00:00:00Z');
      if (isNaN(t)) continue;
      var days = Math.floor((Date.now() - t) / DAY);
      if (days < 0) continue;
      return {
        days: days,
        label: str(os.pick(it, 'counter')),
        approx: it.approximate !== false,   // unless the JSON says the date is exact, we say "roughly"
        note: os.isPlaceholder(it.dateNote) ? '' : str(os.pick(it, 'dateNote'))
      };
    }
    return null;
  }

  // a photo path is only trusted if it is a relative path inside the site or an https URL
  function photoSrc(v, os) {
    if (os.isPlaceholder(v) || typeof v !== 'string') return '';
    v = v.trim();
    if (/^https:\/\//i.test(v)) return v;
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) || v.indexOf('//') === 0) return '';
    return v;
  }

  /* ---------- pieces ---------- */

  function photoSlot(about, os) {
    var frame = os.el('div', { class: 'ab-photo' });
    function placeholder() {
      frame.textContent = '';
      frame.classList.add('is-empty');
      frame.appendChild(os.el('span', { class: 'ab-photo__glyph os-cjk', lang: 'zh-Hant', 'aria-hidden': 'true', text: '我' }));
      frame.appendChild(os.el('span', { class: 'ab-photo__cap', text: os.t('photo coming soon', '照片敬請期待') }));
    }
    var src = photoSrc(about.photo, os);
    if (!src) { placeholder(); return frame; }
    frame.appendChild(os.el('img', {
      src: src, loading: 'lazy', decoding: 'async',
      alt: os.isPlaceholder(about.photoAlt) ? os.t('Photo of ' + (str(about.name) || 'me'), (str(about.name) || '我') + '的照片') : str(os.pick(about, 'photoAlt')),
      onerror: placeholder
    }));
    return frame;
  }

  function counterBox(c, os) {
    if (!c) return null;
    // English: "roughly 512 days in Taiwan". Chinese puts the label first: "來台灣 512 天左右".
    var zh = os.lang() === 'zh';
    return os.el('div', { class: 'ab-counter os-screen' }, [
      os.el('small', { text: zh ? c.label : (c.approx ? 'roughly' : 'exactly') }),
      os.el('strong', { text: String(c.days) }),
      os.el('span', { text: zh ? (c.approx ? '天左右' : '天整') : c.label }),
      c.note ? os.el('small', { class: 'ab-counter__note', text: zh ? '（' + c.note + '）' : '(' + c.note + ')' }) : null
    ]);
  }

  function aboutView(data, os) {
    var a = data.about, kids = [];
    var name = os.isPlaceholder(a.name) ? os.t('me', '我') : str(os.pick(a, 'name'));
    var TODO = todo();

    var facts = (Array.isArray(a.facts) ? a.facts : []).filter(function (f) { return f && !os.isPlaceholder(f.label); });
    var dl = os.el('dl', { class: 'ab-facts' }, facts.map(function (f) {
      var missing = os.isPlaceholder(f.value);
      return os.el('div', null, [
        os.el('dt', { text: str(os.pick(f, 'label')) }),
        os.el('dd', { class: missing ? 'ab-todo' : null, text: missing ? TODO : str(os.pick(f, 'value')) })
      ]);
    }));

    kids.push(os.el('div', { class: 'ab-head' }, [
      photoSlot(a, os),
      os.el('div', { class: 'ab-head__text' }, [
        os.el('h3', { class: 'os-title', text: os.t('Hi, I\'m ' + name + '.', '嗨，我是 ' + name + '。') }),
        os.isPlaceholder(a.oneLiner) ? null : os.el('p', { class: 'ab-oneliner', text: str(os.pick(a, 'oneLiner')) }),
        facts.length ? dl : null
      ])
    ]));

    var bioRaw = os.pick(a, 'bio');
    var bio = (Array.isArray(bioRaw) ? bioRaw : []).filter(function (p) { return !os.isPlaceholder(p); });
    if (bio.length) {
      kids.push(os.el('div', { class: 'ab-bio' }, bio.map(function (p) { return os.el('p', { text: str(p) }); })));
    } else {
      kids.push(os.el('p', { class: 'ab-todo', text: os.t('Bio ' + TODO + '. I am a good talker, apparently not a fast typer.', '自我介紹' + TODO + '。我很會講話，打字顯然沒那麼快。') }));
    }

    kids.push(counterBox(counterFrom(data.items, os), os));

    var wantsRaw = os.pick(a, 'wants');
    var wants = (Array.isArray(wantsRaw) ? wantsRaw : []).filter(function (w) { return !os.isPlaceholder(w); });
    if (wants.length) {
      kids.push(os.el('div', { class: 'ab-wants' }, [
        os.el('span', { class: 'ab-label', text: os.t('currently trying to', '目前正在努力') }),
        os.el('div', { class: 'os-row' }, wants.map(function (w, i) {
          return os.el('span', { class: 'os-tag' + (i % 3 === 1 ? ' os-tag--pink' : i % 3 === 2 ? ' os-tag--blue' : ''), text: str(w) });
        }))
      ]));
    }

    if (!os.isPlaceholder(a.signoff)) kids.push(os.el('p', { class: 'os-muted ab-signoff', text: str(os.pick(a, 'signoff')) }));
    return kids;
  }

  function timelineView(data, os) {
    var items = data.items, TODO = todo();
    if (!items.length) return [os.el('p', { class: 'ab-todo', text: os.t('Timeline ' + TODO + '. Allegedly things have happened.', '時間軸' + TODO + '。據說是有發生過一些事。') })];
    var now = latest(items);
    var list = os.el('ol', { class: 'ab-tl' }, items.map(function (it) {
      var noWhen = os.isPlaceholder(it.when), noTitle = os.isPlaceholder(it.title), noNote = os.isPlaceholder(it.note);
      var planned = isPlanned(it);
      return os.el('li', { class: 'ab-tl__item' + (planned ? ' is-planned' : '') + (noNote || noWhen ? ' has-gap' : '') + (it === now ? ' is-latest' : '') }, [
        os.el('span', { class: 'ab-tl__dot', 'aria-hidden': 'true' }),
        os.el('div', { class: 'ab-tl__when' }, [
          os.el('span', { class: 'os-tag' + (noWhen ? ' os-tag--soon' : planned ? ' os-tag--soon' : ''), text: noWhen ? os.t('year: ', '年份：') + TODO : prettyWhen(str(os.pick(it, 'when'))) }),
          it === now ? os.el('span', { class: 'os-tag os-tag--pink', text: os.t('latest', '最新') }) : null
        ]),
        os.el('strong', { class: 'ab-tl__title' + (noTitle ? ' ab-todo' : ''), text: noTitle ? TODO : str(os.pick(it, 'title')) }),
        os.el('span', { class: 'ab-tl__note' + (noNote ? ' ab-todo' : ''), text: noNote ? TODO : str(os.pick(it, 'note')) })
      ]);
    }));
    var gaps = items.filter(function (it) { return os.isPlaceholder(it.when) || os.isPlaceholder(it.note) || os.isPlaceholder(it.title); }).length;
    return [
      counterBox(counterFrom(items, os), os),
      list,
      gaps ? os.el('p', { class: 'os-muted', text: os.t(gaps + (gaps === 1 ? ' entry has' : ' entries have') + ' holes in ' + (gaps === 1 ? 'it' : 'them') + '. Organising freak, unorganised life. Working on it.', '有 ' + gaps + ' 筆還有洞。整理控，人生卻亂七八糟。正在補。') }) : null
    ];
  }

  function fill(node, kids, os) {
    node.textContent = '';
    kids.forEach(function (k) { if (k) node.appendChild(k); });
  }

  /* ---------- the app ---------- */

  window.SufalOS.registerApp({
    id: 'about',
    title: 'about.txt',
    label: 'about.txt',
    title_zh: '關於我.txt',
    label_zh: '關於我.txt',
    icon: '我',
    tint: 'blue',
    width: 430,
    height: 540,
    order: 20,
    // page: the plain page with the same content. The desktop icon becomes a real link to it (see docs/ARCHITECTURE.md).
    page: 'about/',

    // Hover card: one-line bio + the latest thing that happened.
    peek: function (el, os) {
      function draw(data) {
        if (!el.isConnected && el.parentNode === null) return;   // card already swapped to another app
        el.textContent = '';
        var a = data.about, last = latest(data.items);
        el.appendChild(os.el('strong', { text: os.isPlaceholder(a.oneLiner) ? os.t('One-line bio: ' + todo() + '.', '一句話自介：' + todo() + '。') : str(os.pick(a, 'oneLiner')) }));
        if (last && !os.isPlaceholder(last.title)) {
          el.appendChild(os.el('span', { class: 'os-muted ab-peek-last' }, [
            os.el('span', { class: 'ab-label', text: os.t('latest', '最新') }),
            (os.isPlaceholder(last.when) ? '' : prettyWhen(str(os.pick(last, 'when'))) + os.t(': ', '：')) + str(os.pick(last, 'title'))
          ]));
        }
      }
      if (cache) { draw(cache); return; }
      el.appendChild(os.el('span', { class: 'os-muted', text: os.t('Remembering who I am…', '正在回想我是誰…') }));
      load(os).then(draw).catch(function () {
        el.textContent = '';
        el.appendChild(os.el('span', { class: 'os-muted', text: os.t('Could not load my own bio. Identity crisis.', '連自己的自介都載不出來。身分認同危機。') }));
      });
    },

    mount: function (el, os) {
      var n = ++uid, alive = true;
      this._kill = function () { alive = false; };

      var TABS = [
        { key: 'me', label: os.t('about me', '關於我'), build: aboutView },
        { key: 'timeline', label: os.t('timeline', '時間軸'), build: timelineView }
      ];
      var current = 0;

      var tabs = TABS.map(function (t, i) {
        return os.el('button', {
          class: 'ab-tab', type: 'button', role: 'tab', id: 'ab-tab-' + n + '-' + t.key,
          'aria-controls': 'ab-panel-' + n + '-' + t.key, 'aria-selected': i === 0 ? 'true' : 'false',
          tabindex: i === 0 ? '0' : '-1', text: t.label,
          onclick: function () { select(i, false); }
        });
      });
      var panels = TABS.map(function (t, i) {
        return os.el('div', {
          class: 'ab-panel', role: 'tabpanel', id: 'ab-panel-' + n + '-' + t.key,
          'aria-labelledby': 'ab-tab-' + n + '-' + t.key, tabindex: '0', hidden: i !== 0
        }, os.el('p', { class: 'os-muted', text: os.t('Loading. I am usually late too.', '載入中。我平常也會遲到。') }));
      });

      function select(i, focus) {
        current = (i + TABS.length) % TABS.length;
        tabs.forEach(function (b, j) {
          b.setAttribute('aria-selected', j === current ? 'true' : 'false');
          b.setAttribute('tabindex', j === current ? '0' : '-1');
          panels[j].hidden = j !== current;
        });
        if (focus) tabs[current].focus();
      }

      var tablist = os.el('div', {
        class: 'ab-tabs', role: 'tablist', 'aria-label': os.t('About sections', '關於我的分頁'),
        onkeydown: function (ev) {
          if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') { ev.preventDefault(); select(current + 1, true); }
          else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') { ev.preventDefault(); select(current - 1, true); }
          else if (ev.key === 'Home') { ev.preventDefault(); select(0, true); }
          else if (ev.key === 'End') { ev.preventDefault(); select(TABS.length - 1, true); }
        }
      }, tabs);

      el.appendChild(tablist);
      panels.forEach(function (p) { el.appendChild(p); });

      function render(data) {
        if (!alive) return;
        TABS.forEach(function (t, i) { fill(panels[i], t.build(data, os), os); });
      }
      function fail() {
        if (!alive) return;
        panels.forEach(function (p) {
          fill(p, [
            os.el('p', { class: 'os-muted', text: os.t('Could not load this bit. Blame the wifi, not me. (This needs a web server: opening the file directly will not work.)', '這一段載不出來。要怪就怪 wifi，別怪我。（這需要網頁伺服器，直接打開檔案是不行的。）') }),
            os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: os.t('try again', '再試一次'), onclick: go })
          ], os);
        });
      }
      function go() { load(os).then(render).catch(fail); }

      if (cache) render(cache);
      go();   // os.data is cached, so this is free after the first time
    },

    unmount: function () {
      if (this._kill) this._kill();
      this._kill = null;
    }
  });
})();
