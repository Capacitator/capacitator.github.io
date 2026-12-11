/*
  Formal CV: one script for /pro/ (English) and /pro/zh/ (Chinese).

  The HTML file already holds the whole CV as plain HTML, between the comments "cv:data:start" and
  "cv:data:end", so it reads without JavaScript and crawlers get all of it. tools/prerender_pro.py writes
  that copy by running this same script outside the browser.

  In the browser the script builds the CV again from ../data/*.json and swaps it in ONLY when it differs
  from the copy in the page. So a data edit shows at once, even before the tool is run again, and when
  nothing changed the page is left alone (no flicker).

  Content: data/pro.json (text), data/life.json (jobs, study, highlighted videos), data/config.json (email,
  booking link), data/links.json (icon links), data/about.json (photo). Every text field can have a _zh twin.
  Each page is one language: <html lang> says which. The language link goes to the other page and saves
  the choice in localStorage "sufalos.lang", the same key Sufal OS uses. See docs/FORMAL.md.
*/
(function () {
  'use strict';
  var ICON = {
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    youtube: '<path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/>',
    instagram: '<rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>',
    tiktok: '<circle cx="8" cy="18" r="4"/><path d="M12 18V2l7 4"/>',
    linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    out: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>'
  };

  var root = document.getElementById('cv');
  if (!root) return;
  var lang = /^zh/i.test(document.documentElement.lang || '') ? 'zh' : 'en';
  var PRO = root.getAttribute('data-pro') || '';   // path from this page to /pro/: "" on /pro/, "../" on /pro/zh/
  var SITE = PRO + '../';                          // path from this page to the site root
  var canon = document.querySelector('link[rel="canonical"]');
  var PAGE = canon ? String(canon.getAttribute('href') || '') : '';   // this page's own address, https://…/pro/ or https://…/pro/zh/
  var SELF = PAGE.replace(/zh\/$/, '');                               // the CV's main address, https://…/pro/
  var HOME = SELF.replace(/pro\/$/, '');                              // the site's home page, https://…/

  function T(en, zh) { return lang === 'zh' && zh ? zh : en; }
  function ph(v) { return v == null || (typeof v === 'string' && (!v.trim() || /^placeholder/i.test(v.trim()))); }
  function P(o, k) { var z = o && o[k + '_zh']; return (lang === 'zh' && !ph(z)) ? z : (o ? o[k] : ''); }

  // Text into a node. On the English page a run of Chinese gets lang="zh-Hant", so screen readers and
  // search engines read it as Chinese.
  var CJK = /[⺀-鿿豈-﫿＀-￯]+/g;
  function say(n, s) {
    s = s == null ? '' : String(s);
    var last = 0;
    if (lang !== 'zh') s.replace(CJK, function (m, i) {
      if (i > last) n.appendChild(document.createTextNode(s.slice(last, i)));
      var sp = document.createElement('span'); sp.setAttribute('lang', 'zh-Hant'); sp.appendChild(document.createTextNode(m));
      n.appendChild(sp); last = i + m.length; return m;
    });
    if (last < s.length) n.appendChild(document.createTextNode(s.slice(last)));
    return n;
  }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    for (k in (attrs || {})) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === 'text') say(n, attrs[k]); else if (k === 'class') n.className = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k]);
    }
    [].concat(kids || []).forEach(function (c) { if (c != null && c !== false) { if (typeof c === 'string') say(n, c); else n.appendChild(c); } });
    return n;
  }
  function icon(name) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICON[name] || ICON.link; return s;
  }
  function safeUrl(u) { return !ph(u) && /^(https?:\/\/|mailto:|\.\.?\/)/i.test(u) ? u : null; }
  function here(u) { return u && /^\.\.?\//.test(u) ? PRO + u : u; }   // a "../x" address in a data file is written as seen from /pro/
  function ext(u) { return /^https?:/i.test(u) ? { target: '_blank', rel: 'noopener noreferrer' } : {}; }
  function a(u, attrs, kids) { var o = ext(u), k; attrs = attrs || {}; attrs.href = u; for (k in o) if (!attrs[k]) attrs[k] = o[k]; return el('a', attrs, kids); }
  function get(name) { return fetch(SITE + 'data/' + name + '.json').then(function (r) { if (!r.ok) throw new Error(name); return r.json(); }).catch(function () { return null; }); }
  function year(d) { return (d || '').slice(0, 4); }
  function range(e) {
    var s = year(e.date), en = e.end === 'present' ? T('Present', '至今') : year(e.end);
    if (!s) return ''; return en && en !== s ? s + ' - ' + en : s;
  }
  // id: so a section can be linked directly, e.g. /pro/#contact
  function section(id, title, kids) { return el('section', { id: id }, [el('h2', { text: title })].concat(kids)); }
  // A linked title: the words sit in one span so they stay one flex item beside the arrow.
  function titled(text, u) { return u ? a(u, null, [el('span', { text: text }), icon('out')]) : text; }

  function item(o) {
    return el('div', { class: 'item' + (o.todo ? ' todo' : '') }, [
      el('div', { class: 'item-top' }, [el('h3', null, titled(o.title, o.url)), o.dates ? el('span', { class: 'dates', text: o.dates }) : null]),
      o.role ? el('p', { class: 'role', text: o.role }) : null,
      o.text ? el('p', { class: 'desc', text: o.text }) : null,
      o.tags && o.tags.length ? el('p', { class: 'tags', text: o.tags.join(' · ') }) : null
    ]);
  }

  // Builds the CV from the data files. Returns the nodes that go between the two markers, in order.
  function build(d) {
    var pro = d.pro || {}, cfg = d.config || {}, about = d.about || {}, links = Array.isArray(d.links) ? d.links : [];
    var life = d.life || { entries: [], tracks: [] }, entries = life.entries || [];
    var out = [];
    var showTodo = pro.showTodo !== false;
    function ok(e) { return showTodo || e.status !== 'todo'; }

    /* header */
    var mail = ph(cfg.email) ? null : cfg.email;
    var icons = el('div', { class: 'icons' });
    icons.appendChild(a(SITE, { class: 'icon-btn', title: T('The fun version of this site', '這個網站的好玩版'), 'aria-label': T('The fun version of this site', '這個網站的好玩版') }, icon('globe')));
    if (mail) icons.appendChild(a('mailto:' + mail, { class: 'icon-btn', title: mail, 'aria-label': 'Email' }, icon('mail')));
    var seen = {}; seen[SELF] = seen[HOME] = 1;   // no icon for this page itself, for the home page (the globe already goes there) or for a repeated address
    links.forEach(function (l) {
      var u = safeUrl(l.url); if (!u || /^\.\.?\//.test(u) || seen[u]) return; seen[u] = 1;
      var key = /youtube/i.test(l.name) ? 'youtube' : /instagram/i.test(l.name) ? 'instagram' : /tiktok/i.test(l.name) ? 'tiktok' : /linkedin/i.test(l.name) ? 'linkedin' : 'link';
      // rel="me": this profile is the same person as this page
      icons.appendChild(a(u, { class: 'icon-btn', title: l.name, 'aria-label': l.name, rel: l.group === 'social' ? 'me noopener noreferrer' : null }, icon(key)));
    });
    // language: a plain link to the other page (works without JavaScript; the click handler below saves the choice)
    var other = el('a', { class: 'lang', href: lang === 'zh' ? PRO : 'zh/', hreflang: lang === 'zh' ? 'en' : 'zh-Hant', lang: lang === 'zh' ? 'en' : 'zh-Hant', 'aria-label': T('切換成中文', 'Switch to English') });
    other.appendChild(document.createTextNode(lang === 'zh' ? 'EN' : '中文'));
    icons.appendChild(other);
    icons.appendChild(el('button', { class: 'lang js-print', type: 'button', text: T('Save as PDF', '存成 PDF') }));
    var ph0 = !ph(about.photoFace) ? about.photoFace : about.photo; // photoFace: square close-up for this small box
    var photoUrl = !ph(ph0) ? (/^https?:/i.test(ph0) ? ph0 : SITE + ph0) : null;
    var name = P(pro, 'name') || 'Sufal';
    out.push(el('header', { class: 'head' }, [
      el('div', { class: 'head-main' }, [
        el('h1', { text: name }),
        el('p', { class: 'tagline', text: P(pro, 'tagline') }),
        el('p', { class: 'loc' }, [icon('pin'), el('span', { text: P(pro, 'location') })]),
        // paper only: the icon row is hidden in print, so the email and this page's address are spelled out
        mail ? el('p', { class: 'loc print-only' }, [icon('mail'), el('span', { text: mail + (PAGE ? ' · ' + PAGE.replace(/^https?:\/\//, '') : '') })]) : null,
        icons
      ]),
      el('div', { class: 'photo' }, photoUrl ? el('img', { src: photoUrl, alt: T('Portrait of ' + name, name + ' 的照片'), width: '400', height: '400', decoding: 'async' }) : name.charAt(0))
    ]));

    /* about */
    out.push(section('about', T('about', '關於'), el('p', { class: 'about', text: P(pro, 'about') })));

    /* available for */
    if ((pro.availableFor || []).length) {
      out.push(section('available-for', T('available for', '可以找我做'), el('div', { class: 'grid' }, pro.availableFor.map(function (s) {
        return el('div', { class: 'card' }, [el('h3', { text: P(s, 'title') }), el('p', { class: 'desc', text: P(s, 'text') })]);
      }))));
    }

    /* experience: jobs from the life log, newest first, undated last */
    var jobs = entries.filter(function (e) { return e.type === 'job' && ok(e); }).sort(function (x, y) { return (y.date || '') < (x.date || '') ? -1 : 1; });
    if (jobs.length) {
      out.push(section('experience', T('work experience', '工作經歷'), el('div', { class: 'items' }, jobs.map(function (e) {
        return item({ title: P(e, 'title'), dates: range(e), role: ph(e.place) ? '' : P(e, 'place'), text: P(e, 'text'), url: here(safeUrl(e.url)), todo: e.status === 'todo' });
      }))));
    }

    /* education: the masters track */
    var edu = entries.filter(function (e) { return e.track === 'masters' && e.type !== 'job' && e.status !== 'planned' && ok(e); });
    if (edu.length) {
      out.push(section('education', T('education', '學歷'), el('div', { class: 'items' }, edu.map(function (e) {
        return item({ title: P(e, 'place') || P(e, 'title'), dates: range(e), role: P(e, 'title'), text: P(e, 'text') });
      }))));
    }

    /* languages */
    if ((pro.languages || []).length) {
      out.push(section('languages', T('languages', '語言'), el('div', { class: 'rows' }, pro.languages.map(function (l) {
        return el('div', { class: 'row' }, [el('span', { text: P(l, 'name') }), el('span', { text: P(l, 'level') })]);
      }))));
    }

    /* projects */
    if ((pro.projects || []).length) {
      out.push(section('projects', T('projects', '作品'), el('div', { class: 'grid' }, pro.projects.map(function (p) {
        return el('div', { class: 'card' }, [
          el('h3', null, titled(P(p, 'title'), here(safeUrl(p.url)))),
          el('p', { class: 'desc', text: P(p, 'text') }),
          (p.tags || []).length ? el('p', { class: 'tags', text: p.tags.join(' · ') }) : null
        ]);
      }))));
    }

    /* selected videos: highlighted entries in the life log */
    var vids = entries.filter(function (e) { return e.highlight && e.type === 'youtube' && safeUrl(e.url); }).slice(0, 4);
    if (vids.length) {
      out.push(section('videos', T('selected videos', '精選影片'), el('div', { class: 'items' }, vids.map(function (e) {
        return item({ title: P(e, 'title'), dates: (e.date || '').slice(0, 7), text: P(e, 'text'), url: here(safeUrl(e.url)) });
      }))));
    }

    /* contact */
    var booking = safeUrl(cfg.bookingUrl);
    out.push(section('contact', T('contact', '聯絡'), [
      el('p', { class: 'contact' }, mail
        ? [T('For business queries, write to ', '商務合作請來信：'), el('span', { class: 'mail', text: mail }), T('. Please include your organisation and a rough date.', '。請附上單位名稱和大概的日期。')]
        : T('Contact details are being added.', '聯絡方式準備中。')),
      booking ? el('div', null, a(booking, { class: 'btn' }, [T('Book a 30-minute call', '預約 30 分鐘通話'), icon('out')])) : null
    ]));
    return out;
  }

  /* --- the copy already in the page, and when to replace it --- */
  function markers() {
    var s = null, e = null, n;
    for (n = root.firstChild; n; n = n.nextSibling) {
      if (n.nodeType !== 8) continue;
      if (/cv:data:start/.test(n.data)) s = n; else if (/cv:data:end/.test(n.data)) e = n;
    }
    return s && e ? { start: s, end: e } : null;
  }
  // One string per node: tags, attributes and text. Blank text between tags and comments do not count.
  function sig(n) {
    if (n.nodeType === 3) return /\S/.test(n.data) ? n.data : '';
    if (n.nodeType !== 1) return '';
    var at = [], i, c, s;
    for (i = 0; i < n.attributes.length; i++) at.push(n.attributes[i].name + '=' + n.attributes[i].value);
    s = '<' + n.nodeName.toLowerCase() + ' ' + at.sort().join(' ') + '>';
    for (c = n.firstChild; c; c = c.nextSibling) s += sig(c);
    return s + '</>';
  }
  function swap(nodes) {
    var m = markers(), was = '', now = '', n, next;
    if (!m) return;   // markers gone: leave the page as it is
    for (n = m.start.nextSibling; n && n !== m.end; n = n.nextSibling) was += sig(n);
    nodes.forEach(function (x) { now += sig(x); });
    if (was === now) return;
    for (n = m.start.nextSibling; n && n !== m.end; n = next) { next = n.nextSibling; root.removeChild(n); }
    nodes.forEach(function (x) { root.insertBefore(x, m.end); });
  }

  // One listener on the container, so the buttons work on the copy in the page and on a rebuilt one alike.
  root.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    if (t.closest('.js-print')) { window.print(); return; }
    if (t.closest('a.lang')) { try { localStorage.setItem('sufalos.lang', lang === 'zh' ? 'en' : 'zh'); } catch (e) {} }
  });

  if (typeof fetch !== 'function' || typeof Promise !== 'function') return;
  Promise.all(['pro', 'config', 'about', 'links', 'life'].map(get)).then(function (r) {
    if (r.some(function (x) { return x == null; })) return;   // a file did not load: keep the copy in the page
    swap(build({ pro: r[0], config: r[1], about: r[2], links: r[3], life: r[4] }));
  });
})();
