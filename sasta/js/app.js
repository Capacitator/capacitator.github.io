/* Sasta page logic. Copyright (c) 2026 Sufal Chhabra. All rights reserved.
   Reads the sentence (parse.js), builds links (links.js), keeps the wallet in localStorage,
   and ranks whatever prices you type in after card offers and forex.

   Added 12 Dec 2026: links that open a result (?q= plus exact fields), copy link and WhatsApp
   share, a mic button, recent searches, "/" to jump to the box, a status line for screen readers,
   and one WebMCP tool for AI agents that run inside the browser. Nothing here fetches a price. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var P = window.SastaPlaces, Parse = window.SastaParse, Links = window.SastaLinks;
  var KEY = 'sasta.v1';
  var RECENT_KEY = 'sasta.flights.recent.v1';   // the last few sentences searched, this browser only
  var state = load();
  var offers = [];
  var rates = null;          // 1 INR = rates[CUR]
  var current = null;        // the trip being shown
  var links = [];
  var prices = {};           // link key -> number typed by the user

  // Only used if the page has no example links written into it (index.html normally has them).
  var EXAMPLES = [
    'dilli se mumbai 25 dec 2 log',
    'दिल्ली से गोवा कल 2 लोग',
    'mujhe parso bangalore jana hai lucknow se',
    'delhi to taipei 25 jan return 5 feb',
    'hum 3 log agle shukravar goa pune se 5 din ke liye'
  ];
  var BANKS = ['HDFC', 'ICICI', 'SBI', 'Axis', 'Kotak', 'IDFC FIRST', 'AU', 'IndusInd', 'RBL', 'Yes', 'HSBC', 'Amex', 'BOB', 'Federal', 'OneCard', 'Canara', 'PNB'];
  var CHECKED = '10 Dec 2026';   // the day data/flight-offers.json was last read from the sites
  var LANG = { en: 'read as English', hi: 'हिंदी में पढ़ा', hinglish: 'read as Hinglish' };
  var SYMBOL = { INR: '₹', USD: '$', TWD: 'NT$', AED: 'AED ', SGD: 'S$', EUR: '€', GBP: '£', JPY: '¥', THB: '฿', HKD: 'HK$', AUD: 'A$', CAD: 'C$', MYR: 'RM', KRW: '₩' };
  var CABINS = { economy: 1, premium: 1, business: 1, first: 1 };

  function load() {
    try { return Object.assign({ cards: [], fxfee: 3.5, home: '', emi: true }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return { cards: [], fxfee: 3.5, home: '' }; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function inr(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  function money(n, cur) { return (SYMBOL[cur] || cur + ' ') + Math.round(n).toLocaleString(cur === 'INR' ? 'en-IN' : 'en-US'); }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

  // ---------- places in the form fields ----------
  function label(p) { return p.city + ' (' + p.code + ')'; }
  function findPlace(text) {
    text = String(text || '').trim();
    if (!text) return null;
    var m = /\(([A-Za-z]{3})\)\s*$/.exec(text);
    if (m && P.byCode[m[1].toUpperCase()]) return P.byCode[m[1].toUpperCase()];
    var r = Parse.parse(text);
    return r.to || r.from || null;
  }
  (function fillDatalist() {
    var dl = $('airports');
    P.rows.forEach(function (r) { var o = el('option'); o.value = r[1] + ' (' + r[0] + ')'; dl.appendChild(o); });
  })();

  // ---------- sentence -> form ----------
  function understand() {
    var text = $('q').value;
    if (!text.trim()) { $('understood').hidden = true; $('results').hidden = true; $('rank').hidden = true; return; }
    var r = Parse.parse(text, new Date());
    var home = findPlace(state.home);
    if (!r.from && r.to && home && home.code !== r.to.code) r.from = home;
    $('understood').hidden = false;
    $('lang').textContent = LANG[r.lang];
    $('from').value = r.from ? label(r.from) : '';
    $('to').value = r.to ? label(r.to) : '';
    $('depart').value = r.depart || '';
    $('ret').value = r.ret || '';
    $('adults').value = r.adults; $('children').value = r.children; $('infants').value = r.infants;
    $('cabin').value = r.cabin;
    current = { time: r.time, nonstop: r.nonstop, flex: r.flex || null, notes: r.guessed.filter(function (g) { return g.length > 12; }) };
    fromForm();
  }

  // ---------- form -> links ----------
  function fromForm() {
    var from = findPlace($('from').value), to = findPlace($('to').value);
    var q = {
      from: from, to: to, depart: $('depart').value, ret: $('ret').value || null,
      adults: Math.max(1, +$('adults').value || 1), children: Math.max(0, +$('children').value || 0),
      infants: Math.max(0, +$('infants').value || 0), cabin: $('cabin').value,
      time: current && current.time, nonstop: !!(current && current.nonstop),
      flex: current && current.flex, notes: (current && current.notes) || []
    };
    $('from').classList.toggle('need', !from);
    $('to').classList.toggle('need', !to);
    $('depart').classList.toggle('need', !q.depart);
    var need = [];
    if (!from) need.push('where you are flying from');
    if (!to) need.push('where you are going');
    if (!q.depart) need.push('the date');
    if (from && to && from.code === to.code) need.push('two different cities');
    var hint = '';
    if (need.length) hint = 'Still need ' + need.join(' and ') + '. Add it to the sentence or fill the box.';
    else {
      var bits = q.notes.slice();
      if (q.flex && q.depart >= q.flex.from && q.depart <= q.flex.to) bits.push('You did not fix a day, so the month links come first. For the other sites I put in ' + nice(q.depart) + ' as a stand-in; change the date above once you know the cheap day.');
      else q.flex = null;
      if (q.time) bits.push('You asked for ' + q.time + '. Sites cannot be pre-filtered by time, so sort by departure once you are there.');
      if (q.nonstop) bits.push('Non-stop only is switched on where the site allows it.');
      if (q.ret && q.ret < q.depart) bits.push('The return date is before the departure date.');
      hint = bits.join(' ');
    }
    $('hint').textContent = hint;
    if (need.length || (q.ret && q.ret < q.depart)) { $('results').hidden = true; $('rank').hidden = true; return; }
    var sameTrip = current && current.key === tripKey(q);
    current = q; current.key = tripKey(q);
    if (!sameTrip) prices = {};
    links = Links.build(q);
    renderSites();
    renderRank();
    shareLinks();
    say(links.length + ' links ready: ' + tripLine() + '.');
  }
  function tripKey(q) { return [q.flex ? q.flex.month : '', q.from.code, q.to.code, q.depart, q.ret, q.adults, q.children, q.infants, q.cabin].join('|'); }

  function nice(d) {
    var x = new Date(d + 'T00:00:00');
    return x.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function tripLine(names) {
    var q = current, people = q.adults + q.children + q.infants;
    return (names ? q.from.city + ' to ' + q.to.city : q.from.code + ' to ' + q.to.code) + ', ' + nice(q.depart) +
      (q.ret ? ' to ' + nice(q.ret) : ', one way') + ', ' + people + (people === 1 ? ' person' : ' people');
  }

  function renderSites() {
    var q = current, box = $('sites');
    box.textContent = '';
    // Prices already read (data/prices.json, js/prices.js): show them above the rows and pre-fill Google Flights India.
    var filled = {};
    if (window.SastaPrices) {
      SastaPrices.drawMatch(q);
      var c = q.ret || q.adults !== 1 ? null : SastaPrices.cheapest(q.from.code, q.to.code, q.depart);
      if (c && !prices['google:IN']) { prices['google:IN'] = c.price; filled['google:IN'] = c.trip.read; }
    }
    $('tripline').textContent = tripLine();
    var isAndroid = /Android/i.test(navigator.userAgent);
    [['month', 'find the cheapest day first'], ['compare', 'find the flight (same search, different country editions)'], ['book', 'book it (this is where card offers apply)']].forEach(function (g) {
      box.appendChild(el('div', 'group', g[1]));
      var inGroup = links.filter(function (l) { return l.kind === g[0]; });
      if (!inGroup.length) { box.removeChild(box.lastChild); return; }
      inGroup.forEach(function (l) {
        var row = el('div', 'site');
        var nm = el('div', 'nm');
        var a = el('a', null, l.name);
        a.href = l.url; a.target = '_blank'; a.rel = 'noopener';
        a.addEventListener('click', function () { row.classList.add('seen'); });
        nm.appendChild(a);
        nm.appendChild(el('small', null, l.note ? l.note : l.manual ? 'opens the search form, type the trip there' : l.marketLabel + ' edition, prices in ' + l.currency));
        row.appendChild(nm);
        if (l.app && isAndroid) { var ap = el('a', 'app', 'app'); ap.href = l.app; ap.title = 'Open in the ' + l.name + ' app'; row.appendChild(ap); }
        else row.appendChild(el('span'));
        var pr = el('label', 'price');
        pr.appendChild(el('span', null, SYMBOL[l.currency] || l.currency));
        var inp = el('input');
        inp.type = 'number'; inp.min = '0'; inp.inputMode = 'decimal'; inp.placeholder = 'price seen';
        inp.setAttribute('aria-label', 'Price you saw on ' + l.name + ' ' + l.marketLabel + ' in ' + l.currency);
        if (prices[l.key]) inp.value = prices[l.key];
        if (filled[l.key]) { pr.classList.add('got'); pr.title = 'Read from Google Flights on ' + filled[l.key]; }
        inp.addEventListener('input', function () { prices[l.key] = +inp.value || 0; renderRank(); });
        pr.appendChild(inp);
        row.appendChild(pr);
        box.appendChild(row);
      });
    });
    $('results').hidden = false;
  }

  if (window.SastaPrices) SastaPrices.ready(function () { if (current && current.key && !$('results').hidden) { renderSites(); renderRank(); } });

  // ---------- offers ----------
  function has(bank, type) { return state.cards.indexOf(bank + ':' + type) >= 0; }
  function ownsFor(o) {
    var t = /debit/.test(o.cardType || '') ? 'debit' : 'credit';
    if (/netbank|upi/.test(o.cardType || '')) return has(o.bank, 'credit') || has(o.bank, 'debit');
    return has(o.bank, t);
  }
  function dayOk(o) {
    if (!o.days || o.days === 'all') return true;
    var today = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
    return String(o.days).toLowerCase().indexOf(today) >= 0;
  }
  function live(o) { return !o.validTill || o.validTill >= Parse.ymd(new Date()); }
  function discount(o, price) {
    if (o.minSpend && price < o.minSpend) return 0;
    var d = o.kind === 'percent' ? price * o.value / 100 : +o.value;
    if (o.cap) d = Math.min(d, o.cap);
    return Math.min(d || 0, price);
  }
  // best offer on a site for this trip: {mine: best with cards I own, any: best overall}
  function bestOffers(site, priceInr) {
    var intl = current.from.country !== 'IN' || current.to.country !== 'IN';
    var mine = null, any = null;
    offers.forEach(function (o) {
      if (norm(o.site) !== site || !live(o) || !dayOk(o)) return;
      if (!state.emi && /emi/.test(o.cardType || '')) return;
      if (o.scope === 'domestic' && intl) return;
      if (o.scope === 'international' && !intl) return;
      var d = discount(o, priceInr);
      if (d <= 0) return;
      var x = { offer: o, save: d };
      if (ownsFor(o) && (!mine || d > mine.save)) mine = x;
      if (!any || d > any.save) any = x;
    });
    return { mine: mine, any: any };
  }
  function cardName(o) { return o.bank + ' ' + String(o.cardType || 'card').replace('-emi', ' EMI').replace('netbanking', 'net banking'); }

  function renderRank() {
    var rows = [];
    links.forEach(function (l) {
      var p = prices[l.key];
      if (!p) return;
      var row = { link: l, seen: p, base: p, fx: 0 };
      if (l.currency !== 'INR') {
        if (!rates || !rates[l.currency]) { row.nofx = true; row.base = Infinity; }
        else {
          var conv = p / rates[l.currency];
          row.fx = conv * (state.fxfee / 100) * 1.18;     // 18% GST on the forex fee
          row.base = conv + row.fx;
        }
      }
      var b = isFinite(row.base) ? bestOffers(l.site, row.base) : {};
      row.mine = b.mine; row.any = b.any;
      row.net = row.base - (row.mine ? row.mine.save : 0);
      rows.push(row);
    });
    var box = $('ranking');
    box.textContent = '';
    $('rank').hidden = rows.length === 0;
    rows.sort(function (a, b) { return a.net - b.net; });
    rows.forEach(function (r, i) {
      var d = el('div', 'r' + (i === 0 && rows.length > 1 ? ' best' : ''));
      d.appendChild(el('div', 'n', (i + 1) + '.'));
      var w = el('div', 'w');
      w.appendChild(el('b', null, r.link.name));
      w.appendChild(document.createTextNode(' ' + r.link.marketLabel));
      var line = [];
      if (r.nofx) line.push('No exchange rate for ' + r.link.currency + ' right now, so this one is not ranked.');
      else if (r.link.currency !== 'INR') line.push(money(r.seen, r.link.currency) + ' is ' + inr(r.base - r.fx) + ', plus ' + inr(r.fx) + ' forex fee and GST.');
      if (r.mine) line.push('Pay with ' + cardName(r.mine.offer) + (r.mine.offer.code ? ', code ' + r.mine.offer.code : '') + ': ' + inr(r.mine.save) + ' off.');
      if (line.length) w.appendChild(el('small', null, line.join(' ')));
      if (r.any && (!r.mine || r.any.save > r.mine.save + 1)) {
        w.appendChild(el('small', 'more', 'With a ' + cardName(r.any.offer) + ' it would be ' + inr(r.base - r.any.save) + ' (' + inr(r.any.save) + ' off' + (r.any.offer.code ? ', code ' + r.any.offer.code : '') + ').'));
      }
      d.appendChild(w);
      var p = el('div', 'p', isFinite(r.net) ? inr(r.net) : '?');
      if (isFinite(r.net) && Math.round(r.net) !== Math.round(r.seen)) p.appendChild(el('small', null, 'listed ' + money(r.seen, r.link.currency)));
      d.appendChild(p);
      box.appendChild(d);
    });
    $('fxnote').textContent = rates && rates.USD ? '1 USD = ₹' + (1 / rates.USD).toFixed(2) + ' today (' + rates._date + '). Card discounts are what each site advertised on ' + CHECKED + '. Most have limits like once a month per card, so read the terms on the source link before paying.' : '';
    if (rows.length && isFinite(rows[0].net)) say('Cheapest so far: ' + rows[0].link.name + ' ' + rows[0].link.marketLabel + ', ' + inr(rows[0].net) + '.');
  }

  // ---------- wallet ----------
  function renderWallet() {
    var banks = BANKS.slice();
    offers.forEach(function (o) { if (o.bank && banks.indexOf(o.bank) < 0) banks.push(o.bank); });
    var box = $('wallet');
    box.textContent = '';
    banks.forEach(function (b) {
      var row = el('div', 'bank');
      row.appendChild(el('span', null, b));
      var right = el('span');
      ['credit', 'debit'].forEach(function (t) {
        var lab = el('label'), cb = el('input');
        cb.type = 'checkbox'; cb.checked = has(b, t);
        cb.setAttribute('aria-label', b + ' ' + t + ' card');
        cb.addEventListener('change', function () {
          var k = b + ':' + t, i = state.cards.indexOf(k);
          if (cb.checked && i < 0) state.cards.push(k);
          if (!cb.checked && i >= 0) state.cards.splice(i, 1);
          save(); renderOffers(); renderRank();
        });
        lab.appendChild(cb); lab.appendChild(document.createTextNode(t === 'credit' ? 'cr' : 'dr'));
        right.appendChild(lab); right.appendChild(document.createTextNode(' '));
      });
      row.appendChild(right);
      box.appendChild(row);
    });
  }
  function renderOffers() {
    var box = $('offers');
    // index.html carries a plain table of the offers for readers without JavaScript.
    // It stays until the data file has loaded, then this list (your cards first) takes its place.
    if (!offers.length) { if (!box.children.length) $('offercount').textContent = '(none loaded)'; return; }
    box.textContent = '';
    var liveOnes = offers.filter(live);
    $('offercount').textContent = liveOnes.length ? '(' + liveOnes.length + ', read from each site on ' + CHECKED + ')' : '(none loaded)';
    liveOnes.slice().sort(function (a, b) { return (ownsFor(b) ? 1 : 0) - (ownsFor(a) ? 1 : 0) || String(a.site).localeCompare(b.site); }).forEach(function (o) {
      var d = el('div', 'offer' + (ownsFor(o) ? ' mine' : ''));
      d.appendChild(el('b', null, o.site + ': ' + cardName(o)));
      var t = ' ' + (o.kind === 'percent' ? o.value + '% off' : inr(o.value) + ' off') + (o.cap ? ', up to ' + inr(o.cap) : '') +
        (o.minSpend ? ', on ' + inr(o.minSpend) + ' or more' : '') + (o.scope && o.scope !== 'both' ? ', ' + o.scope + ' flights' : '') +
        (o.days && o.days !== 'all' ? ', ' + o.days : '') + (o.code ? ', code ' + o.code : '') + (o.validTill ? ', till ' + o.validTill : '') + '. ';
      d.appendChild(document.createTextNode(t));
      if (o.note) d.appendChild(document.createTextNode(o.note + ' '));
      if (/^https:\/\//.test(o.source || '')) { var a = el('a', null, 'source'); a.href = o.source; a.target = '_blank'; a.rel = 'noopener nofollow'; d.appendChild(a); }
      box.appendChild(d);
    });
  }

  // ---------- link to this result ----------
  // ?q=<sentence>. Exact fields can follow and win over the sentence:
  // from, to (airport code or city), depart, return (YYYY-MM-DD), adults, children, infants, cabin, nonstop=1.
  function enc(s) { return encodeURIComponent(s).replace(/%20/g, '+'); }
  function validYmd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return false;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
  }
  function placeParam(text) {
    text = String(text || '').trim();
    if (/^[A-Za-z]{3}$/.test(text) && P.byCode[text.toUpperCase()]) return P.byCode[text.toUpperCase()];
    return findPlace(text);
  }
  function readParams(search) {
    var sp, o = {};
    try { sp = new URLSearchParams(String(search || '').replace(/^[^?]*\?/, '').replace(/#.*$/, '')); } catch (e) { return o; }
    function get(a, b) { var v = sp.get(a); if (v === null && b) v = sp.get(b); return v === null ? null : String(v).trim().slice(0, 200); }
    o.q = get('q'); o.from = get('from'); o.to = get('to');
    o.depart = get('depart', 'date'); o.ret = get('return', 'ret');
    o.adults = get('adults'); o.children = get('children'); o.infants = get('infants');
    o.cabin = get('cabin'); o.nonstop = get('nonstop');
    return o;
  }
  function whole(v, lo, hi) { var n = parseInt(v, 10); return isNaN(n) ? null : Math.min(hi, Math.max(lo, n)); }
  // Fill the page from the parts of a link. The sentence is read first, then any exact field wins.
  function openParams(p) {
    if (!p || !(p.q || p.from || p.to || p.depart)) return false;
    $('q').value = p.q || '';
    if (p.q) understand();
    else {
      $('understood').hidden = false; $('lang').textContent = '';
      ['from', 'to', 'depart', 'ret'].forEach(function (id) { $(id).value = ''; });
      $('adults').value = 1; $('children').value = 0; $('infants').value = 0; $('cabin').value = 'economy';
    }
    if (!current || !p.q) current = { time: null, nonstop: false, flex: null, notes: [] };
    var today = Parse.ymd(new Date()), a, n;
    if (p.from && (a = placeParam(p.from))) $('from').value = label(a);
    if (p.to && (a = placeParam(p.to))) $('to').value = label(a);
    if (p.depart && validYmd(p.depart) && p.depart >= today) {
      $('depart').value = p.depart;
      if (p.ret !== null && p.ret !== undefined) $('ret').value = validYmd(p.ret) && p.ret >= p.depart ? p.ret : '';
    } else if (p.depart && validYmd(p.depart)) {
      current.notes = (current.notes || []).concat(p.q ? 'The date saved in this link has passed, so I read the sentence again from today.' : 'The date saved in this link has passed. Pick a new one.');
    } else if (!p.depart && p.ret !== null && p.ret !== undefined) {
      $('ret').value = validYmd(p.ret) && p.ret >= ($('depart').value || today) ? p.ret : '';
    }
    if (p.adults && (n = whole(p.adults, 1, 9)) !== null) $('adults').value = n;
    if (p.children && (n = whole(p.children, 0, 8)) !== null) $('children').value = n;
    if (p.infants && (n = whole(p.infants, 0, 4)) !== null) $('infants').value = n;
    if (p.cabin && CABINS[p.cabin.toLowerCase()]) $('cabin').value = p.cabin.toLowerCase();
    if (p.nonstop === '1' || p.nonstop === 'true') current.nonstop = true;
    fromForm();
    return true;
  }
  function showing() { return !$('results').hidden && !!(current && current.key); }
  function later(text, days) { var n = new Date(); return Parse.parse(text, new Date(n.getFullYear(), n.getMonth(), n.getDate() + days)); }
  // true when a date would come out as a different day of the year if the sentence were read later ("kal", "next friday")
  function drifts(a, b) { return !!a && !!b && a !== b && a.slice(5) !== b.slice(5); }
  // What is on screen that the sentence alone would not give back on another day or on another phone.
  function fixedFields(text) {
    var q = current, out = [], r = text ? Parse.parse(text, new Date()) : null, moves = false;
    function add(k, v) { out.push(k + '=' + enc(String(v))); }
    // "any day next month" has only a stand-in day, so there is no exact date to pin: the link stays as the sentence.
    if (r && !q.flex) [1, 7, 31].forEach(function (n) { var x = later(text, n); if (drifts(r.depart, x.depart) || drifts(r.ret, x.ret)) moves = true; });
    if (!r || !r.from || r.from.code !== q.from.code) add('from', q.from.code);
    if (!r || !r.to || r.to.code !== q.to.code) add('to', q.to.code);
    if (!r || moves || r.depart !== q.depart) add('depart', q.depart);
    if (!r) { if (q.ret) add('return', q.ret); }
    else if ((moves && q.ret) || (r.ret || null) !== (q.ret || null)) add('return', q.ret || '');
    if ((r ? r.adults : 1) !== q.adults) add('adults', q.adults);
    if ((r ? r.children : 0) !== q.children) add('children', q.children);
    if ((r ? r.infants : 0) !== q.infants) add('infants', q.infants);
    if ((r ? r.cabin : 'economy') !== q.cabin) add('cabin', q.cabin);
    if (q.nonstop && !(r && r.nonstop)) add('nonstop', 1);
    return out;
  }
  function tripQuery() {
    var t = $('q').value.trim(), parts = [];
    if (t) parts.push('q=' + enc(t));
    if (showing()) parts = parts.concat(fixedFields(t));
    return parts.length ? '?' + parts.join('&') : '';
  }
  function pageUrl() { return String(location.href).split(/[?#]/)[0] + tripQuery(); }
  function setUrl() {
    try { history.replaceState(null, '', (tripQuery() || location.pathname) + (location.hash || '')); } catch (e) {}
  }
  // The WhatsApp button is a plain wa.me link with the trip and this page's address in the message. No tracking.
  function shareLinks() {
    var wa = $('wa');
    if (wa) wa.href = 'https://wa.me/?text=' + encodeURIComponent(tripLine(true) + '. Every flight site with this trip filled in: ' + pageUrl());
  }

  // ---------- status line for screen readers ----------
  var sayTimer;
  function say(text) {
    clearTimeout(sayTimer);
    sayTimer = setTimeout(function () { var n = $('live'); if (n) n.textContent = text; }, 600);
  }

  // ---------- recent searches ----------
  var recent = loadRecent();
  function loadRecent() {
    try {
      var a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, 6) : [];
    } catch (e) { return []; }
  }
  function remember() {
    var t = $('q').value.trim();
    if (!t || t.length > 140 || !showing()) return;
    recent = [t].concat(recent.filter(function (x) { return x.toLowerCase() !== t.toLowerCase(); })).slice(0, 6);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (e) {}
    renderRecent();
  }
  function renderRecent() {
    var box = $('recent');
    if (!box) return;
    box.textContent = '';
    box.hidden = recent.length === 0;
    if (!recent.length) return;
    box.appendChild(el('span', 'chiplab', 'recent'));
    recent.forEach(function (x) {
      var b = el('button', null, x); b.type = 'button';
      if (/[ऀ-ॿ]/.test(x)) b.lang = 'hi';
      b.addEventListener('click', function () { run(x); });
      box.appendChild(b);
    });
    var c = el('button', 'clr', 'clear'); c.type = 'button';
    c.setAttribute('aria-label', 'Clear recent searches');
    c.addEventListener('click', function () { recent = []; try { localStorage.removeItem(RECENT_KEY); } catch (e) {} renderRecent(); });
    box.appendChild(c);
  }
  function run(text) { $('q').value = text; understand(); setUrl(); remember(); reveal(); }
  // On a phone the answer sits below the fold. After a chip, the mic or a link has opened a full result,
  // bring "what I understood" to the top. Does nothing when it is already in the upper part of the screen.
  function reveal() {
    var box = $('understood');
    if (!showing() || !box.getBoundingClientRect) return;
    var top = box.getBoundingClientRect().top, vh = window.innerHeight || 0;
    if (!vh || (top >= 0 && top < vh * 0.6)) return;
    box.scrollIntoView({ block: 'start' });
  }

  // ---------- wiring ----------
  if (!$('examples').children.length) EXAMPLES.forEach(function (x) {
    var b = el('button', null, x); b.type = 'button';
    b.addEventListener('click', function () { run(x); });
    $('examples').appendChild(b);
  });
  var timer, urlTimer;
  $('q').addEventListener('input', function () {
    clearTimeout(timer); timer = setTimeout(understand, 180);
    clearTimeout(urlTimer); urlTimer = setTimeout(setUrl, 700);
  });
  $('f').addEventListener('submit', function (e) {
    e.preventDefault(); clearTimeout(timer); clearTimeout(urlTimer);
    understand(); setUrl(); remember();
    if (!$('results').hidden) $('results').scrollIntoView({ block: 'start' });
  });
  ['from', 'to', 'depart', 'ret', 'adults', 'children', 'infants', 'cabin'].forEach(function (id) {
    $(id).addEventListener('change', function () { fromForm(); setUrl(); });
  });
  $('fxfee').value = state.fxfee;
  $('fxfee').addEventListener('input', function () { state.fxfee = Math.max(0, +$('fxfee').value || 0); save(); renderRank(); });
  $('emi').checked = state.emi !== false;
  $('emi').addEventListener('change', function () { state.emi = $('emi').checked; save(); renderRank(); });
  $('home').value = state.home;
  $('home').addEventListener('change', function () {
    var p = findPlace($('home').value);
    state.home = p ? label(p) : ''; $('home').value = state.home; save();
    if ($('q').value.trim()) { understand(); setUrl(); }
  });
  $('openall').addEventListener('click', function () {
    var n = 0;
    links.forEach(function (l) { if (!l.manual && window.open(l.url, '_blank', 'noopener') !== null) n++; });
    $('barmsg').textContent = 'If only one tab opened, your browser blocked the rest. Allow pop-ups for this page, or tap the links one by one.';
  });
  $('share').addEventListener('click', function () {
    setUrl();
    var url = pageUrl();
    var done = function () { $('barmsg').textContent = 'Link copied.'; };
    var show = function () { $('barmsg').textContent = url; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, show);
    else show();
  });

  // Links written as ?q=... or ?from=...&to=... anywhere on this page open the result in place.
  // Opened in a new tab, or with JavaScript off, they are still ordinary links to the same thing.
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var t = e.target, a = t && t.closest ? t.closest('a[href^="?"]') : null;
    if (!a || !openParams(readParams(a.getAttribute('href')))) return;
    e.preventDefault();
    setUrl(); remember();
    if ($('f').contains(a)) reveal(); else $('f').scrollIntoView({ block: 'start' });
  });
  // A link to something inside a closed <details> opens it first.
  function openDetailsFor(hash) {
    var n = hash && hash.length > 1 ? $(hash.slice(1)) : null;
    for (; n; n = n.parentNode) if (n.tagName === 'DETAILS') n.open = true;
  }
  document.addEventListener('click', function (e) {
    var t = e.target, a = t && t.closest ? t.closest('a[href^="#"]') : null;
    if (a) openDetailsFor(a.getAttribute('href'));
  });
  openDetailsFor(location.hash);

  // "/" jumps to the search box, the way it does on most search pages.
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    e.preventDefault();
    $('q').focus(); $('q').select();
  });

  // ---------- mic: shown only where the browser can turn speech into text ----------
  (function mic() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var btn = $('mic'), hint = $('michint');
    if (!SR || !btn || !hint) return;
    var MIC = {
      'hi-IN': { say: 'Listening for Hindi or Hinglish. Say it like: dilli se mumbai kal 2 log.', other: 'en-IN', swap: 'Switch to English' },
      'en-IN': { say: 'Listening for English. Say it like: delhi to mumbai tomorrow 2 people.', other: 'hi-IN', swap: 'Switch to Hindi or Hinglish' }
    };
    var WHY = {
      'not-allowed': 'The microphone is blocked for this page. Allow it in your browser\'s site settings, or type the trip.',
      'service-not-allowed': 'This browser would not start listening. Type the trip, or use the mic key on your keyboard.',
      'audio-capture': 'No microphone was found. Type the trip instead.',
      'network': 'Listening needs an internet connection in this browser. Type the trip instead.',
      'no-speech': 'Did not hear anything. Tap the mic and say the trip again, or type it.'
    };
    var rec = null, on = false, heard = '', why = '', quiet = false;
    function lang() { return state.mic === 'en-IN' ? 'en-IN' : 'hi-IN'; }
    function note(text, swap) {
      hint.textContent = text; hint.hidden = !text;
      if (!text || !swap) return;
      var b = el('button', null, MIC[lang()].swap); b.type = 'button';
      b.addEventListener('click', function () {
        state.mic = MIC[lang()].other; save();
        quiet = true; stop(); setTimeout(start, 300);
      });
      hint.appendChild(document.createTextNode(' ')); hint.appendChild(b);
    }
    function setOn(v) {
      on = v; btn.classList.toggle('on', v);
      btn.setAttribute('aria-pressed', v ? 'true' : 'false');
      btn.setAttribute('aria-label', v ? 'Stop listening' : 'Speak your trip');
    }
    function stop() { if (rec) { try { rec.abort(); } catch (e) {} } }
    function start() {
      heard = ''; why = ''; quiet = false;
      try {
        rec = new SR();
        rec.lang = lang(); rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
        rec.onstart = function () { setOn(true); note(MIC[lang()].say, true); };
        rec.onresult = function (e) {
          var t = '';
          for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
          heard = t.trim();
          if (heard) { $('q').value = heard; understand(); }
        };
        rec.onerror = function (e) {
          if (e.error === 'language-not-supported' && lang() === 'hi-IN') { state.mic = 'en-IN'; save(); why = 'This browser cannot listen for Hindi, so the mic is set to English now. Tap it again.'; }
          else if (e.error !== 'aborted') why = WHY[e.error] || 'Listening stopped. Tap the mic to try again, or type the trip.';
        };
        rec.onend = function () {
          setOn(false); rec = null;
          if (heard) { note(''); setUrl(); remember(); reveal(); }
          else if (!quiet) note(why || WHY['no-speech'], !why || why === WHY['no-speech']);
        };
        rec.start();
      } catch (e) { setOn(false); rec = null; note(WHY['service-not-allowed']); }
    }
    btn.hidden = false;
    if ($('qwrap')) $('qwrap').classList.add('has-mic');
    btn.addEventListener('click', function () {
      if (on && rec) { try { rec.stop(); } catch (e) {} }
      else start();
    });
  })();

  // ---------- WebMCP: one read-only tool for AI agents that run inside the browser ----------
  // What an agent gets for a sentence: what was understood, what is missing, and the same links the page builds.
  function tripForAgents(text) {
    text = String(text == null ? '' : text).slice(0, 300);
    var r = Parse.parse(text, new Date());
    function place(p) { return p ? { code: p.code, city: p.city, country: p.country } : null; }
    var out = {
      understood: {
        language: r.lang, from: place(r.from), to: place(r.to), depart: r.depart || null, 'return': r.ret || null,
        adults: r.adults, children: r.children, infants: r.infants, cabin: r.cabin,
        time_of_day: r.time || null, nonstop_only: !!r.nonstop, any_day_in_month: r.flex ? r.flex.month : null
      },
      missing: [],
      notes: [],
      links: [],
      page: String(location.href).split(/[?#]/)[0] + (text.trim() ? '?q=' + enc(text.trim()) : ''),
      prices: 'None. Sasta does not fetch prices. Each link opens that site\'s own search for this trip, and the live price is shown there.'
    };
    if (!r.from) out.missing.push('where the trip starts');
    if (!r.to) out.missing.push('where it goes');
    if (!r.depart) out.missing.push('the date');
    if (r.from && r.to && r.from.code === r.to.code) out.missing.push('two different cities');
    if (r.ret && r.depart && r.ret < r.depart) out.missing.push('a return date after the departure date');
    if (!out.missing.length) {
      var built = Links.build({
        from: r.from, to: r.to, depart: r.depart, ret: r.ret || null, adults: r.adults, children: r.children, infants: r.infants,
        cabin: r.cabin, time: r.time, nonstop: !!r.nonstop, flex: r.flex || null
      });
      // same order as the page shows them: cheapest-day views, then comparison sites, then booking sites
      [['month', 'find the cheapest day'], ['compare', 'find the flight'], ['book', 'book (bank card offers apply here)']].forEach(function (g) {
        built.forEach(function (l) {
          if (l.kind === g[0]) out.links.push({ site: l.name, edition: l.marketLabel, currency: l.currency, step: g[1], trip_filled_in: !l.manual, url: l.url });
        });
      });
      (r.guessed || []).forEach(function (g) { if (g.length > 12) out.notes.push(g); });
      if (r.flex) out.notes.push('No day was given, so the cheapest-day links come first. The other links use ' + r.depart + ' as a stand-in date.');
      if (r.time) out.notes.push('Asked for ' + r.time + '. Sites cannot be pre-filtered by time of day.');
      if (r.nonstop) out.notes.push('Non-stop only is switched on where the site allows it.');
    }
    return out;
  }
  // API shape read on 12 Dec 2026 from developer.chrome.com/docs/ai/webmcp/imperative-api: document.modelContext.registerTool().
  // Experimental in Chrome (origin trial or a flag), so everything is feature-checked and failures are ignored.
  (function webmcp() {
    var mc = document.modelContext;
    if (!mc || typeof mc.registerTool !== 'function') return;
    try {
      var done = mc.registerTool({
        name: 'sasta_flight_links',
        title: 'Sasta: flight search links from one sentence',
        description: 'Reads one trip sentence in Hinglish, Hindi or English, for example "dilli se mumbai 25 dec 2 log", and returns the cities, dates and people it understood plus one search link per flight site (Google Flights, Skyscanner, Kayak, MakeMyTrip, Goibibo, ixigo, Cleartrip, EaseMyTrip, Trip.com, Wego) with that trip filled in. It does not return prices: the live price is on each linked site.',
        inputSchema: {
          type: 'object',
          properties: {
            trip: { type: 'string', description: 'The trip as one line: from, to, date, optional return date, people, cabin. Example: "delhi to goa 25 dec return 30 dec 2 adults".' }
          },
          required: ['trip']
        },
        annotations: { readOnlyHint: true, untrustedContentHint: false, consequentialHint: false },
        // The examples on that page hand back a string, so the answer goes back as JSON text.
        execute: function (input) { return Promise.resolve(JSON.stringify(tripForAgents(input && input.trip))); }
      });
      if (done && typeof done.then === 'function') done.then(null, function () {});
    } catch (e) {}
  })();

  // For tests and for anyone poking at the page from the console.
  window.SastaApp = { open: openParams, read: readParams, url: pageUrl, trip: tripForAgents };

  renderWallet(); renderOffers(); renderRecent();
  fetch('data/flight-offers.json').then(function (r) { return r.ok ? r.json() : []; }).then(function (j) {
    offers = Array.isArray(j) ? j : []; renderWallet(); renderOffers(); renderRank();
  }).catch(function () {});
  fetch('https://api.frankfurter.dev/v2/rates?base=INR').then(function (r) { return r.json(); }).then(function (j) {
    rates = {}; j.forEach(function (x) { rates[x.quote] = x.rate; rates._date = x.date; }); renderRank();
  }).catch(function () {});

  // A link that opens a full result gets its address tidied (and a moving date pinned). A half-filled one is left as it came.
  if (openParams(readParams(location.search)) && showing()) {
    setUrl();
    // Rewriting the address while the page loads can make the browser drop its jump to a #part, so make that jump here.
    var part = null;
    try { part = location.hash.length > 1 ? $(decodeURIComponent(location.hash.slice(1))) : null; } catch (e) {}
    if (part) part.scrollIntoView({ block: 'start' });
    else if (!location.hash) reveal();
  }
})();
