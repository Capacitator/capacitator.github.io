/* Sasta saman page logic. Copyright (c) 2026 Sufal Chhabra. All rights reserved.
   The maths, the price log and the link format live in ../saman/track.js (SastaTrack) so they can be tested
   without a browser: see ../saman/saman.test.js. Nothing here talks to a server. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var Shop = window.SastaShop, T = window.SastaTrack;
  if (!Shop || !T) { if ($('got')) $('got').textContent = 'Part of this page did not load. Reload it when you are online.'; return; }

  var links = [], seen = {}, lastQuery = '', lastNamed = '';
  var cur = null;          // the search on screen: { text, item, title, unit }
  var res = null;          // its ranking, from T.rank
  var forced = [];         // stores that came with prices in the link
  var allStores = false;   // "show all stores" after a line that named some
  var open = {};           // which meri list histories are unfolded
  var saveTimer, runTimer;
  var LOCAL = 'local';     // the row for a kirana or any shop that is not listed
  var GROUPS = [['compare', 'compare'], ['quick', 'delivered in minutes'], ['shop', 'delivered in days'], ['food', 'food delivery'], ['own', 'your own shop']];
  var UNITS = ['kg', 'g', 'l', 'ml', 'pc'];
  var IDS = Shop.STORES.map(function (s) { return s.id; }).concat([LOCAL]);
  var HERE = location.href.split(/[?#]/)[0];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function say(id, text) { var n = $(id); if (n) n.textContent = text || ''; }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /* ---------- saved on this phone ---------- */

  var store;
  try { store = window.localStorage; store.getItem(T.KEY); }
  catch (e) { store = (function () { var m = {}; return { getItem: function (k) { return m.hasOwnProperty(k) ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, temp: true }; })(); }
  var data = T.read(store);
  function persist() {
    var ok = T.write(store, data) && !store.temp;
    if (!ok) say('listmsg', 'This browser is not letting the page save (private mode, or storage is full). The list will be gone when you close the tab, so export it.');
    return ok;
  }
  function shopName() { return data.shop || 'Kirana / local shop'; }
  function nameOf(key) {
    if (key === LOCAL) return shopName();
    for (var i = 0; i < Shop.STORES.length; i++) if (Shop.STORES[i].id === key) return Shop.STORES[i].name;
    return key;
  }
  function touch() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 700); }
  // Write every price typed since the last save. One price per item + store + day: typing again today replaces it.
  function flush() {
    clearTimeout(saveTimer);
    if (!cur) return;
    var day = T.today(), now = Date.now(), changed = false;
    Object.keys(seen).forEach(function (key) {
      var s = seen[key];
      if (!s || s.src !== 'typed') return;
      if (s.price > 0) T.put(data, { item: cur.item, q: cur.text, store: key, name: nameOf(key), price: s.price, fee: s.fee, size: s.size, unit: s.size ? s.unit : '', date: day, t: now });
      else T.drop(data, cur.item, key, day);
      s.src = 'log'; changed = true;
    });
    if (!changed) return;
    persist(); track(); list(); linkNote();
  }

  /* ---------- search ---------- */

  // Stores for this search. A line that names stores ("atta blinkit vs zepto") gets only those.
  function build(p, ids) {
    var all = Shop.build(p), want = ids.length ? ids : [], out = ids.length ? [] : all.slice();
    function one(id) {
      var hit = all.filter(function (l) { return l.key === id; })[0];
      if (hit) return hit;
      var s = Shop.STORES.filter(function (x) { return x.id === id; })[0];
      return s ? Shop.build({ query: p.query, budget: p.budget, category: s.cats === '*' ? 'general' : s.cats.split(' ')[0] }).filter(function (l) { return l.key === id; })[0] : null;
    }
    want.concat(forced).forEach(function (id) { var l = one(id); if (l && !out.some(function (x) { return x.key === l.key; })) out.push(l); });
    return out.length ? out : all;
  }
  function lastUnit(item) { var h = T.history(data, item).filter(function (e) { return e.unit; })[0]; return h ? h.unit : ''; }

  function run(start) {
    var raw = $('q').value, pick = T.pickStores(raw), p = Shop.parse(pick.text), named = pick.ids.join(' ');
    if (named !== lastNamed) { allStores = false; lastNamed = named; }
    if (!p.query) {
      flush();
      cur = null; res = null; links = []; lastQuery = '';
      $('results').hidden = true; $('rank').hidden = true; $('track').hidden = true; $('only').hidden = true; $('linknote').hidden = true;
      say('got', pick.ids.length ? 'Now add what to compare, like "atta 5 kg blinkit vs zepto".' : '');
      return;
    }
    say('got', 'Searching for "' + p.query + '"' + (p.category !== 'general' ? ' in ' + p.category : '') +
      (p.budget ? ', up to ₹' + p.budget.toLocaleString('en-IN') + ' where the store lets a link set that' : '') + '.');
    var fresh = p.query !== lastQuery, def = p.qty ? T.parseSize(p.qty) : null, item = T.itemOf(p), day = T.today();
    if (fresh) flush();   // prices typed for the previous item are saved under that item first
    lastQuery = p.query;
    cur = { text: raw.replace(/\s+/g, ' ').trim(), item: item, title: p.query, unit: (def && def.unit) || lastUnit(item) || (p.category === 'grocery' ? 'kg' : 'pc') };
    if (fresh) {
      seen = {}; forced = [];
      // what you already typed today comes back, so leaving for a store app and returning loses nothing
      T.history(data, item).forEach(function (e) { if (e.date === day && !seen[e.store]) seen[e.store] = { price: e.price, size: e.size, unit: e.unit, fee: e.fee, src: 'log' }; });
      if (start) Object.keys(start).forEach(function (k) {
        seen[k] = { price: start[k].price, size: start[k].size, unit: start[k].unit, fee: start[k].fee, src: 'link' };
        if (k !== LOCAL) forced.push(k);
      });
    }
    links = build(p, allStores ? [] : pick.ids);
    links.concat([{ key: LOCAL }]).forEach(function (l) {
      var s = seen[l.key] || (seen[l.key] = {});
      if (def && !s.size && (!s.price || s.src === 'link')) { s.size = def.size; s.unit = def.unit; }
    });
    $('only').hidden = !pick.ids.length;
    say('onlytext', allStores ? 'Showing every store, not only the ones you named.' : 'Only the stores you named.');
    say('allstores', allStores ? 'back to the ones I named' : 'show all stores');
    draw();
    $('results').hidden = false;
    rank(); track(); linkNote();
  }

  function draw() {
    var box = $('sites'), day = T.today(), past = cur ? T.history(data, cur.item) : [];
    var isAndroid = /Android/i.test(navigator.userAgent);
    box.textContent = '';
    $('line').textContent = links.length + ' stores';
    GROUPS.forEach(function (g) {
      var rows = g[0] === 'own' ? [{ key: LOCAL, own: true }] : links.filter(function (l) { return l.kind === g[0]; });
      if (!rows.length) return;
      box.appendChild(el('div', 'group', g[1]));
      rows.forEach(function (l) { box.appendChild(row(l, isAndroid, past, day)); });
    });
  }

  function row(l, isAndroid, past, day) {
    var s = seen[l.key] || (seen[l.key] = {});
    var r = el('div', 'site shop' + (l.own ? ' own' : '')), nm = el('div', 'nm');
    function label() { return l.own ? shopName() : l.name; }
    function typed() { s.src = 'typed'; rank(); touch(); }
    if (l.own) {
      var who = el('input');
      who.type = 'text'; who.maxLength = 40; who.value = data.shop; who.placeholder = 'kirana / local shop'; who.autocomplete = 'off'; who.spellcheck = false;
      who.setAttribute('aria-label', 'Name of your own shop'); who.setAttribute('enterkeyhint', 'done');
      who.addEventListener('input', function () { data.shop = who.value.replace(/\s+/g, ' ').trim().slice(0, 40); if (s.price) typed(); });
      who.addEventListener('change', function () { persist(); flush(); });
      nm.appendChild(who);
    } else {
      var a = el('a', null, l.name);
      a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
      a.addEventListener('click', function () { r.classList.add('seen'); setUrl(); });
      nm.appendChild(a);
      if (l.manual) nm.appendChild(el('small', null, 'no search link, look it up inside'));
    }
    var was = past.filter(function (e) { return e.store === l.key && e.date !== day; })[0];
    if (was) nm.appendChild(el('small', null, 'last ' + T.packText(was) + ', ' + T.dayText(was.date, day)));
    r.appendChild(nm);
    if (l.app && isAndroid) { var ap = el('a', 'app', 'app'); ap.href = l.app; ap.addEventListener('click', setUrl); r.appendChild(ap); } else r.appendChild(el('span'));
    var pr = el('div', 'price');
    function box(f, hint) {
      var i = el('input');
      i.type = 'number'; i.min = '0'; i.step = 'any'; i.inputMode = 'decimal'; i.setAttribute('inputmode', 'decimal'); i.placeholder = hint;
      i.setAttribute('aria-label', label() + ' ' + hint);
      if (s[f]) i.value = s[f];
      i.addEventListener('input', function () { s[f] = +i.value || 0; typed(); });
      i.addEventListener('change', flush);
      pr.appendChild(i);
    }
    box('price', '₹ price');
    box('size', 'size');
    var unit = el('select');
    UNITS.forEach(function (u) { var o = el('option', null, u); o.value = u; unit.appendChild(o); });
    unit.value = s.unit || cur.unit; s.unit = unit.value;
    unit.setAttribute('aria-label', label() + ' size is in');
    unit.addEventListener('change', function () { s.unit = unit.value; if (s.price) { typed(); flush(); } });
    pr.appendChild(unit);
    box('fee', '+ fees');
    r.appendChild(pr);
    return r;
  }

  function rows() {
    var out = [];
    links.map(function (l) { return [l.key, l.name]; }).concat([[LOCAL, shopName()]]).forEach(function (x) {
      var s = seen[x[0]];
      if (s && s.price) out.push({ key: x[0], name: x[1], price: s.price, fee: s.fee || 0, size: s.size || 0, unit: s.size ? s.unit : '' });
    });
    return out;
  }
  function prices() {
    var out = {};
    rows().forEach(function (r) { out[r.key] = r; });
    return out;
  }

  function rank() {
    res = T.rank(rows());
    var box = $('ranking');
    box.textContent = '';
    $('rank').hidden = res.rows.length === 0;
    res.rows.forEach(function (r, i) {
      var d = el('div', 'r' + (i === 0 && res.rows.length > 1 ? ' best' : ''));
      d.appendChild(el('div', 'n', (i + 1) + '.'));
      var w = el('div', 'w'), bits = T.bits(res, i);
      w.appendChild(el('b', null, r.name));
      if (bits.length) w.appendChild(el('small', null, bits.join(' ')));
      d.appendChild(w);
      var p = el('div', 'p', T.inr(r.score));
      if (res.perUnit) p.appendChild(el('small', null, T.perLabel(res)));
      d.appendChild(p);
      box.appendChild(d);
    });
    if (res.note === 'size') box.appendChild(el('p', 'hint', 'Fill in the size for every store you priced to rank per unit.'));
    if (res.note === 'mixed') box.appendChild(el('p', 'hint', 'These sizes mix weight, volume and pieces, so this ranks by the total you pay.'));
    if (res.rows.length) $('wa').href = 'https://wa.me/?text=' + encodeURIComponent(resultText());
    say('sharemsg', '');
  }
  function resultLink() { return T.link(HERE, cur.text, prices(), res.rows.map(function (r) { return r.key; })); }
  function resultText() { return T.resultText({ title: cur.title, res: res, url: resultLink(), date: T.today() }); }

  /* ---------- price history for the item on screen ---------- */

  function histRow(e, st, day) {
    var d = el('div', 'offer' + (st.lowest === e ? ' mine' : ''));
    d.appendChild(el('b', null, T.dayText(e.date, day)));
    d.appendChild(document.createTextNode(' · ' + e.name + ' · ' + T.packText(e) + (e.per !== null ? ' · ' + T.perText(e.per, e.base) : '') + (st.lowest === e && st.count > 1 ? ' · lowest' : '') + ' '));
    var x = el('button', 'lk', 'remove');
    x.type = 'button';
    x.setAttribute('aria-label', 'Remove the ' + e.name + ' price of ' + T.dayText(e.date, day));
    x.addEventListener('click', function () {
      flush();
      T.drop(data, e.item, e.store, e.date);
      persist();
      if (cur && cur.item === e.item && e.date === T.today() && seen[e.store]) { seen[e.store].price = 0; seen[e.store].fee = 0; draw(); rank(); }
      track(); list();
    });
    d.appendChild(x);
    return d;
  }
  function track() {
    var box = $('history'), all = cur ? T.history(data, cur.item) : [], day = T.today();
    box.textContent = '';
    $('track').hidden = !all.length;
    if (!all.length) return;
    var st = T.stats(all);
    say('trackitem', cur.item);
    say('tracksum', 'Last: ' + T.lastLine(st, day) + '. Lowest seen: ' + T.lowLine(st, day) + '. ' + plural(all.length, 'price') + ' saved on this phone.');
    all.slice(0, 8).forEach(function (e) { box.appendChild(histRow(e, st, day)); });
    if (all.length > 8) box.appendChild(el('p', 'hint', 'Newest 8 of ' + all.length + '. The rest are under this item in meri list.'));
  }

  /* ---------- meri list ---------- */

  function check(q) {
    $('q').value = q;
    run(); setUrl();
    $('f').scrollIntoView();
  }
  function list() {
    var box = $('items'), all = T.items(data), day = T.today();
    box.textContent = '';
    $('listempty').hidden = all.length > 0;
    $('listbar').hidden = false;
    $('walist').hidden = $('export').hidden = $('clear').hidden = all.length === 0;
    if (!all.length) $('clearask').hidden = true;
    all.forEach(function (it) {
      var wrap = el('div', 'it'), r = el('div', 'site'), nm = el('div', 'nm'), a = el('a', null, it.item);
      a.href = T.link(location.pathname, it.q, null);
      a.addEventListener('click', function (ev) { if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return; ev.preventDefault(); check(it.q); });
      nm.appendChild(a);
      if (it.stats) {
        nm.appendChild(el('small', null, 'last ' + T.lastLine(it.stats, day)));
        if (it.stats.count > 1) nm.appendChild(el('small', null, 'lowest ' + T.lowLine(it.stats, day)));
      } else nm.appendChild(el('small', null, 'no price yet'));
      r.appendChild(nm);
      var again = el('button', 'btn', 'check again');
      again.type = 'button';
      again.setAttribute('aria-label', 'Check ' + it.item + ' again');
      again.addEventListener('click', function () { check(it.q); });
      r.appendChild(again);
      wrap.appendChild(r);
      var det = el('details'), sum = el('summary', null, it.rows.length ? 'history, ' + plural(it.rows.length, 'price') : 'options');
      det.open = !!open[it.item];
      det.addEventListener('toggle', function () { open[it.item] = det.open; });
      det.appendChild(sum);
      it.rows.forEach(function (e) { det.appendChild(histRow(e, it.stats, day)); });
      var bar = el('div', 'bar'), gone = el('button', 'btn', it.rows.length ? 'remove ' + it.item + ' and its ' + plural(it.rows.length, 'price') : 'remove ' + it.item);
      gone.type = 'button';
      gone.addEventListener('click', function () {
        var onScreen = cur && cur.item === it.item;
        if (onScreen) { clearTimeout(saveTimer); Object.keys(seen).forEach(function (k) { seen[k].price = 0; seen[k].fee = 0; seen[k].src = ''; }); }
        else flush();
        T.forget(data, it.item);
        delete open[it.item];
        persist();
        if (onScreen) { draw(); rank(); }
        track(); list();
        say('listmsg', 'Removed ' + it.item + '.');
      });
      bar.appendChild(gone);
      det.appendChild(bar);
      wrap.appendChild(det);
      box.appendChild(wrap);
    });
    $('walist').href = 'https://wa.me/?text=' + encodeURIComponent(T.listText({ data: data, url: HERE, date: day }));
  }

  /* ---------- small helpers: address bar, clipboard, files ---------- */

  // Only the words you searched go in the address bar. Prices go into a link only when you copy or share one.
  function setUrl() {
    var t = $('q').value.trim(), want = t ? T.link(location.pathname, t, null) : location.pathname;
    try { if (location.pathname + location.search !== want) history.replaceState(null, '', want); } catch (e) {}
  }
  function copy(text, id, done) {
    function ok() { say(id, done); }
    function old() {
      var ta = el('textarea'), good = false;
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { good = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      say(id, good ? done : 'Could not copy here. Select it yourself: ' + text);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, old); else old();
  }
  function download(name, text) {
    var a = el('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
  function linkNote() {
    $('linknote').hidden = !Object.keys(seen).some(function (k) { return seen[k].src === 'link' && seen[k].price; });
  }

  /* ---------- wiring ---------- */

  // Example chips and "try these" links are real ?q= links. With JavaScript they run in place instead of reloading.
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[data-q]') : null;
    if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
    ev.preventDefault();
    check(a.getAttribute('data-q'));
  });
  $('q').addEventListener('input', function () { clearTimeout(runTimer); runTimer = setTimeout(run, 200); });
  $('f').addEventListener('submit', function (e) { e.preventDefault(); clearTimeout(runTimer); run(); setUrl(); });
  $('openall').addEventListener('click', function () {
    setUrl();
    links.forEach(function (l) { if (!l.manual) window.open(l.url, '_blank', 'noopener'); });
    $('barmsg').textContent = 'If only one tab opened, your browser blocked the rest. Allow pop-ups for this page, or tap the links one by one.';
  });
  $('allstores').addEventListener('click', function () { allStores = !allStores; run(); });
  $('keep').addEventListener('click', function () {
    if (!cur) return;
    var had = data.list.some(function (l) { return l.item === cur.item; });
    flush();
    T.note(data, cur.item, cur.text, Date.now());
    persist(); list();
    say('barmsg', had ? '"' + cur.item + '" is already on meri list.' : '"' + cur.item + '" is on meri list, further down this page.');
  });
  $('copyq').addEventListener('click', function () { if (cur) { setUrl(); copy(T.link(HERE, cur.text, null), 'barmsg', 'Link to this search copied.'); } });
  $('copylink').addEventListener('click', function () { if (cur && res) copy(resultLink(), 'sharemsg', 'Link copied. It opens this page with these prices filled in.'); });
  $('copytext').addEventListener('click', function () { if (cur && res) copy(resultText(), 'sharemsg', 'Copied as text. Paste it anywhere.'); });
  $('savelink').addEventListener('click', function () {
    Object.keys(seen).forEach(function (k) { if (seen[k].src === 'link') seen[k].src = 'typed'; });
    flush();
  });

  $('export').addEventListener('click', function () {
    flush();
    download('sasta-saman-' + T.today() + '.json', JSON.stringify({ app: 'sasta-saman', v: 1, exported: new Date().toISOString(),
      about: 'Prices typed into https://capacitator.github.io/sasta/saman/ on one phone. Import the file on the same page to get them back.',
      shop: data.shop, list: data.list, log: data.log }, null, 1));
    say('listmsg', 'Saved ' + plural(data.log.length, 'price') + ' and ' + plural(data.list.length, 'item') + ' to a file. Look in Downloads.');
  });
  $('import').addEventListener('click', function () { $('importfile').click(); });
  $('importfile').addEventListener('change', function () {
    var file = this.files && this.files[0], rd = new FileReader();
    this.value = '';
    if (!file) return;
    if (file.size > 5e6) { say('listmsg', 'That file is too big to be a Sasta saman list.'); return; }
    rd.onload = function () {
      var got = null;
      flush();
      try { got = T.merge(data, JSON.parse(String(rd.result))); } catch (e) {}
      if (!got) { say('listmsg', 'That file is not a Sasta saman list.'); return; }
      persist(); track(); list();
      if (cur) { lastQuery = ''; run(); }
      say('listmsg', 'Imported: ' + plural(got.added, 'new price') + ', ' + got.updated + ' updated, ' + got.same + ' already here' + (got.skipped ? ', ' + got.skipped + ' skipped as not valid' : '') + '.');
    };
    rd.onerror = function () { say('listmsg', 'Could not read that file.'); };
    rd.readAsText(file);
  });
  $('clear').addEventListener('click', function () {
    flush();
    say('clearwhat', 'Delete ' + plural(data.log.length, 'price') + ' and ' + plural(data.list.length, 'item') + ' from this phone? This cannot be undone. Export first if you want a copy.');
    $('clearask').hidden = false;
    $('clearno').focus();
  });
  $('clearno').addEventListener('click', function () { $('clearask').hidden = true; $('clear').focus(); });
  $('clearyes').addEventListener('click', function () {
    clearTimeout(saveTimer);
    data = T.blank(); open = {};
    try { store.removeItem(T.KEY); store.removeItem('sasta.saman.mic'); } catch (e) {}
    Object.keys(seen).forEach(function (k) { seen[k].price = 0; seen[k].fee = 0; seen[k].src = ''; });
    $('clearask').hidden = true;
    if (cur) { draw(); rank(); }
    track(); list();
    say('listmsg', 'Deleted. Nothing is saved on this phone now.');
  });

  // Leaving for a store app can unload this page: save first.
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  // Another tab of this page changed the list.
  window.addEventListener('storage', function (e) { if (e.key === T.KEY || e.key === null) { data = T.read(store); track(); list(); } });

  /* ---------- mic: the browser's own speech recognition, where it has one ---------- */

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, heard = false, failed = false;
  var micLang = 'en-IN';
  try { micLang = store.getItem('sasta.saman.mic') || (/^hi/i.test(navigator.language || '') ? 'hi-IN' : 'en-IN'); } catch (e) {}
  function micNote(text, offer) {
    $('micmsg').hidden = !text;
    say('mictext', text);
    $('miclang').hidden = !offer;
    say('miclang', micLang === 'hi-IN' ? 'try it in English' : 'Hindi mein bolo');
  }
  function listen() {
    if (rec) { rec.stop(); return; }
    heard = failed = false;
    try { rec = new SR(); } catch (e) { rec = null; micNote('The mic did not start in this browser. Type instead.', false); return; }
    rec.lang = micLang; rec.interimResults = true; rec.maxAlternatives = 1;
    var mine = rec;
    rec.onstart = function () { $('mic').setAttribute('aria-pressed', 'true'); say('mic', 'stop'); micNote(micLang === 'hi-IN' ? 'Sun raha hoon. Bolo: "ek kilo atta".' : 'Listening. Say it like "one kilo atta".', false); };
    rec.onresult = function (ev) {
      var said = '', final = false;
      for (var i = 0; i < ev.results.length; i++) { said += ev.results[i][0].transcript; if (ev.results[i].isFinal) final = true; }
      heard = true;
      $('q').value = said.replace(/\s+/g, ' ').trim();
      clearTimeout(runTimer);
      if (final) { run(); setUrl(); } else runTimer = setTimeout(run, 200);
    };
    rec.onerror = function (ev) {
      failed = true;
      if (ev.error === 'aborted') { micNote('', false); return; }
      micNote(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'The mic is blocked for this page. Allow it in the browser settings, or type instead.'
        : ev.error === 'no-speech' ? 'Heard nothing. Tap mic and try again.'
        : ev.error === 'network' ? 'Speech needs the internet here. Type instead.'
        : 'The mic did not work this time. Type instead.', ev.error === 'no-speech');
    };
    rec.onend = function () {
      rec = null;
      $('mic').setAttribute('aria-pressed', 'false'); say('mic', 'mic');
      if (failed) return;
      micNote(!heard ? 'Heard nothing. Tap mic and try again.' : micLang === 'hi-IN' ? 'Heard in Hindi. Not right?' : 'Heard in English. Not right?', true);
    };
    function go() { if (rec !== mine) return; try { mine.start(); } catch (e) { rec = null; micNote('The mic did not start in this browser. Type instead.', false); } }
    // Where the browser can turn speech into text on the phone itself, ask for that, so the audio stays here.
    if (typeof SR.available === 'function') {
      var asked;
      try { asked = SR.available({ langs: [micLang], processLocally: true }); } catch (e) {}
      if (asked && asked.then) { asked.then(function (state) { if (state === 'available') mine.processLocally = true; go(); }, go); return; }
    }
    go();
  }
  if (SR && window.isSecureContext !== false) {
    $('mic').hidden = false;
    $('mic').addEventListener('click', listen);
    $('miclang').addEventListener('click', function () {
      micLang = micLang === 'hi-IN' ? 'en-IN' : 'hi-IN';
      try { store.setItem('sasta.saman.mic', micLang); } catch (e) {}
      if (!rec) listen();
    });
  }

  /* ---------- phone comforts: jump back to the search box, install, offline ---------- */

  document.addEventListener('keydown', function (e) {
    var t = document.activeElement;
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) { e.preventDefault(); $('q').focus(); $('q').select(); }
  });
  $('totop').addEventListener('click', function (e) { e.preventDefault(); $('f').scrollIntoView(); try { $('q').focus({ preventScroll: true }); } catch (x) { $('q').focus(); } });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { $('totop').hidden = es[es.length - 1].isIntersecting; }).observe($('f'));

  var installer = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installer = e; $('installbar').hidden = false; });
  window.addEventListener('appinstalled', function () { installer = null; $('installbar').hidden = true; });
  $('install').addEventListener('click', function () {
    if (!installer) return;
    installer.prompt();
    if (installer.userChoice) installer.userChoice.then(function () { installer = null; $('installbar').hidden = true; });
  });

  // Offline copy of this page. Only on https or localhost, where service workers are allowed.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {}); });
  }

  /* ---------- start ---------- */

  list();
  var first = T.readLink(location.search, IDS);
  if (first.q) { $('q').value = first.q; run(first.prices); }
})();
