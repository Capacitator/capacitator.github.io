/* Sasta: prices already read, drawn on the page with nothing to click. Copyright (c) 2026 Sufal Chhabra.
   Reads data/prices.json (filled by hand from a browser, or by tools/fetch_prices.py) and
   1. draws every trip as an open table in #onfile,
   2. when the searched route matches a trip, draws that trip's table at the top of the results (#match),
   3. tells app.js the cheapest Google Flights (India) price for the searched day, so the ranking fills itself. */
(function () {
  var data = null, waiting = [];
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function inr(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  function day(d) {
    if (!/^\d{4}-\d\d-\d\d$/.test(d || '')) return (d || '').replace(/(\d{4})-(\d\d)-(\d\d)/g, function (m, y, mo, da) { return +da + ' ' + MON[+mo - 1]; });
    var x = new Date(d + 'T00:00:00');
    return x.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function longDate(d) { var x = new Date(d + 'T00:00:00'); return x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function stale(t) { return (Date.now() - new Date(t.read + 'T00:00:00').getTime()) / 864e5; }

  function table(t) {
    var wrap = el('div', 'pt');
    var h = el('h3', null, t.title);
    wrap.appendChild(h);
    var age = Math.floor(stale(t));
    var line = 'Read ' + longDate(t.read) + (age >= 1 ? ' (' + age + (age === 1 ? ' day' : ' days') + ' ago)' : ' (today)') +
      ' from ' + t.source + '. ' + (t.adults ? t.adults + (t.adults === 1 ? ' adult' : ' adults') + ', ' : '') +
      (t.cabin ? t.cabin + ', ' : '') + (t.oneway ? 'one way. ' : '') + 'Prices in ' + (t.currency || 'INR') + ', bag fees not included.';
    wrap.appendChild(el('p', 'hint' + (age > 3 ? ' old' : ''), line + (age > 3 ? ' Fares move daily; treat these as a guide until read again.' : '')));
    var sc = el('div', 'scroll');
    var tb = el('table', 'tbl ptbl');
    var head = el('tr');
    ['date', 'flight / plan', 'price', 'note'].forEach(function (x) { var th = el('th', null, x); th.scope = 'col'; head.appendChild(th); });
    var thead = el('thead'); thead.appendChild(head); tb.appendChild(thead);
    var body = el('tbody');
    var min = Infinity;
    t.rows.forEach(function (r) { if (r.price != null && r.price < min) min = r.price; });
    t.rows.forEach(function (r) {
      var tr = el('tr', r.price != null && r.price === min ? 'low' : r.best ? 'pick' : '');
      tr.appendChild(el('td', 'nw', day(r.date)));
      var w = el('td', null, r.what);
      if (r.url) { w.textContent = ''; var a = el('a', null, r.what); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; w.appendChild(a); }
      tr.appendChild(w);
      tr.appendChild(el('td', 'nw num', r.price == null ? '-' : inr(r.price)));
      tr.appendChild(el('td', 'note', ((r.price === min && !/^cheapest/.test(r.note || '')) ? 'cheapest here. ' : (r.best && r.price !== min) ? 'our pick. ' : '') + (r.note || '')));
      body.appendChild(tr);
    });
    tb.appendChild(body); sc.appendChild(tb); wrap.appendChild(sc);
    return wrap;
  }

  function drawAll() {
    var box = document.getElementById('onfile-list');
    if (!box || !data) return;
    box.textContent = '';
    if (!data.trips.length) { box.appendChild(el('p', 'hint', 'No prices on file right now.')); return; }
    data.trips.forEach(function (t) { box.appendChild(table(t)); });
    var u = document.getElementById('onfile-date');
    if (u) u.textContent = 'last read ' + longDate(data.updated);
  }

  function matching(from, to) {
    if (!data) return [];
    return data.trips.filter(function (t) { return t.from && t.to && t.from === from && t.to === to; });
  }

  // Cheapest price read for this exact route and day, if any (used to pre-fill the Google Flights India row).
  function cheapest(from, to, date) {
    var best = null;
    matching(from, to).forEach(function (t) {
      if (t.oneway === undefined || (t.adults && t.adults !== 1)) return;
      t.rows.forEach(function (r) { if (r.date === date && r.price != null && (!best || r.price < best.price)) best = { price: r.price, trip: t }; });
    });
    return best;
  }

  function drawMatch(q) {
    var box = document.getElementById('match');
    if (!box) return;
    box.textContent = '';
    if (!q || !q.from || !q.to) { box.hidden = true; return; }
    var m = matching(q.from.code, q.to.code);
    if (!m.length) {
      box.hidden = false;
      box.appendChild(el('p', 'hint', 'No prices have been read for ' + q.from.city + ' to ' + q.to.city + ' yet, so the site rows below start empty. Prices for the trips under “prices on file” are already filled in.'));
      return;
    }
    box.hidden = false;
    box.appendChild(el('h2', 'lab', 'prices already read for this route'));
    m.forEach(function (t) { box.appendChild(table(t)); });
  }

  window.SastaPrices = {
    ready: function (fn) { if (data) fn(); else waiting.push(fn); },
    cheapest: cheapest,
    drawMatch: drawMatch
  };

  fetch('data/prices.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (j) {
    data = j; drawAll();
    waiting.splice(0).forEach(function (fn) { fn(); });
  }).catch(function () {
    var box = document.getElementById('onfile-list');
    if (box) box.appendChild(el('p', 'hint', 'Could not load the prices on file.'));
  });
})();
