/* Sasti Flight: offers the page's own functions to an AI agent running in the browser, through WebMCP.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved. See /flights/LICENSE.txt

   WebMCP is a draft (webmachinelearning.github.io/webmcp, Draft Community Group Report of 10 Dec 2026) and, when this
   was written on 12 Dec 2026, in a Chrome origin trial. The interface is document.modelContext.registerTool().
   Browsers without it skip this file entirely. Both tools only read: they build links and do a sum.
   Neither fetches a fare, and the answers say so. */
(function (root) {
  'use strict';
  var SF = root.SF = root.SF || {};
  var PAGE = 'https://capacitator.github.io/flights/';

  SF.webmcpTools = [{
    name: 'sasti_flight_search_links',
    title: 'Build flight search links for a trip',
    description: 'Reads a trip written in English, Hindi or Hinglish (for example "delhi to mumbai 25 dec 2 adults") and returns what was understood plus ready-filled search links: one per flight site, and one per country version of Google Flights, Skyscanner, Kayak and Trip.com. It does not fetch or return any fare. The person opens the links to see prices.',
    inputSchema: { type: 'object', properties: { trip: { type: 'string', description: 'The trip in one line: from, to, date, return date if any, people, cabin.' } }, required: ['trip'] },
    annotations: { readOnlyHint: true },
    run: function (input) {
      var p = SF.parse(String((input && input.trip) || '').slice(0, 300), {});
      var t = { from: p.from, to: p.to, depart: p.depart, ret: p.ret, adults: p.adults, children: p.children, infants: p.infants, cabin: p.cabin };
      var missing = [];
      if (!t.from) missing.push('where from');
      if (!t.to) missing.push('where to');
      if (!t.depart) missing.push('the date');
      if (missing.length) return { understood: t, missing: missing, fares: 'none: this tool does not fetch fares' };
      var regions = SF.regionsFor(t, []);
      return {
        understood: t,
        page: PAGE + '?' + SF.linkQuery({ trip: t }),
        sites: SF.SELLERS.filter(function (s) { return !s.home; }).map(function (s) { return { site: s.id, url: s.url(t) }; }),
        by_country: regions.map(function (r) {
          var links = {};
          Object.keys(SF.REGIONAL).forEach(function (k) { var u = SF.REGIONAL[k](t, r); if (u) links[SF.REGIONAL_NAMES[k]] = u; });
          return { priced_for: r.name, currency: r.cur, links: links };
        }),
        fares: 'none: this tool does not fetch fares. Open the links to see prices.'
      };
    }
  }, {
    name: 'sasti_flight_forex_cost',
    title: 'Rupee cost of a foreign-currency price on an Indian card',
    description: 'Works out what a price in another currency costs in rupees on an Indian card: converted amount, plus the card\'s forex markup, plus 18% GST on the markup. You supply the exchange rate and the markup. Markups by card are listed at ' + PAGE + 'forex-markup/',
    inputSchema: { type: 'object', properties: {
      amount: { type: 'number', description: 'The price in the foreign currency.' },
      inr_per_unit: { type: 'number', description: 'Rupees for one unit of that currency.' },
      markup_percent: { type: 'number', description: 'The card\'s forex markup in percent, for example 3.5. 0 for a card with none.' }
    }, required: ['amount', 'inr_per_unit', 'markup_percent'] },
    annotations: { readOnlyHint: true },
    run: function (input) {
      var a = +input.amount, r = +input.inr_per_unit, m = +input.markup_percent;
      if (!(a > 0) || !(r > 0) || !(m >= 0) || m > 10) return { error: 'amount and inr_per_unit must be above 0, markup_percent between 0 and 10' };
      var cost = SF.inrCost(a, r, m);
      return { inr_cost: cost, converted: Math.round(a * r * 100) / 100, markup_and_gst: Math.round((cost - a * r) * 100) / 100,
        sum: 'amount x rate + amount x rate x markup / 100 x 1.18, rounded to the nearest rupee', calculator: PAGE + 'forex-markup/?amount=' + a + '&rate=' + r + '&markup=' + m + '#calc' };
    }
  }];

  SF.webmcpRegister = function (doc) {
    var mc = doc && doc.modelContext, done = 0;
    if (!mc || typeof mc.registerTool !== 'function') return 0;
    SF.webmcpTools.forEach(function (t) {
      // run() is the plain function (the tests call it); execute() is what the browser calls, and must give a promise
      var tool = { name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations,
        execute: function (input) { return Promise.resolve().then(function () { return t.run(input || {}); }); } };
      try { var p = mc.registerTool(tool); if (p && typeof p.catch === 'function') p.catch(function () {}); done++; } catch (e) {}
    });
    return done;
  };
  if (typeof document !== 'undefined') SF.webmcpRegister(document);
})(typeof window !== 'undefined' ? window : this);
