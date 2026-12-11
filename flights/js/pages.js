/* Sasti Flight, the two data pages (card-offers/ and forex-markup/).
   Copyright (c) 2026 Sufal Chhabra. All rights reserved. See /flights/LICENSE.txt

   Both pages are written by tools/build_flights_pages.py and read the same with JavaScript off. This file only adds:

   card-offers/    a filter over the rows already in the page, and a grey-out for offers whose end date has passed
                   since the page was built.            ?bank=hdfc&scope=international&emi=no
   forex-markup/   a calculator that runs SF.inrCost from cards.js, the same sum the main page uses.
                                                        ?amount=408&cur=USD&rate=92.42&markup=3.5&inr=41723

   The address follows what is on screen, so a filtered list or a worked sum can be bookmarked or shared.
   Nothing you type is sent anywhere. The calculator reads the same two public exchange-rate feeds the main page reads. */
(function (root) {
  'use strict';
  var SF = root.SF = root.SF || {};

  // ---------- pure helpers (also used by tools/flights-test.js) ----------
  SF.pages = {
    // "?bank=HDFC+Bank&scope=International" -> { bank: 'hdfc bank', scope: 'international', emi: '' }
    readFilter: function (q) {
      var scope = String(q.scope || '').toLowerCase(), emi = String(q.emi == null ? '' : q.emi).toLowerCase();
      return {
        bank: String(q.bank || q.q || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60),
        scope: scope === 'domestic' || scope === 'international' ? scope : '',
        emi: /^(1|yes|only|true)$/.test(emi) ? '1' : /^(0|no|false)$/.test(emi) ? '0' : ''
      };
    },
    // does a row of the offers table pass the filter?  row = { find, scope, emi }
    matches: function (row, f) {
      var words = f.bank ? f.bank.split(' ') : [], i;
      for (i = 0; i < words.length; i++) if (row.find.indexOf(words[i]) < 0) return false;
      if (f.scope && row.scope !== f.scope && row.scope !== 'both') return false;
      if (f.emi !== '' && row.emi !== f.emi) return false;
      return true;
    },
    filterQuery: function (f) {
      return query([['bank', f.bank], ['scope', f.scope], ['emi', f.emi === '1' ? 'only' : f.emi === '0' ? 'no' : '']]);
    },
    // "?amount=408&cur=usd&rate=92.42&markup=3.5&inr=41723" -> numbers, or null where a part is missing or not a sane number
    readCalc: function (q) {
      function num(v, max) { var n = parseFloat(v); return isFinite(n) && n >= 0 && n <= max ? n : null; }
      return {
        amount: num(q.amount, 1e9), cur: /^[A-Za-z]{3}$/.test(q.cur || '') ? q.cur.toUpperCase() : null,
        rate: num(q.rate, 1e6) || null, markup: num(q.markup, 10), inr: num(q.inr, 1e9) || null
      };
    },
    calcQuery: function (c) {
      if (!c.amount) return '';
      return query([['amount', c.amount], ['cur', c.cur], ['rate', c.rate || ''], ['markup', c.markup], ['inr', c.inr || '']]);   // no rate=0 while the rate is still loading
    },
    // the sentence under the calculator. Same wording as step 4 of the main page.
    calcText: function (c) {
      if (!c.amount) return '';
      if (!c.rate) return 'No rate for ' + c.cur + ' yet. Type what 1 ' + c.cur + ' costs in rupees.';
      var cost = SF.inrCost(c.amount, c.rate, c.markup || 0), base = c.amount * c.rate;
      var text = c.amount + ' ' + c.cur + ' will cost you about ' + rupees(cost) + ' on this card (' + rupees(base) + ' plus ' + rupees(cost - base) + ' markup and GST).';
      if (c.inr) text += cost < c.inr ? ' That is ' + rupees(c.inr - cost) + ' cheaper than the rupee price.' :
        cost > c.inr ? ' That is ' + rupees(cost - c.inr) + ' more than the rupee price. Pay in rupees.' : ' Same as the rupee price. Pay in rupees, it is simpler to refund.';
      return text;
    }
  };
  function rupees(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  function query(pairs) {
    return pairs.filter(function (p) { return p[1] !== '' && p[1] !== null && p[1] !== undefined; })
      .map(function (p) { return p[0] + '=' + encodeURIComponent(p[1]).replace(/%20/g, '+'); }).join('&');
  }

  if (typeof document === 'undefined') return;          // loaded by the tests: the helpers above are all they need

  // ---------- the page ----------
  function $(id) { return document.getElementById(id); }
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function params() {
    var out = Object.create(null);
    location.search.replace(/^\?/, '').split('&').forEach(function (part) {
      if (!part) return;
      var i = part.indexOf('='), k = i < 0 ? part : part.slice(0, i), v = i < 0 ? '' : part.slice(i + 1);
      try { k = decodeURIComponent(k.replace(/\+/g, ' ')).toLowerCase(); v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { return; }
      if (!(k in out)) out[k] = v.trim().slice(0, 80);
    });
    return out;
  }
  function here() { return location.href.split(/[?#]/)[0]; }
  function setAddress(qs, hash) {
    try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + (hash || '')); } catch (e) {}
  }
  function copy(text, msg, okText) {
    function done(ok) {
      msg.textContent = ok ? okText : 'Copy this: ';
      if (!ok) { var a = document.createElement('a'); a.href = text; a.textContent = text; msg.appendChild(a); }
    }
    function byHand() {
      var ta = document.createElement('textarea'), ok = false;
      ta.setAttribute('readonly', ''); ta.setAttribute('aria-hidden', 'true'); ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, byHand);
    else byHand();
  }
  function today() {
    var d = new Date(), m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  // ---------- card-offers/: grey out what has ended, filter the rows ----------
  var filter = $('filter');
  if (filter) {
    var rows = all('#offers tr[data-find]'), now = today(), ended = 0;
    all('tr[data-expires]').forEach(function (tr) {
      var d = tr.getAttribute('data-expires');
      if (d && d < now) { tr.className = (tr.className ? tr.className + ' ' : '') + 'ended'; if (tr.hasAttribute('data-find')) ended++; }
    });
    if (ended && $('endedNote')) {
      $('endedNote').hidden = false;
      $('endedNote').textContent = ended + (ended === 1 ? ' offer on this page has' : ' offers on this page have') +
        ' passed the end date since the page was last built. ' + (ended === 1 ? 'It is' : 'They are') + ' greyed out, with the date struck through.';
    }

    var summaries = ['sellers', 'banks', 'top'].map($).filter(Boolean);
    var state = function () { return SF.pages.readFilter({ bank: $('fText').value, scope: $('fScope').value, emi: $('fEmi').value }); };
    var apply = function (keepAddress) {
      var f = state(), on = !!(f.bank || f.scope || f.emi !== ''), shown = 0;
      rows.forEach(function (tr) {
        var ok = SF.pages.matches({ find: tr.getAttribute('data-find'), scope: tr.getAttribute('data-scope'), emi: tr.getAttribute('data-emi') }, f);
        tr.hidden = !ok; if (ok) shown++;
      });
      all('#offers tbody.bank').forEach(function (tb) { tb.hidden = !tb.querySelector('tr[data-find]:not([hidden])'); });
      all('#offers > section').forEach(function (s) { s.hidden = !s.querySelector('tr[data-find]:not([hidden])'); });
      // while a filter is on, the three summary tables step aside so the matching rows come straight after the box
      summaries.forEach(function (s) { s.hidden = on; });
      // the search only reads English letters and digits: say so when what was typed has none (a bank name in Hindi, say)
      var unread = !f.bank && $('fText').value.trim() !== '';
      $('fCount').textContent = unread && !on ? 'Type the bank name in English letters, like hdfc or sbi.' :
        !on ? '' : shown ? 'Showing ' + shown + ' of ' + rows.length + ' offers.' : 'No offer matches that. Try just the bank name.';
      $('fClear').hidden = !on; $('fCopy').hidden = !on || !shown; $('fMsg').textContent = '';
      if (!keepAddress) setAddress(SF.pages.filterQuery(f), on ? '' : location.hash);
    };
    var first = SF.pages.readFilter(params());
    $('fText').value = first.bank; $('fScope').value = first.scope; $('fEmi').value = first.emi;
    filter.hidden = false;
    filter.addEventListener('submit', function (ev) { ev.preventDefault(); apply(); $('fText').blur(); });
    $('fText').addEventListener('input', function () { apply(); });
    $('fScope').addEventListener('change', function () { apply(); });
    $('fEmi').addEventListener('change', function () { apply(); });
    $('fClear').addEventListener('click', function () { $('fText').value = ''; $('fScope').value = ''; $('fEmi').value = ''; apply(); $('fText').focus(); });
    $('fCopy').addEventListener('click', function () {
      copy(here() + '?' + SF.pages.filterQuery(state()), $('fMsg'), 'Copied. It opens this list for anyone.');
    });
    // a link on the page that points at something the filter has hidden: show everything first, then go there
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest ? ev.target.closest('a[href^="#"]') : null, t = a && document.getElementById(a.getAttribute('href').slice(1));
      for (var n = t; n && n !== document.body; n = n.parentNode) {
        if (n.hidden) { $('fText').value = ''; $('fScope').value = ''; $('fEmi').value = ''; apply(true); setAddress('', ''); break; }
      }
    });
    apply(true);
  }

  // ---------- forex-markup/: the calculator ----------
  var calc = $('calc');
  if (calc && SF.inrCost) {
    var rates = {}, rateDay = '', typedRate = false, used = false, link = SF.pages.readCalc(params());
    // the currency list: whatever the page came with, plus every currency a rate has arrived for, in A to Z order
    var setCur = function (code) {
      var sel = $('cCur'), codes = {};
      Array.prototype.forEach.call(sel.options, function (o) { codes[o.value] = 1; });
      Object.keys(rates).forEach(function (k) { if (k !== 'INR' && /^[A-Z]{3}$/.test(k)) codes[k] = 1; });
      codes[code] = 1;
      sel.textContent = '';
      Object.keys(codes).sort().forEach(function (k) { var o = document.createElement('option'); o.value = o.textContent = k; sel.appendChild(o); });
      sel.value = code;
    };
    var read = function () {
      return { amount: +$('cAmount').value || 0, cur: $('cCur').value, rate: +$('cRate').value || 0, markup: +$('cMarkup').value || 0, inr: +$('cInr').value || 0 };
    };
    var setRate = function () {
      var r = rates[$('cCur').value];
      if (r && !typedRate) $('cRate').value = r >= 1 ? r.toFixed(2) : r.toFixed(4);
      else if (!typedRate) $('cRate').value = '';
    };
    var source = function () {
      var r = rates[$('cCur').value], cur = $('cCur').value, text;
      if (!rateDay) return;
      text = 'Rates: European Central Bank, ' + rateDay + ', through frankfurter.dev. Currencies the ECB does not publish come from open.er-api.com. Your bank\'s rate on the day will differ a little.';
      if (typedRate && r) text = 'That rate was typed in or came with the link. The reference rate for ' + rateDay + ' is 1 ' + cur + ' = ₹' + (r >= 1 ? r.toFixed(2) : r.toFixed(4)) + '. ' + text;
      $('cSource').textContent = text;
    };
    var sum = function () {
      var c = read();
      $('cOut').textContent = SF.pages.calcText(c);
      $('cMsg').textContent = '';
      if (used) setAddress(SF.pages.calcQuery(c), c.amount ? '#calc' : '');
      source();
    };
    calc.hidden = false;
    ['calcChip', 'calcLink'].forEach(function (id) { if ($(id)) $(id).hidden = false; });
    if (link.cur) setCur(link.cur);
    if (link.amount) { $('cAmount').value = link.amount; used = true; }
    if (link.rate) { $('cRate').value = link.rate; typedRate = true; }
    if (link.markup !== null) $('cMarkup').value = link.markup;
    if (link.inr) $('cInr').value = Math.round(link.inr);
    ['cAmount', 'cMarkup', 'cInr'].forEach(function (id) { $(id).addEventListener('input', function () { used = true; sum(); }); });
    $('cRate').addEventListener('input', function () { typedRate = this.value !== ''; used = true; if (!typedRate) setRate(); sum(); });
    $('cCur').addEventListener('change', function () { typedRate = false; used = true; setRate(); sum(); });
    $('cCard').addEventListener('change', function () { if (this.value !== '') $('cMarkup').value = this.value; used = true; sum(); });
    $('cCopy').addEventListener('click', function () {
      var qs = SF.pages.calcQuery(read());
      copy(here() + (qs ? '?' + qs + '#calc' : '#calc'), $('cMsg'), qs ? 'Copied. It opens this sum for anyone.' : 'Copied the link to the calculator. Type a price to link to a result.');
    });
    var gotRates = function () { setCur($('cCur').value); setRate(); sum(); };
    // Exchange rates: European Central Bank daily rates through the open Frankfurter service. No key, nothing about you is sent.
    fetch('https://api.frankfurter.dev/v1/latest?base=INR').then(function (r) { return r.json(); }).then(function (j) {
      Object.keys(j.rates || {}).forEach(function (k) { if (j.rates[k]) rates[k] = 1 / j.rates[k]; });
      rateDay = j.date || ''; gotRates();
    }).catch(function () { if (!rateDay) $('cSource').textContent = 'Live rates did not load. Type the rate yourself.'; });
    // The ECB does not publish every currency (Taiwan dollar, for one). Fill the gaps from the open ExchangeRate-API feed.
    fetch('https://open.er-api.com/v6/latest/INR').then(function (r) { return r.json(); }).then(function (j) {
      Object.keys(j.rates || {}).forEach(function (k) { if (!rates[k] && j.rates[k]) rates[k] = 1 / j.rates[k]; });
      gotRates();
    }).catch(function () {});
    sum();
    if (location.hash === '#calc' || link.amount) { try { calc.scrollIntoView(); } catch (e) {} }
  }
})(typeof window !== 'undefined' ? window : this);
