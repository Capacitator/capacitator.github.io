/* Sasti Flight: the page itself. Wires the search box to the parser, the link builders and the card sums.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved. See /flights/LICENSE.txt

   What is saved, all of it in this browser only (localStorage):
     sf.home   airport you usually fly from
     sf.cards  names of the cards you ticked (never numbers)
     sf.extra  extra countries you added to the comparison table
     sf.found  prices you typed in for the current trip
     sf.pay    the currency you pay from

   The page address carries the search (?q=...) so a result can be bookmarked or shared: see js/share.js.
   Card names never go into the address. */
(function () {
  'use strict';
  var SF = window.SF;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    for (k in attrs || {}) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  function rupees(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  function niceDate(isoDate) {
    var p = SF.dates.parse(isoDate), d = new Date(p.y, p.m - 1, p.d);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  function placeLabel(code) { var a = SF.airport(code); return a ? a.city + ' (' + code + ')' : ''; }
  function readPlace(value) {
    var m = /\(([A-Za-z]{3})\)\s*$/.exec(value) || /^\s*([A-Za-z]{3})\s*$/.exec(value);
    if (m && SF.airport(m[1].toUpperCase())) return m[1].toUpperCase();
    return value.trim() ? SF.parse(value).to : null;
  }
  var todayIso = SF.dates.iso(SF.dates.ymd(new Date()));

  var EXAMPLES = ['kal delhi se mumbai 2 log', 'Bangalore to Taipei 15 Jan, return 22 Jan, 2 adults', 'परसों लखनऊ से दुबई एक तरफ', 'agle shukravar goa jana hai 5 din ke liye'];
  var LANG = { en: 'English', hinglish: 'Hinglish', hi: 'हिंदी' };
  var CABINS = { economy: 'Economy', premium: 'Premium economy', business: 'Business', first: 'First' };

  var trip = null;          // the current search, after any fixes in the form
  var parsed = null;        // what the parser made of the text
  var data = { offers: [], seller_extras: [], forex: [], cards_worth_knowing: [], checked: null };
  var rates = null;         // { USD: rupees per dollar, ... }
  var runs = [];            // trips already priced by hand, from data/runs.json
  var foundKey = null;      // which trip the prices in the box belong to
  var typedText = '';       // the search as it was typed
  var fixedByHand = false;  // true once the form below the search was corrected: the address then carries the trip itself
  var linkFound = null;     // { key, text }: prices that arrived in a link, kept apart from the ones typed here

  // ---------- reading the search ----------
  function runText(text) {
    parsed = SF.parse(text, { home: store('sf.home') || null });
    trip = { from: parsed.from, to: parsed.to, depart: parsed.depart, ret: parsed.ret, adults: parsed.adults, children: parsed.children,
      infants: parsed.infants, cabin: parsed.cabin };
    typedText = text; fixedByHand = false; syncAddress();
    fillForm(); render();
  }
  // Keep the page address in step with what is on screen, so a reload, a bookmark or a pasted link shows the same trip.
  function syncAddress() {
    var qs = SF.linkQuery({ text: fixedByHand ? '' : typedText, trip: trip, fare: +$('fare').value || null });
    try { history.replaceState(null, '', qs ? '?' + qs : location.pathname); } catch (e) {}
  }
  // A link that always means this exact trip (codes and full dates), with the fare and any prices typed in.
  function resultLink() {
    var text = $('found').value.trim(), run = runFor(tripKey());
    var typed = run && text === run.prices.join('\n') ? '' : readFound(text).length ? text : '';
    return location.href.split(/[?#]/)[0] + '?' + SF.linkQuery({ trip: trip, fare: +$('fare').value || null, prices: typed });
  }
  function tripSummary() {
    return placeLabel(trip.from) + ' to ' + placeLabel(trip.to) + ', ' + niceDate(trip.depart) + (trip.ret ? ' to ' + niceDate(trip.ret) : ', one way');
  }
  function fillForm() {
    $('fFrom').value = trip.from ? placeLabel(trip.from) : '';
    $('fTo').value = trip.to ? placeLabel(trip.to) : '';
    $('fDepart').value = trip.depart || ''; $('fRet').value = trip.ret || '';
    $('fAdults').value = trip.adults; $('fChildren').value = trip.children; $('fInfants').value = trip.infants;
    $('fCabin').value = trip.cabin;
  }
  function readForm() {
    trip.from = readPlace($('fFrom').value); trip.to = readPlace($('fTo').value);
    trip.depart = $('fDepart').value || null; trip.ret = $('fRet').value || null;
    trip.adults = +$('fAdults').value; trip.children = +$('fChildren').value; trip.infants = +$('fInfants').value;
    trip.cabin = $('fCabin').value;
    if (parsed) { parsed.assumedFrom = false; parsed.fuzzy = []; parsed.wantsReturn = false; }
    fixedByHand = true; syncAddress();
    render();
  }

  // ---------- drawing ----------
  function chip(label, value, cls) { return el('span', { 'class': 'chip ' + (cls || '') }, [label ? label + ' ' : '', el('b', { text: value })]); }
  function render() {
    $('got').hidden = false;
    var chips = clear($('gotChips')), warn = [], missing = [];
    if (parsed) chips.appendChild(chip('', LANG[parsed.lang], 'chip--lang'));
    if (trip.from) chips.appendChild(chip('from', placeLabel(trip.from), parsed && parsed.assumedFrom ? 'chip--guess' : '')); else missing.push('where you are flying from');
    if (trip.to) chips.appendChild(chip('to', placeLabel(trip.to))); else missing.push('where you are going');
    if (trip.depart) chips.appendChild(chip('going', niceDate(trip.depart))); else missing.push('the date');
    chips.appendChild(trip.ret ? chip('back', niceDate(trip.ret)) : chip('', 'one way'));
    var pax = trip.adults + (trip.adults === 1 ? ' adult' : ' adults') + (trip.children ? ', ' + trip.children + (trip.children === 1 ? ' child' : ' children') : '') +
      (trip.infants ? ', ' + trip.infants + (trip.infants === 1 ? ' infant' : ' infants') : '');
    chips.appendChild(chip('', pax));
    if (trip.cabin !== 'economy') chips.appendChild(chip('', CABINS[trip.cabin]));
    if (parsed && parsed.time) chips.appendChild(chip('time', parsed.time.label));

    if (parsed && parsed.assumedFrom) warn.push('You did not say where from, so I used your usual airport.');
    if (parsed) parsed.fuzzy.forEach(function (f) { warn.push('I read "' + f.typed + '" as ' + placeLabel(f.code) + '.'); });
    if (parsed && parsed.wantsReturn) warn.push('You asked for a return but gave no date for it. Add one below, or this is searched one way.');
    if (parsed && parsed.time) warn.push('Flight sites cannot be told a time through a link. Use their own time filter for ' + parsed.time.label + ' flights.');
    if (trip.depart && trip.depart < todayIso) { warn.push('That date has already passed.'); missing.push('a date that has not passed'); }
    if (trip.ret && trip.depart && trip.ret < trip.depart) { warn.push('The return is before the departure.'); missing.push('a return date after the departure'); }
    if (trip.infants > trip.adults) warn.push('Airlines allow one infant per adult.');
    if (missing.length) { warn.unshift('I still need ' + missing.join(' and ') + '.'); chips.appendChild(chip('', 'missing: ' + missing.length, 'chip--miss')); $('fixBox').open = true; }
    $('gotWarn').hidden = !warn.length; $('gotWarn').textContent = warn.join(' ');

    var ok = !missing.length;
    $('results').hidden = !ok;
    $('shareRow').hidden = !ok; $('copyMsg').textContent = '';
    if (!ok) return;
    renderLinks(); renderRegions(); renderOffers(); renderFx();
    loadFound(); renderVerdict();
  }

  var ANDROID = /Android/i.test(navigator.userAgent);
  function linkBtn(name, url, tag, pkg) {
    if (ANDROID && pkg) url = SF.androidIntent(url, pkg);
    return el('a', { 'class': 'btn', href: url, target: '_blank', rel: 'noopener noreferrer' }, [name, tag ? el('small', { text: tag }) : null]);
  }
  function renderLinks() {
    var india = { country: 'IN', cur: 'INR' };
    var s = clear($('sellers'));
    SF.SELLERS.forEach(function (x) { s.appendChild(linkBtn(x.id, x.url(trip), x.home ? 'home page' : x.app ? 'app' : '', x.home ? null : x.pkg)); });
    var m = clear($('meta'));
    Object.keys(SF.REGIONAL).forEach(function (k) { var u = SF.REGIONAL[k](trip, india); if (u) m.appendChild(linkBtn(SF.REGIONAL_NAMES[k], u, SF.APP_PKG[k] ? 'app' : '', SF.APP_PKG[k])); });
    var x = clear($('extra'));
    x.appendChild(linkBtn('Skiplagged', SF.skiplagged(trip), 'hidden city'));
    SF.AIRLINES.forEach(function (a) { x.appendChild(linkBtn(a.id, a.url, 'direct')); });
  }

  function renderRegions() {
    var extra = store('sf.extra') || [], regions = SF.regionsFor(trip, extra), keys = Object.keys(SF.REGIONAL);
    var t = clear($('regions'));
    t.appendChild(el('tr', null, [el('th', { text: 'Priced for' })].concat(keys.map(function (k) { return el('th', { text: SF.REGIONAL_NAMES[k] }); }))));
    regions.forEach(function (r) {
      t.appendChild(el('tr', null, [el('td', null, [r.name, el('div', { 'class': 'muted', text: 'in ' + r.cur })])].concat(keys.map(function (k) {
        var u = SF.REGIONAL[k](trip, r);
        return el('td', null, [u ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: 'open' }) : el('span', { 'class': 'muted', text: 'no site' })]);
      }))));
    });
    var sel = clear($('addRegion')), have = {};
    regions.forEach(function (r) { have[r.country] = 1; });
    sel.appendChild(el('option', { value: '', text: 'choose…' }));
    Object.keys(SF.COUNTRIES).sort(function (a, b) { return SF.COUNTRIES[a].name < SF.COUNTRIES[b].name ? -1 : 1; }).forEach(function (c) {
      if (!have[c]) sel.appendChild(el('option', { value: c, text: SF.COUNTRIES[c].name + ' (' + SF.COUNTRIES[c].cur + ')' }));
    });
  }

  // ---------- cards and offers ----------
  function cardId(c) { return c.bank + '|' + c.type + '|' + (c.name || ''); }
  function allCards() {
    var seen = {}, list = [];
    function add(c) { var id = cardId(c); if (!seen[id]) { seen[id] = 1; list.push(c); } }
    data.forex.forEach(function (f) { if (f.bank && f.card) add({ bank: f.bank, type: f.type || 'credit', name: f.card, markup: f.forex_markup_percent }); });
    data.offers.forEach(function (o) {
      var type = o.card_type === 'credit_emi' ? 'credit' : o.card_type;
      (type === 'any' ? ['credit', 'debit'] : [type]).forEach(function (t) { add({ bank: o.bank, type: t, name: '' }); });
      (o.card_names || []).forEach(function (n) { if (type !== 'any') add({ bank: o.bank, type: type, name: n }); });
    });
    return list.sort(function (a, b) { return (a.bank + a.name).localeCompare(b.bank + b.name); });
  }
  function heldCards() {
    var ids = store('sf.cards') || [], map = {};
    allCards().forEach(function (c) { map[cardId(c)] = c; });
    return ids.map(function (id) { return map[id]; }).filter(Boolean);
  }
  function renderCardList() {
    var box = clear($('cardList')), held = store('sf.cards') || [], filter = $('cardFilter').value.toLowerCase();
    allCards().forEach(function (c) {
      var id = cardId(c), label = c.name || ('Any ' + c.bank + ' ' + c.type + ' card');
      if (filter && (c.bank + ' ' + label).toLowerCase().indexOf(filter) < 0) return;
      box.appendChild(el('label', null, [
        el('input', { type: 'checkbox', checked: held.indexOf(id) >= 0 ? '' : null, onchange: function (ev) {
          var now = (store('sf.cards') || []).filter(function (x) { return x !== id; });
          if (ev.target.checked) now.push(id);
          store('sf.cards', now); cardSummary(); if (trip) { renderOffers(); renderFx(); renderVerdict(); }
        } }),
        el('span', null, [el('b', { text: label, style: 'color:var(--ink);font:400 14px var(--body)' }), ' ' + (c.name ? c.bank + ' ' + c.type : '')])
      ]));
    });
    if (!box.firstChild) box.appendChild(el('p', { 'class': 'muted', text: data.offers.length || data.forex.length ? 'No card matches that.' : 'The card list did not load.' }));
    cardSummary();
  }
  function cardSummary() {
    var n = heldCards().length;
    $('cardSummary').textContent = n ? 'My cards (' + n + ' ticked)' : 'My cards (none ticked yet, tap to choose)';
  }
  function offerText(o) {
    var d = o.discount_type === 'percent' ? o.discount_value + '% off' : rupees(o.discount_value) + ' off';
    if (o.discount_type === 'percent' && o.max_discount_inr) d += ', up to ' + rupees(o.max_discount_inr);
    return d;
  }
  function offerTable(rows, fare, showCard) {
    var t = el('table');
    t.appendChild(el('tr', null, ['Book on', showCard ? 'Card needed' : 'With', 'Offer', fare ? 'You save' : 'Most it can save', fare ? 'You pay' : '', 'Conditions'].filter(Boolean).map(function (h) { return el('th', { text: h }); })));
    rows.forEach(function (r, i) {
      var o = r.offer, seller = SF.SELLERS.filter(function (s) { return s.id === o.seller; })[0] || SF.AIRLINES.filter(function (a) { return a.id === o.seller; })[0];
      var url = seller ? (typeof seller.url === 'function' ? seller.url(trip) : seller.url) : null;
      var cond = [];
      if (o.min_booking_inr) cond.push('booking of ' + rupees(o.min_booking_inr) + ' or more');
      if (o.valid_days && o.valid_days.length) cond.push(o.valid_days.join(', ') + ' only' + (r.todayOk ? '' : ' (not today)'));
      if (o.card_type === 'credit_emi') cond.push('EMI only');
      if (o.instant_or_cashback === 'cashback') cond.push('comes back as cashback later');
      if (o.expires) cond.push('ends ' + niceDate(o.expires));
      if (o.notes) cond.push(o.notes);
      var card = o.bank + ' ' + (o.card_type === 'any' ? 'card' : o.card_type === 'credit_emi' ? 'credit card EMI' : o.card_type + ' card') + ((o.card_names || []).length ? ': ' + o.card_names.join(', ') : '');
      var cells = [
        el('td', null, [url ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: o.seller }) : o.seller]),
        el('td', { text: card }),
        el('td', null, [offerText(o), o.coupon_code ? ' ' : null, o.coupon_code ? el('span', { 'class': 'code', text: o.coupon_code }) : null]),
        el('td', { 'class': 'num', text: fare ? (r.saving ? rupees(r.saving) : 'nothing') : rupees(o.max_discount_inr || (o.discount_type === 'flat' ? o.discount_value : 0)) })
      ];
      if (fare) cells.push(el('td', { 'class': 'num', text: rupees(fare - (r.saving || 0)) }));
      cells.push(el('td', null, [cond.join('. ') + (cond.length ? '. ' : ''),
        el('span', { 'class': 'muted' }, [el('a', { href: o.source_url, target: '_blank', rel: 'noopener noreferrer', text: 'seller\'s page' }), ', checked ' + niceDate(o.checked || data.checked || todayIso)])]));
      t.appendChild(el('tr', { 'class': i === 0 && !showCard && r.saving ? 'best' : null }, cells));
    });
    return el('div', { 'class': 'scroll' }, [t]);
  }
  function renderOffers() {
    var fare = +$('fare').value || null, held = heldCards();
    var intl = SF.airport(trip.from).country !== 'IN' || SF.airport(trip.to).country !== 'IN';
    var r = SF.rankOffers(data.offers, held, { fare: fare, intl: intl, today: todayIso });
    var mine = clear($('offersMine')), other = clear($('offersOther')), ex = clear($('sellerExtras'));

    var newest = data.offers.reduce(function (m, o) { return o.checked && o.checked > m ? o.checked : m; }, data.checked || '');
    var age = newest ? Math.round((Date.parse(todayIso) - Date.parse(newest)) / 86400000) : null;
    $('offersStale').hidden = !(age !== null && age > 21);
    $('offersStale').textContent = 'These offers were last checked ' + age + ' days ago. Card offers usually change every month, so confirm on the seller\'s page.';

    if (!data.offers.length) { mine.appendChild(el('p', { 'class': 'muted', text: 'The offer list did not load. The search links above still work.' })); return; }
    mine.appendChild(el('h3', { text: (intl ? 'International' : 'Domestic') + ' flight offers on the cards you hold' }));
    if (!held.length) mine.appendChild(el('p', { 'class': 'muted', text: 'Tick your cards above to see these.' }));
    else if (!r.mine.length) mine.appendChild(el('p', { 'class': 'muted', text: 'Nothing running on your cards for this kind of flight right now.' }));
    else {
      // one row per slab in the data, so with a fare drop the slabs that give nothing
      var useful = fare ? r.mine.filter(function (x) { return x.saving > 0; }) : r.mine;
      if (!useful.length) mine.appendChild(el('p', { 'class': 'muted', text: 'Your cards have offers, but none applies to a booking of ' + rupees(fare) + '.' }));
      else mine.appendChild(offerTable(useful.slice(0, 12), fare, false));
    }

    if (r.others.length) {
      other.appendChild(el('h3', { text: 'Offers on cards you have not ticked' }));
      other.appendChild(el('p', { 'class': 'note', text: 'If a family member holds one of these, book on their card. If one keeps showing up at the top, that is the card to think about getting.' }));
      other.appendChild(offerTable((fare ? r.others.filter(function (x) { return x.saving > 0; }) : r.others).slice(0, 8), fare, true));
    }
    if (data.cards_worth_knowing.length) {
      ex.appendChild(el('h3', { text: 'Cards built for flights' }));
      var ul2 = el('ul', { 'class': 'tips' });
      data.cards_worth_knowing.forEach(function (c) {
        ul2.appendChild(el('li', null, [el('b', { text: c.card + ': ' }), c.fact + ' ', el('a', { href: c.source_url, target: '_blank', rel: 'noopener noreferrer', text: 'source' })]));
      });
      ex.appendChild(ul2);
    }
    if (data.seller_extras.length) {
      ex.appendChild(el('h3', { text: 'No card needed' }));
      var ul = el('ul', { 'class': 'tips' });
      data.seller_extras.forEach(function (s) {
        ul.appendChild(el('li', null, [el('b', { text: s.seller + ': ' }), s.description + ' ', el('a', { href: s.source_url, target: '_blank', rel: 'noopener noreferrer', text: 'source' })]));
      });
      ex.appendChild(ul);
    }
  }

  // ---------- foreign price calculator ----------
  function renderFx() {
    var sel = $('fxCard'), keep = sel.value, held = heldCards();
    clear(sel).appendChild(el('option', { value: '', text: 'a card not listed (type the markup)' }));
    held.concat(allCards().filter(function (c) { return c.name && c.markup !== null && c.markup !== undefined && held.indexOf(c) < 0; })).forEach(function (c) {
      if (c.markup === null || c.markup === undefined) return;
      sel.appendChild(el('option', { value: c.markup, text: (c.name || c.bank + ' ' + c.type) + ' (' + c.markup + '%)' }));
    });
    sel.value = keep;
    var cur = $('fxCur');
    if (!cur.options.length) {
      var seen = {}, list = [];
      Object.keys(SF.COUNTRIES).forEach(function (c) { var k = SF.COUNTRIES[c].cur; if (k !== 'INR' && !seen[k]) { seen[k] = 1; list.push(k); } });
      list.sort().forEach(function (k) { cur.appendChild(el('option', { value: k, text: k })); });
      cur.value = 'USD';
    }
    var dest = (SF.COUNTRIES[SF.airport(trip.to).country] || {}).cur, orig = (SF.COUNTRIES[SF.airport(trip.from).country] || {}).cur;
    if (!cur.dataset.touched) cur.value = dest && dest !== 'INR' ? dest : orig && orig !== 'INR' ? orig : 'USD';
    setRate(); fxSum();
  }
  function setRate() {
    var k = $('fxCur').value;
    if (rates && rates[k]) { $('fxRate').value = rates[k] >= 1 ? rates[k].toFixed(2) : rates[k].toFixed(4); }
    else if (!$('fxRate').dataset.touched) $('fxRate').value = '';
  }
  function fxSum() {
    var amt = +$('fxAmount').value, rate = +$('fxRate').value, mk = +$('fxMarkup').value, inr = +$('fxInr').value, out = $('fxOut');
    if (!amt || !rate) { out.textContent = amt && !rate ? 'No live rate for ' + $('fxCur').value + '. Type what 1 ' + $('fxCur').value + ' costs in rupees.' : ''; return; }
    var cost = SF.inrCost(amt, rate, mk), text = amt + ' ' + $('fxCur').value + ' will cost you about ' + rupees(cost) + ' on this card (' + rupees(amt * rate) + ' plus ' + rupees(cost - amt * rate) + ' markup and GST).';
    if (inr) text += cost < inr ? ' That is ' + rupees(inr - cost) + ' cheaper than the rupee price. Worth it, if the fare rules are the same.' :
      cost > inr ? ' That is ' + rupees(cost - inr) + ' more than the rupee price. Pay in rupees.' : ' Same as the rupee price. Pay in rupees, it is simpler to refund.';
    out.textContent = text;
  }

  // ---------- the verdict: rank every price that was found ----------
  // One price per line:  site | country | currency | price | note
  function readFound(text) {
    var rows = [];
    String(text || '').split(/\n/).forEach(function (line) {
      var p = line.split('|').map(function (x) { return x.trim(); });
      if (p.length < 4) return;
      var price = parseFloat(p[3].replace(/[^0-9.]/g, '')), cur = p[2].toUpperCase();
      if (!price || !/^[A-Z]{3}$/.test(cur)) return;
      rows.push({ site: p[0], country: p[1], cur: cur, price: price, note: p[4] || '' });
    });
    return rows;
  }
  function money(n, cur) { return cur === 'INR' ? rupees(n) : cur + ' ' + Math.round(n).toLocaleString('en-IN'); }
  function tripKey() { return [trip.from, trip.to, trip.depart, trip.ret || ''].join('-'); }
  function runFor(key) { return runs.filter(function (r) { return [r.from, r.to, r.depart, r.ret || ''].join('-') === key; })[0]; }
  // prices belong to one trip: bring back the ones saved for it, or a checked run for the same dates
  function loadFound() {
    var key = tripKey();
    if (foundKey === key) return;
    foundKey = key;
    var saved = store('sf.found'), run = runFor(key);
    $('found').value = linkFound && linkFound.key === key ? linkFound.text :
      saved && saved.key === key && saved.text ? saved.text : run ? run.prices.join('\n') : '';
  }
  function renderVerdict() {
    var text = $('found').value, rows = readFound(text), out = clear($('foundOut')), v = clear($('verdict')), pts = clear($('verdictPoints'));
    var run = trip ? runFor(tripKey()) : null, note = clear($('runNote'));
    if (run && text.trim() !== run.prices.join('\n')) run = null;
    note.hidden = true;
    if (!trip) return;
    // Prices that came in a link are shown with a warning and are not saved until somebody edits them.
    var viaLink = !!(linkFound && linkFound.key === tripKey() && text.trim() === linkFound.text);
    if (linkFound && linkFound.key === tripKey() && !viaLink) linkFound = null;
    if (!viaLink) store('sf.found', { key: tripKey(), text: run ? '' : text });
    $('linkNote').hidden = !(viaLink && rows.length);
    $('answerEmpty').hidden = !!rows.length;
    $('foundBox').open = !rows.length;
    if (!rows.length) return;
    var held = heldCards(), markup = +$('fxMarkup').value || 0, missing = {}, payCur = $('payCur').value || 'INR';
    var intl = SF.airport(trip.from).country !== 'IN' || SF.airport(trip.to).country !== 'IN';
    rows.forEach(function (r) {
      var rate = r.cur === 'INR' ? 1 : rates && rates[r.cur];
      if (!rate) { missing[r.cur] = 1; return; }
      r.sticker = r.price * rate;
      // no fee when the price is in the currency you pay from. An Indian card adds GST on its markup, others do not.
      r.pay = r.cur === payCur ? r.sticker : payCur === 'INR' ? SF.inrCost(r.price, rate, markup) : r.sticker * (1 + markup / 100);
      r.withCard = r.pay;
      // card offers only exist on the Indian booking sites, and only on rupee prices
      var seller = SF.SELLERS.concat(SF.AIRLINES).filter(function (s) { return s.id.toLowerCase() === r.site.toLowerCase(); })[0];
      if (seller && r.cur === 'INR' && held.length) {
        var best = SF.rankOffers(data.offers.filter(function (o) { return o.seller === seller.id; }), held, { fare: r.price, intl: intl, today: todayIso }).mine[0];
        if (best && best.saving > 0) { r.withCard = r.pay - best.saving; r.offer = best; }
      }
    });
    var ok = rows.filter(function (r) { return r.pay; }).sort(function (a, b) { return a.withCard - b.withCard; });
    if (!ok.length) { v.textContent = 'No rupee rate for ' + Object.keys(missing).join(', ') + '. Type it in step 4 and press Rank again.'; return; }

    function table(list, title) {
      var t = el('table');
      var heads = ['#', 'Where', 'Price shown', 'You pay, no offer'];
      if (held.length) heads.push('You pay, best card');
      t.appendChild(el('tr', null, heads.map(function (h) { return el('th', { text: h }); })));
      list.forEach(function (r, i) {
        var fee = r.pay - r.sticker;
        t.appendChild(el('tr', { 'class': i === 0 ? 'best' : null }, [
          el('td', { 'class': 'rank', text: String(i + 1) }),
          el('td', null, [el('b', { text: r.site + ', ' + r.country }), r.note ? el('div', { 'class': 'muted', text: r.note }) : null]),
          el('td', { 'class': 'num' }, [money(r.price, r.cur), r.cur === 'INR' ? null : el('div', { 'class': 'muted', text: 'about ' + rupees(r.sticker) })]),
          el('td', { 'class': 'num' }, [rupees(r.pay), fee > 0.5 ? el('div', { 'class': 'muted', text: 'incl. ' + rupees(fee) + ' forex fee' }) : null]),
          held.length ? el('td', { 'class': 'num' }, [rupees(r.withCard), r.offer ? el('div', { 'class': 'muted', text: '-' + rupees(r.offer.saving) + ' ' + r.offer.offer.bank + (r.offer.offer.card_type === 'credit_emi' ? ' EMI' : '') + (r.offer.offer.coupon_code ? ' ' + r.offer.offer.coupon_code : '') + (r.offer.todayOk ? '' : ' (not today)') }) : null]) : null
        ]));
      });
      out.appendChild(el('h3', { text: title }));
      out.appendChild(el('div', { 'class': 'scroll' }, [t]));
    }

    // the headline: one price, where, and what it really costs
    var top = ok[0], noCard = ok.slice().sort(function (a, b) { return a.pay - b.pay; })[0];
    v.appendChild(el('span', { 'class': 'verdict__label', text: 'Cheapest found' }));
    v.appendChild(el('b', { 'class': 'verdict__price', text: money(top.price, top.cur) + (top.cur === 'INR' ? '' : '  ·  about ' + rupees(top.sticker)) }));
    v.appendChild(el('span', { 'class': 'verdict__where', text: top.site + ', priced for ' + top.country + (top.note ? '. ' + top.note : '') }));
    function point(t) { pts.appendChild(el('li', { text: t })); }
    if (top.pay - top.sticker > 0.5) point('Paid from a ' + (payCur === 'INR' ? 'rupee card' : payCur + ' account') + ' this comes to ' + rupees(top.pay) + ' once the forex fee is added.');
    if (top.offer) point('With your ' + top.offer.offer.bank + ' card it drops to ' + rupees(top.withCard) + ' (' + rupees(top.pay) + ' without).');
    if (noCard !== top) point('Without any card offer the cheapest is ' + noCard.site + ' (' + noCard.country + ') at ' + rupees(noCard.pay) + '.');
    // same site, different country: is it cheaper to buy from Taiwan, the US or India?
    var bySite = {};
    ok.forEach(function (r) { (bySite[r.site] = bySite[r.site] || {}); if (!bySite[r.site][r.country] || r.pay < bySite[r.site][r.country].pay) bySite[r.site][r.country] = r; });
    Object.keys(bySite).forEach(function (site) {
      var c = Object.keys(bySite[site]).map(function (k) { return bySite[site][k]; }).sort(function (a, b) { return a.pay - b.pay; });
      if (c.length < 2) return;
      point(site + ' is cheapest priced for ' + c[0].country + ' at ' + rupees(c[0].pay) + '. ' +
        c.slice(1).map(function (x) { return x.country + ' is ' + rupees(x.pay - c[0].pay) + ' more'; }).join(', ') + '.');
    });
    if (Object.keys(missing).length) point('Left out, no rupee rate: ' + Object.keys(missing).join(', ') + '.');
    if (!held.length) point('No card offers are counted. Tick your cards in step 3 to see them applied.');

    table(ok.slice(0, 5), ok.length > 5 ? 'Best 5 of ' + ok.length : 'All ' + ok.length + ', cheapest first');
    if (ok.length > 5) {
      var all = el('details', null, [el('summary', { text: 'All ' + ok.length + ' prices' })]);
      out.appendChild(all); var keep = out; out = all; table(ok, 'Cheapest first'); out = keep;
    }
    if (run) {
      note.hidden = false;
      note.appendChild(el('p', null, [el('b', { text: 'Checked by hand on ' + niceDate(run.checked) + '. ' }), 'Fares move every day, so open the site and confirm before you pay.']));
      if (run.pick) note.appendChild(el('p', { text: run.pick }));
      if (run.unchecked && run.unchecked.length) {
        note.appendChild(el('p', { text: 'Not checked:' }));
        note.appendChild(el('ul', { 'class': 'tips' }, run.unchecked.map(function (x) { return el('li', { text: x }); })));
      }
    }
  }
  function renderRuns() {
    var box = clear($('runChips'));
    $('runs').hidden = !runs.length;
    runs.forEach(function (r) {
      box.appendChild(el('button', { 'class': 'chip', type: 'button', text: r.title, onclick: function () { $('q').value = r.q; foundKey = null; runText(r.q); $('verdictBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); } }));
    });
  }

  // ---------- start ----------
  function fillSelect(id, from, to) { for (var i = from; i <= to; i++) $(id).appendChild(el('option', { value: i, text: String(i) })); }
  fillSelect('fAdults', 1, 9); fillSelect('fChildren', 0, 6); fillSelect('fInfants', 0, 4);
  SF.AIRPORTS.forEach(function (a) { $('places').appendChild(el('option', { value: a[1] + ' (' + a[0] + ')' })); });
  EXAMPLES.forEach(function (x) {
    $('examples').appendChild(el('button', { 'class': 'chip', type: 'button', text: x, lang: /[ऀ-ॿ]/.test(x) ? 'hi' : null, onclick: function () { $('q').value = x; runText(x); } }));
  });
  $('fHome').value = store('sf.home') ? placeLabel(store('sf.home')) : '';

  $('ask').addEventListener('submit', function (ev) { ev.preventDefault(); if ($('q').value.trim()) runText($('q').value); });
  ['fFrom', 'fTo', 'fDepart', 'fRet', 'fAdults', 'fChildren', 'fInfants', 'fCabin'].forEach(function (id) { $(id).addEventListener('change', function () { if (trip) readForm(); }); });
  $('fHome').addEventListener('change', function () {
    var code = readPlace($('fHome').value);
    store('sf.home', code); $('fHome').value = code ? placeLabel(code) : '';
    if (trip && !trip.from && code) { trip.from = code; fillForm(); render(); }
  });
  $('addRegion').addEventListener('change', function () {
    if (!this.value) return;
    var extra = store('sf.extra') || []; extra.push(this.value); store('sf.extra', extra.slice(-6)); renderRegions();
  });
  $('cardFilter').addEventListener('input', renderCardList);
  ['INR'].concat(Object.keys(SF.COUNTRIES).map(function (c) { return SF.COUNTRIES[c].cur; }).filter(function (k, i, a) { return k !== 'INR' && a.indexOf(k) === i; }).sort()).forEach(function (k) {
    $('payCur').appendChild(el('option', { value: k, text: k === 'INR' ? 'Indian rupees' : k }));
  });
  $('payCur').value = store('sf.pay') || 'INR';
  $('payCur').addEventListener('change', function () { store('sf.pay', this.value); renderVerdict(); });
  $('foundGo').addEventListener('click', renderVerdict);
  $('foundClear').addEventListener('click', function () { $('found').value = ''; renderVerdict(); });
  $('fxMarkup').addEventListener('input', renderVerdict);
  $('fare').addEventListener('input', function () { if (trip) renderOffers(); });
  ['fxAmount', 'fxRate', 'fxMarkup', 'fxInr'].forEach(function (id) { $(id).addEventListener('input', fxSum); });
  $('fxRate').addEventListener('input', function () { this.dataset.touched = '1'; });
  $('fxCur').addEventListener('change', function () { this.dataset.touched = '1'; setRate(); fxSum(); });
  $('fxCard').addEventListener('change', function () { if (this.value !== '') $('fxMarkup').value = this.value; fxSum(); });

  fetch('data/offers.json').then(function (r) { return r.json(); }).then(function (j) {
    ['offers', 'seller_extras', 'forex', 'cards_worth_knowing'].forEach(function (k) { if (Array.isArray(j[k])) data[k] = j[k]; });
    data.checked = j.checked || null;
  }).catch(function () {}).then(function () { renderCardList(); if (trip && !$('results').hidden) { renderOffers(); renderFx(); } });

  // Exchange rates: European Central Bank daily rates through the open Frankfurter service. No key, nothing about you is sent.
  fetch('https://api.frankfurter.dev/v1/latest?base=INR').then(function (r) { return r.json(); }).then(function (j) {
    rates = rates || {};
    Object.keys(j.rates || {}).forEach(function (k) { rates[k] = 1 / j.rates[k]; });
    $('fxSource').textContent = 'Rates: European Central Bank, ' + j.date + ', through frankfurter.dev. Your bank\'s rate on the day will differ a little. Currencies the ECB does not publish (Taiwan dollar and others) come from open.er-api.com.';
    if (trip && !$('results').hidden) { setRate(); fxSum(); renderVerdict(); }
  }).catch(function () { $('fxSource').textContent = 'Live rates did not load. Type the rate yourself.'; });

  // The ECB does not publish every currency (Taiwan dollar, for one). Fill the gaps from the open ExchangeRate-API feed.
  fetch('https://open.er-api.com/v6/latest/INR').then(function (r) { return r.json(); }).then(function (j) {
    rates = rates || {};
    Object.keys(j.rates || {}).forEach(function (k) { if (!rates[k] && j.rates[k]) rates[k] = 1 / j.rates[k]; });
    if (trip && !$('results').hidden) { setRate(); fxSum(); renderVerdict(); }
  }).catch(function () {});

  fetch('data/runs.json').then(function (r) { return r.json(); }).then(function (j) {
    runs = Array.isArray(j.runs) ? j.runs : [];
    renderRuns();
    if (trip && !$('results').hidden) { foundKey = null; loadFound(); renderVerdict(); }
  }).catch(function () {});

  // ---------- links in and out ----------
  // A link can carry the search as ?q=..., as named parts (?from=DEL&to=BOM&depart=...), or the old way after a #.
  function fromLink(search, hash) {
    var link = SF.readLink(search, hash, { home: store('sf.home') || null });
    if (!link) return false;
    parsed = link.parsed; trip = link.trip;
    typedText = link.text; fixedByHand = !link.text;
    $('q').value = link.text || SF.tripLine(trip);
    if (link.fare) $('fare').value = link.fare;
    if (link.prices && trip.from && trip.to && trip.depart) { linkFound = { key: tripKey(), text: link.prices }; foundKey = null; }
    fillForm(); render();
    return true;
  }
  function copyText(text, done) {
    function byHand() {
      var ta = el('textarea', { readonly: '', 'aria-hidden': 'true', style: 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0' });
      ta.value = text; document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, byHand);
    else byHand();
  }
  $('copyLink').addEventListener('click', function () {
    var link = resultLink(), msg = clear($('copyMsg'));
    copyText(link, function (ok) {
      if (ok) { msg.textContent = 'Copied. It opens this exact trip for anyone.'; return; }
      // no clipboard here (some in-app browsers): show the link so it can be copied by hand
      msg.appendChild(document.createTextNode('Copy this: '));
      msg.appendChild(el('a', { href: link, text: link }));
    });
  });
  if (navigator.share) {
    $('shareLink').hidden = false;
    $('shareLink').addEventListener('click', function () {
      navigator.share({ title: 'Sasti Flight', text: tripSummary(), url: resultLink() }).catch(function () {});
    });
  }
  $('fare').addEventListener('change', function () { if (trip) syncAddress(); });

  window.addEventListener('hashchange', function () {
    if (/[#&]q=/.test(location.hash) && fromLink('', location.hash)) syncAddress();
  });
  // an old-style link (search after the #) is rewritten to the ?q= form once it has been read
  if (fromLink(location.search, location.hash) && !location.search) syncAddress();
})();
