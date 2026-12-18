/* Sasta saman: unit maths, the price log, meri list, share text and result links.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved.
   Pure functions only: no DOM, no network, no language model. The page logic is ../js/shopapp.js.
   Runs in a browser (window.SastaTrack) and in jsc for tests, see saman.test.js. */
(function (root) {
  var KEY = 'sasta.saman.log.v1';   // the one localStorage key. Nothing leaves the browser.
  var MAX = 3000;                   // newest prices kept
  var CAP = 1e9;                    // a price, fee or pack size above this is a typing slip, not a number to rank
  var DEV = '०१२३४५६७८९';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // unit -> [the unit it is compared in, how many of it make one of those]
  var UNITS = { kg: ['kg', 1], g: ['kg', 1000], l: ['l', 1], ml: ['l', 1000], pc: ['pc', 1] };
  var PER = { kg: 'kg', l: 'litre', pc: 'piece', '': 'unit' };
  var UNITWORD = { kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', 'किलो': 'kg', g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', 'ग्राम': 'g',
    l: 'l', lt: 'l', ltr: 'l', litre: 'l', liter: 'l', litres: 'l', liters: 'l', 'लीटर': 'l', ml: 'ml',
    pc: 'pc', pcs: 'pc', piece: 'pc', pieces: 'pc', nos: 'pc', pack: 'pc', packs: 'pc', packet: 'pc', packets: 'pc', 'पैकेट': 'pc', 'पीस': 'pc',
    dozen: 'dozen', darjan: 'dozen', 'दर्जन': 'dozen' };

  function set(s) { var o = Object.create(null); s.split(' ').forEach(function (w) { o[w] = 1; }); return o; }
  function unitOf(u) { return UNITS.hasOwnProperty(u) ? u : ''; }
  function digits(v) { return String(v == null ? '' : v).replace(/[०-९]/g, function (d) { return DEV.indexOf(d); }); }
  function num(v) {
    if (typeof v === 'number') return isFinite(v) && v > 0 ? v : 0;
    var n = parseFloat(digits(v).replace(/[₹,\s]/g, '').replace(/^rs\.?/i, ''));
    return isFinite(n) && n > 0 ? n : 0;
  }
  // num() for money and sizes: anything absurdly large counts as not typed, so no "Infinity" reaches the screen.
  function amt(v) { var n = num(v); return n <= CAP ? n : 0; }
  function round(n, places) { var f = Math.pow(10, places); return Math.round(n * f) / f; }
  function text(v, max) { return String(typeof v === 'string' || typeof v === 'number' ? v : '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }

  /* ---------- money and sizes ---------- */

  // Same look as the page always had: one decimal under ₹100, whole rupees with Indian commas above.
  function inr(n) {
    n = +n || 0;
    if (!isFinite(n) || n >= 1e15) return '₹' + String(n);
    if (n < 100 && n % 1) { var d = n.toFixed(1); return '₹' + (d.slice(-2) === '.0' ? d.slice(0, -2) : d); }
    var s = String(Math.round(n)), last = s.slice(-3), rest = s.slice(0, -3);
    return '₹' + (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last : last);
  }
  // "5 kg", "450g", "1.5 l", "6 pc", "1 dozen", "6x200ml", "५ किलो" -> { size, unit }. A bare number has unit ''.
  function parseSize(v) {
    var s = digits(v).toLowerCase().replace(/\s+/g, ' ').trim(), mult = 1, m;
    if (!s) return null;
    m = /^(\d+)\s*[x×*]\s*(.+)$/.exec(s);
    if (m) { mult = +m[1]; s = m[2]; }
    m = /^(\d+(?:\.\d+)?|\.\d+)\s*([^\d\s.]*)$/.exec(s);
    if (!m) return null;
    var n = parseFloat(m[1]) * mult, u = m[2];
    if (!(n > 0)) return null;
    if (!u) return { size: n, unit: '' };
    if (!UNITWORD.hasOwnProperty(u)) return null;
    u = UNITWORD[u];
    return u === 'dozen' ? { size: n * 12, unit: 'pc' } : { size: n, unit: u };
  }
  function sizeText(size, unit) { return num(size) ? String(round(num(size), 3)) + (unitOf(unit) ? ' ' + unit : '') : ''; }

  // (price + fees) divided by the pack size, in rupees per kg, litre or piece.
  // 99 for 450 g -> { per: 220, base: 'kg', qty: 0.45 }
  function perUnit(price, fee, size, unit) {
    var p = amt(price), s = amt(size);
    if (!p || !s) return null;
    var u = UNITS[unitOf(unit)], total = p + amt(fee);
    return u ? { per: total * u[1] / s, base: u[0], qty: s / u[1] } : { per: total / s, base: '', qty: s };
  }
  function perText(per, base) { return inr(per) + '/' + (PER[base] || 'unit'); }
  // "₹245 + ₹25 fees for 5 kg"
  function packText(r) {
    var s = inr(r.price) + (r.fee ? ' + ' + inr(r.fee) + ' fees' : '');
    return r.size ? s + ' for ' + sizeText(r.size, r.unit) : s;
  }

  /* ---------- ranking ---------- */

  // rows: [{ key, name, price, fee, size, unit }]. Ranks per kg / litre / piece when every priced row has a size
  // of the same kind, otherwise by total price. note: 'size' (some sizes missing) or 'mixed' (kg next to litres).
  function rank(list) {
    var rows = [];
    (list || []).forEach(function (x) {
      var price = amt(x.price);
      if (!price) return;
      var r = { key: x.key, name: x.name, price: price, fee: amt(x.fee), size: amt(x.size), unit: unitOf(x.unit) };
      var pu = perUnit(r.price, r.fee, r.size, r.unit);
      r.total = r.price + r.fee; r.per = pu ? pu.per : null; r.base = pu ? pu.base : null; r.qty = pu ? pu.qty : 0;
      rows.push(r);
    });
    var sized = rows.length > 0 && rows.every(function (r) { return r.per !== null; });
    var same = sized && rows.every(function (r) { return r.base === rows[0].base; });
    rows.forEach(function (r) { r.score = same ? r.per : r.total; });
    rows.sort(function (a, b) { return a.score - b.score || a.total - b.total; });
    rows.forEach(function (r, i) { r.more = i ? (r.score - rows[0].score) * (same ? r.qty : 1) : 0; });
    return { rows: rows, perUnit: same, base: same ? rows[0].base : null,
      note: same ? '' : sized ? 'mixed' : rows.some(function (r) { return r.size > 0; }) ? 'size' : '' };
  }
  // The small sentences under each ranked store.
  function bits(res, i) {
    var r = res.rows[i], out = [];
    if (r.fee) out.push(inr(r.price) + ' plus ' + inr(r.fee) + ' fees.');
    if (res.perUnit) out.push(inr(r.total) + ' for ' + sizeText(r.size, r.unit) + '.');
    if (i > 0) out.push(r.more < 0.05 ? 'Same as ' + res.rows[0].name + '.' : inr(r.more) + ' more than ' + res.rows[0].name + (res.perUnit ? ' for the same amount.' : '.'));
    return out;
  }
  function perLabel(res) { return res.perUnit ? 'per ' + PER[res.base] : ''; }

  /* ---------- dates ---------- */

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  // '2026-12-03' -> '3 Dec'. The year is added when it is not the year of ref ('2027-01-02').
  function dayText(date, ref) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date || '');
    if (!m || !MONTHS[+m[2] - 1]) return '';
    return +m[3] + ' ' + MONTHS[+m[2] - 1] + (ref && String(ref).slice(0, 4) === m[1] ? '' : ' ' + m[1]);
  }

  /* ---------- the log: { app, v, log: [price], list: [item], shop } ---------- */

  function blank() { return { app: 'sasta-saman', v: 1, log: [], list: [], shop: '' }; }
  // One saved price. Returns null when it is not usable.
  function entry(e) {
    if (!e || typeof e !== 'object') return null;
    var item = text(e.item, 80).toLowerCase(), store = text(e.store, 40).toLowerCase(), price = amt(e.price);
    if (!item || !store || !price || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(e.date)) return null;
    var out = { item: item, q: text(e.q, 160) || item, store: store, name: text(e.name, 40) || store, price: price, fee: amt(e.fee),
      size: amt(e.size), unit: unitOf(e.unit), per: null, base: '', date: e.date, t: num(e.t) };
    var pu = perUnit(out.price, out.fee, out.size, out.unit);
    if (pu) { out.per = round(pu.per, 2); out.base = pu.base; }
    return out;
  }
  function same(e, item, store, date) { return e.item === item && e.store === store && e.date === date; }
  function byNewest(a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.t - a.t; }
  function trim(data) { if (data.log.length > MAX) { data.log.sort(byNewest); data.log.length = MAX; } }
  // Keep an item on the list. q is the sentence to search again with.
  function note(data, item, q, t) {
    item = text(item, 80).toLowerCase(); q = text(q, 160);
    if (!item) return null;
    for (var i = 0; i < data.list.length; i++) if (data.list[i].item === item) { if (q) data.list[i].q = q; return data.list[i]; }
    var l = { item: item, q: q || item, t: num(t) };
    data.list.push(l);
    return l;
  }
  // Any JSON -> a well-formed log. Accepts the exported object or a bare array of prices. Bad rows are dropped.
  function clean(obj) {
    var out = blank(), at = Object.create(null);
    var log = Array.isArray(obj) ? obj : obj && Array.isArray(obj.log) ? obj.log : [];
    log.forEach(function (e) {
      var c = entry(e);
      if (!c) return;
      var k = c.item + '|' + c.store + '|' + c.date;
      if (k in at) { if (c.t > out.log[at[k]].t) out.log[at[k]] = c; return; }
      at[k] = out.log.length; out.log.push(c);
    });
    (obj && !Array.isArray(obj) && Array.isArray(obj.list) ? obj.list : []).forEach(function (l) { if (l && typeof l === 'object') note(out, l.item, l.q, l.t); });
    out.log.slice().sort(byNewest).forEach(function (e) { if (!out.list.some(function (l) { return l.item === e.item; })) note(out, e.item, e.q, e.t); });
    if (obj && typeof obj.shop === 'string') out.shop = text(obj.shop, 40);
    trim(out);
    return out;
  }
  function read(storage) { try { return clean(JSON.parse(storage.getItem(KEY) || 'null')); } catch (e) { return blank(); } }
  function write(storage, data) { try { storage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } }
  // Add a price, or replace the one already saved for this item + store + day.
  function put(data, e) {
    var c = entry(e);
    if (!c) return null;
    for (var i = 0; i < data.log.length; i++) if (same(data.log[i], c.item, c.store, c.date)) { data.log[i] = c; note(data, c.item, c.q, c.t); return c; }
    data.log.push(c); trim(data); note(data, c.item, c.q, c.t);
    return c;
  }
  function drop(data, item, store, date) {
    var n = data.log.length;
    data.log = data.log.filter(function (e) { return !same(e, item, store, date); });
    return n - data.log.length;
  }
  // Remove an item and every price saved for it.
  function forget(data, item) {
    var n = data.log.length;
    data.log = data.log.filter(function (e) { return e.item !== item; });
    data.list = data.list.filter(function (l) { return l.item !== item; });
    return n - data.log.length;
  }
  function history(data, item) { return data.log.filter(function (e) { return e.item === item; }).sort(byNewest); }
  // Last price and lowest price for one item. Lowest is per kg / litre / piece when sizes were saved, else by total.
  function stats(rows) {
    if (!rows || !rows.length) return null;
    var sorted = rows.slice().sort(byNewest), count = Object.create(null), base = null, top = 0, low = null;
    sorted.forEach(function (e) { if (e.per !== null) count[e.base] = (count[e.base] || 0) + 1; });
    sorted.forEach(function (e) { if (e.per !== null && count[e.base] > top) { top = count[e.base]; base = e.base; } });
    sorted.forEach(function (e) {
      if (base !== null) { if (e.per !== null && e.base === base && (!low || e.per < low.per)) low = e; }
      else if (!low || e.price + e.fee < low.price + low.fee) low = e;
    });
    return { count: sorted.length, last: sorted[0], lowest: low, by: base !== null ? 'per' : 'total', base: base };
  }
  function lastLine(st, ref) {
    var e = st.last;
    return packText(e) + ' at ' + e.name + ', ' + dayText(e.date, ref) + (e.per !== null ? ' (' + perText(e.per, e.base) + ')' : '');
  }
  function lowLine(st, ref) {
    var e = st.lowest, where = ' at ' + e.name + ', ' + dayText(e.date, ref);
    return st.by === 'per' ? perText(e.per, e.base) + where + ' (' + packText(e) + ')' : packText(e) + where;
  }
  // Meri list: every saved item with its numbers, newest activity first.
  function items(data) {
    var by = Object.create(null), out = [];
    data.list.forEach(function (l) { by[l.item] = { item: l.item, q: l.q, t: l.t || 0, rows: [] }; });
    data.log.forEach(function (e) {
      var o = by[e.item] || (by[e.item] = { item: e.item, q: e.q, t: 0, rows: [] });
      o.rows.push(e);
      if (e.t > o.t) o.t = e.t;
    });
    for (var k in by) { by[k].rows.sort(byNewest); by[k].stats = stats(by[k].rows); out.push(by[k]); }
    return out.sort(function (a, b) { return b.t - a.t || (a.item < b.item ? -1 : 1); });
  }
  // Import: add what is new, keep the newer copy of what is on both sides. Returns counts, or null for a wrong file.
  function merge(data, incoming) {
    var raw = Array.isArray(incoming) ? incoming : incoming && Array.isArray(incoming.log) ? incoming.log : null;
    if (!raw || (!Array.isArray(incoming) && incoming.app !== 'sasta-saman')) return null;
    var inc = clean(incoming), out = { added: 0, updated: 0, same: 0, skipped: raw.length - inc.log.length, items: 0 };
    inc.log.forEach(function (e) {
      for (var i = 0; i < data.log.length; i++) if (same(data.log[i], e.item, e.store, e.date)) {
        if (e.t > data.log[i].t) { data.log[i] = e; out.updated++; } else out.same++;
        return;
      }
      data.log.push(e); out.added++;
    });
    inc.list.forEach(function (l) { if (!data.list.some(function (x) { return x.item === l.item; })) { data.list.push(l); out.items++; } });
    if (!data.shop && inc.shop) data.shop = inc.shop;
    trim(data);
    return out;
  }

  /* ---------- "atta 5 kg blinkit vs zepto": which stores did the line name? ---------- */

  // What people call the stores -> id in SastaShop.STORES. Two-word names first.
  var NICK = { 'swiggy instamart': 'instamart', 'google shopping': 'gshop', 'reliance digital': 'reliance', 'vijay sales': 'vijay', 'big basket': 'bigbasket',
    'tata cliq': 'tatacliq', 'tata 1mg': 'onemg', 'jio mart': 'jiomart', 'd mart': 'dmart', 'dmart ready': 'dmart',
    instamart: 'instamart', bigbasket: 'bigbasket', pharmeasy: 'pharmeasy', flipkart: 'flipkart', tatacliq: 'tatacliq', blinkit: 'blinkit', grofers: 'blinkit',
    jiomart: 'jiomart', amazon: 'amazon', meesho: 'meesho', myntra: 'myntra', zomato: 'zomato', swiggy: 'swiggy', zepto: 'zepto', dmart: 'dmart', nykaa: 'nykaa',
    croma: 'croma', ajio: 'ajio', '1mg': 'onemg',
    'ब्लिंकिट': 'blinkit', 'जेप्टो': 'zepto', 'इंस्टामार्ट': 'instamart', 'बिगबास्केट': 'bigbasket', 'अमेजन': 'amazon', 'अमेजॉन': 'amazon', 'फ्लिपकार्ट': 'flipkart',
    'जियोमार्ट': 'jiomart', 'डीमार्ट': 'dmart' };
  var JOIN = set('vs v versus ya or aur and & बनाम या और');
  var AT = set('par pe on mein me in from पर पे में');
  var DROP = set('vs versus compare comparison between बनाम');
  // Two or more store names ("blinkit vs zepto"), or one with "par / pe / on / mein" next to it, means: only these stores.
  // Returns the line without the store names, and the ids. One bare name ("amazon echo dot") is left alone.
  function pickStores(line) {
    var raw = String(line == null ? '' : line);
    var t = raw.toLowerCase().replace(/़/g, '').replace(/[,\/&]+/g, ' & ').replace(/[;!?()"'।]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
    var mark = [], ids = [], i, id;
    for (i = 0; i < t.length; i++) {
      id = null;
      if (i + 1 < t.length && NICK.hasOwnProperty(t[i] + ' ' + t[i + 1])) { id = NICK[t[i] + ' ' + t[i + 1]]; mark[i] = mark[i + 1] = id; i++; }
      else if (NICK.hasOwnProperty(t[i])) { id = NICK[t[i]]; mark[i] = id; }
      if (id && ids.indexOf(id) < 0) ids.push(id);
    }
    function near(k, words) { return (k > 0 && mark[k - 1] && words[t[k]]) || (k + 1 < t.length && mark[k + 1] && words[t[k]]); }
    var on = ids.length > 1;
    if (ids.length === 1) for (i = 0; i < t.length; i++) if (!mark[i] && near(i, AT)) on = true;
    if (!on) return { text: raw, ids: [] };
    var keep = [];
    for (i = 0; i < t.length; i++) {
      if (mark[i] || t[i] === '&' || DROP[t[i]] || near(i, JOIN) || near(i, AT)) continue;
      keep.push(t[i]);
    }
    return { text: keep.join(' '), ids: ids };
  }
  // The thing being priced: the search words without the quantity. "5 kg atta" -> "atta".
  function itemOf(p) {
    var q = ' ' + String(p && p.query || '').toLowerCase().replace(/\s+/g, ' ').trim() + ' ', qty = String(p && p.qty || '');
    var i = qty && !/ (pack|pc)$/.test(qty) ? q.indexOf(' ' + qty + ' ') : -1;
    var rest = i < 0 ? q : q.slice(0, i) + ' ' + q.slice(i + qty.length + 2);
    return rest.replace(/\s+/g, ' ').trim() || q.trim();
  }

  /* ---------- links to a result: ?q=atta+5+kg&blinkit=250_5kg_25&zepto=260_5kg ---------- */

  function enc(s) { return encodeURIComponent(s).replace(/%20/g, '+').replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }); }
  // { price, size, unit, fee } -> "250_5kg_25" (price, pack size, fees). Size and fees are optional.
  function pack(p) {
    var size = num(p.size) ? String(round(num(p.size), 3)) + unitOf(p.unit) : '', fee = num(p.fee);
    return String(round(num(p.price), 2)) + (size || fee ? '_' + size : '') + (fee ? '_' + round(fee, 2) : '');
  }
  function unpack(v) {
    var parts = digits(v).trim().split(/[_:;|, ]/), price = amt(parts[0]);
    if (!price) return null;
    var out = { price: price, size: 0, unit: '', fee: amt(parts[2]) }, z = parts[1] ? parseSize(parts[1]) : null;
    if (z) { out.size = z.size; out.unit = z.unit; }
    return out;
  }
  function link(base, q, prices, order) {
    var s = base + '?q=' + enc(String(q == null ? '' : q).replace(/\s+/g, ' ').trim());
    (order || Object.keys(prices || {})).forEach(function (k) { if (prices && prices[k] && num(prices[k].price) && /^[a-z0-9]+$/.test(k)) s += '&' + k + '=' + pack(prices[k]); });
    return s;
  }
  // "?q=atta+5+kg&blinkit=250" -> { q: 'atta 5 kg', blinkit: '250' }
  function query(search) {
    var out = {};
    String(search || '').replace(/^[?#]/, '').split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('='), k = i < 0 ? kv : kv.slice(0, i), v = i < 0 ? '' : kv.slice(i + 1);
      try { out[decodeURIComponent(k.replace(/\+/g, ' '))] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) {}
    });
    return out;
  }
  function readLink(search, ids) {
    var qs = query(search), out = { q: qs.hasOwnProperty('q') ? qs.q : '', prices: {} };
    (ids || []).forEach(function (id) { if (qs.hasOwnProperty(id)) { var p = unpack(qs[id]); if (p) out.prices[id] = p; } });
    return out;
  }

  /* ---------- plain text for WhatsApp ---------- */

  // o: { title, res (from rank), url, date }
  function resultText(o) {
    var res = o.res, out = [o.title + (res.rows.length > 1 ? ', cheapest first' : '') + (res.perUnit ? ' (' + perLabel(res) + ')' : '')];
    res.rows.forEach(function (r, i) {
      out.push((i + 1) + '. ' + r.name + ': ' + (res.perUnit ? perText(r.score, res.base) + ' (' + packText(r) + ')' : packText(r)));
    });
    out.push('Prices I saw on ' + dayText(o.date) + '. Check yours: ' + o.url);
    return out.join('\n');
  }
  // o: { data, url, date }
  function listText(o) {
    var out = ['Meri list (Sasta saman), ' + dayText(o.date)];
    items(o.data).forEach(function (it, i) {
      var st = it.stats;
      out.push((i + 1) + '. ' + it.item + ': ' + (st ? 'last ' + lastLine(st, o.date) + '. Lowest ' + lowLine(st, o.date) + '.' : 'no price yet'));
    });
    out.push(o.url);
    return out.join('\n');
  }

  var api = { KEY: KEY, MAX: MAX, UNITS: UNITS, unitOf: unitOf, num: num, inr: inr, parseSize: parseSize, sizeText: sizeText, perUnit: perUnit, perText: perText, packText: packText,
    rank: rank, bits: bits, perLabel: perLabel, today: today, dayText: dayText, blank: blank, entry: entry, clean: clean, read: read, write: write,
    put: put, drop: drop, note: note, forget: forget, history: history, stats: stats, lastLine: lastLine, lowLine: lowLine, items: items, merge: merge,
    pickStores: pickStores, itemOf: itemOf, pack: pack, unpack: unpack, link: link, query: query, readLink: readLink, resultText: resultText, listText: listText };
  root.SastaTrack = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : this);
