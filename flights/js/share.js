/* Sasti Flight: this page's own link.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved. See /flights/LICENSE.txt

   Reads a trip out of the page address and writes one back, so a result can be bookmarked,
   shared, or opened ready-filled by somebody else (a friend, or an AI assistant).

     /flights/?q=delhi to mumbai 25 dec 2 adults           free text, anything the parser reads
     /flights/?from=DEL&to=BOM&depart=2026-12-25&adults=2   named parts; these win over the text
     extras, both optional:   &fare=18500   rupee fare for the card-offer table in step 3
                              &p=...        prices somebody typed in, one per line
     Old links that carried the search after a # (/flights/#q=...) still work.

   Card names are never put in a link. No DOM in this file, so tools/flights-test.sh can test it. */
(function (root) {
  'use strict';
  var SF = root.SF = root.SF || {};
  var CABIN_WORDS = { premium: 'premium economy', business: 'business', first: 'first class' };
  var CABIN_IN = { economy: 'economy', premium: 'premium', 'premium economy': 'premium', premiumeconomy: 'premium',
    premium_economy: 'premium', business: 'business', first: 'first', 'first class': 'first' };

  function dec(s) { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } }
  function enc(s) {       // spaces as +, and the harmless marks left readable
    return encodeURIComponent(s).replace(/%20/g, '+').replace(/%2C/gi, ',').replace(/%2F/gi, '/').replace(/%3A/gi, ':');
  }

  // "?a=1&b=two+words" or "#a=1"  ->  { a: '1', b: 'two words' }. The first value of a repeated name wins. Never throws.
  SF.readQuery = function (str) {
    var out = Object.create(null);
    String(str || '').replace(/^[?#]/, '').split('&').forEach(function (pair) {
      if (!pair) return;
      var i = pair.indexOf('='), k = dec(i < 0 ? pair : pair.slice(0, i)).toLowerCase(), v = i < 0 ? '' : dec(pair.slice(i + 1));
      if (k && out[k] === undefined) out[k] = v;
    });
    return out;
  };

  /* The trip as one plain line that SF.parse reads back as exactly the same trip:
     airport codes and full dates, never "tomorrow". Empty string until from, to and the date are known. */
  SF.tripLine = function (t) {
    if (!t || !t.from || !t.to || !t.depart) return '';
    var a = t.adults || 1, s = t.from + ' to ' + t.to + ' ' + t.depart + (t.ret ? ' return ' + t.ret : ' one way');
    s += ' ' + a + (a === 1 ? ' adult' : ' adults');
    if (t.children) s += ' ' + t.children + (t.children === 1 ? ' child' : ' children');
    if (t.infants) s += ' ' + t.infants + (t.infants === 1 ? ' infant' : ' infants');
    if (CABIN_WORDS[t.cabin]) s += ' ' + CABIN_WORDS[t.cabin];
    return s;
  };

  function place(v) {       // "DEL", "del", "Delhi (DEL)", "dilli", "दिल्ली"  ->  'DEL'
    v = String(v || '').trim();
    if (!v) return null;
    var m = /^([A-Za-z]{3})$/.exec(v) || /\(([A-Za-z]{3})\)$/.exec(v);
    if (m && SF.airport(m[1].toUpperCase())) return m[1].toUpperCase();
    var p = SF.parse(v);
    return p.to || p.from || null;
  }
  function day(v, opts) {   // "2026-12-25" or anything the parser reads as a date ("25 dec")
    v = String(v || '').trim();
    if (!v) return null;
    var p = SF.parse(v, { today: opts.today });
    return p.depart || p.ret || null;
  }
  function count(v, min, max) {
    if (!/^\d{1,2}$/.test(String(v === undefined ? '' : v).trim())) return null;
    var n = +v;
    return n >= min && n <= max ? n : null;
  }

  /* Works out what a link is asking for.
       search, hash   location.search and location.hash
       opts           { today, home } exactly as for SF.parse
     Returns null when the link names no trip, otherwise
       { text, parsed, trip, fare, prices }
     text is the free text (may be ''), parsed is SF.parse's answer for it (null when there was no text),
     trip is ready for the link builders once from, to and depart are all set. */
  SF.readLink = function (search, hash, opts) {
    opts = opts || {};
    var a = SF.readQuery(search), h = SF.readQuery(hash), k;
    for (k in h) if (a[k] === undefined) a[k] = h[k];
    var text = String(a.q || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    var p = SF.parse(text, { today: opts.today, home: opts.home || null });
    var trip = { from: p.from, to: p.to, depart: p.depart, ret: p.ret, adults: p.adults, children: p.children, infants: p.infants, cabin: p.cabin };
    var named = false;
    function set(key, val) { if (val !== null && val !== undefined) { trip[key] = val; named = true; } }
    set('from', place(a.from)); set('to', place(a.to));
    set('depart', day(a.depart || a.date, opts)); set('ret', day(a['return'] || a.ret, opts));
    set('adults', count(a.adults, 1, 9)); set('children', count(a.children, 0, 6)); set('infants', count(a.infants, 0, 4));
    var cabin = String(a.cabin || '').toLowerCase().trim();
    if (Object.prototype.hasOwnProperty.call(CABIN_IN, cabin)) set('cabin', CABIN_IN[cabin]);
    if (!text && !named) return null;
    if (named) {
      if (trip.from && trip.from === trip.to) trip.to = null;
      if (trip.from !== p.from) p.assumedFrom = false;
      p.fuzzy = p.fuzzy.filter(function (f) { return f.code === trip.from || f.code === trip.to; });
      p.wantsReturn = p.wantsReturn && !trip.ret;
    }
    var fare = parseFloat(a.fare), prices = String(a.p || '').slice(0, 4000).trim();
    return { text: text, parsed: text ? p : null, trip: trip,
      fare: fare > 0 && fare < 1e8 ? Math.round(fare) : null, prices: prices || null };
  };

  /* The part after the ? for a link to this page.
       { text: 'kal delhi se mumbai' }            the words as typed (read again on the day the link is opened)
       { trip: {...} }                            the trip itself, as SF.tripLine writes it: always means the same trip
     plus optional fare (rupees) and prices (the lines from "Add or change the prices").
     A trip that is still missing something is sent as named parts, so nothing typed is lost. */
  SF.linkQuery = function (s) {
    s = s || {};
    var out = [], t = s.trip, line = s.text ? String(s.text).replace(/\s+/g, ' ').trim() : SF.tripLine(t);
    if (line) out.push('q=' + enc(line));
    else if (t) {
      if (t.from) out.push('from=' + t.from);
      if (t.to) out.push('to=' + t.to);
      if (t.depart) out.push('depart=' + t.depart);
      if (t.ret) out.push('return=' + t.ret);
      if (out.length) {
        if (t.adults > 1) out.push('adults=' + t.adults);
        if (t.children) out.push('children=' + t.children);
        if (t.infants) out.push('infants=' + t.infants);
        if (t.cabin && t.cabin !== 'economy') out.push('cabin=' + t.cabin);
      }
    }
    if (!out.length) return '';
    if (s.fare > 0) out.push('fare=' + Math.round(s.fare));
    if (s.prices) out.push('p=' + enc(String(s.prices)));
    return out.join('&');
  };
})(typeof window !== 'undefined' ? window : this);
