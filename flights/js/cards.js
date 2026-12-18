/* Sasti Flight: works out which booking site is cheapest with the cards you hold.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved. See /flights/LICENSE.txt

   The offers themselves are in data/offers.json, typed in by hand from each seller's own
   offers page, with the page address and the date it was checked. This file only does the sums. */
(function (root) {
  'use strict';
  var SF = root.SF = root.SF || {};
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function bankKey(s) { return String(s || '').toLowerCase().replace(/\bbank\b|\bcards?\b|[^a-z0-9]/g, ''); }
  function nameKey(s) { return String(s || '').toLowerCase().replace(/credit|debit|card|bank|[^a-z0-9]/g, ''); }

  // 'yes', 'no', or 'name' (right bank and type, but the offer is only for certain card variants)
  function fits(offer, card) {
    if (bankKey(offer.bank) !== bankKey(card.bank)) return 'no';
    var type = offer.card_type === 'credit_emi' ? 'credit' : offer.card_type;
    if (type !== 'any' && type !== card.type) return 'no';
    var names = offer.card_names || [];
    if (!names.length) return 'yes';
    var mine = nameKey(card.name).replace(bankKey(card.bank), '');
    if (!mine) return 'name';
    for (var i = 0; i < names.length; i++) {
      var theirs = nameKey(names[i]).replace(bankKey(offer.bank), '');
      if (theirs && (theirs.indexOf(mine) >= 0 || mine.indexOf(theirs) >= 0)) return 'yes';
    }
    return 'name';
  }

  SF.offerSaving = function (offer, fare) {
    if (!fare) return null;
    if (offer.min_booking_inr && fare < offer.min_booking_inr) return 0;
    var s = offer.discount_type === 'percent' ? fare * offer.discount_value / 100 : offer.discount_value;
    if (offer.max_discount_inr) s = Math.min(s, offer.max_discount_inr);
    return Math.round(Math.min(s, fare));
  };

  /* ctx = { fare: number or null, intl: true/false, today: 'YYYY-MM-DD' }
     Returns { mine: offers you can use now, others: offers that need a card you do not hold },
     each sorted by saving, biggest first. */
  SF.rankOffers = function (offers, held, ctx) {
    var mine = [], others = [];
    var dayName = DAYS[SF.dates.weekday(SF.dates.parse(ctx.today))];
    (offers || []).forEach(function (o) {
      if (o.expires && o.expires < ctx.today) return;
      if (o.scope !== 'both' && o.scope !== (ctx.intl ? 'international' : 'domestic')) return;
      var best = 'no';
      (held || []).forEach(function (c) { var f = fits(o, c); if (f === 'yes' || (f === 'name' && best === 'no')) best = f; });
      var row = { offer: o, saving: SF.offerSaving(o, ctx.fare), needsVariant: best === 'name',
        todayOk: !(o.valid_days && o.valid_days.length) || o.valid_days.indexOf(dayName) >= 0 };
      row.sortBy = row.saving === null ? (o.max_discount_inr || o.discount_value || 0) : row.saving;
      (best === 'yes' ? mine : others).push(row);
    });
    function bySaving(a, b) { return b.sortBy - a.sortBy; }
    return { mine: mine.sort(bySaving), others: others.sort(bySaving) };
  };

  /* What a foreign-currency price really costs on an Indian card:
     converted amount + the card's forex markup + 18% GST on that markup. */
  SF.inrCost = function (amount, inrPerUnit, markupPercent) {
    var base = amount * inrPerUnit;
    return Math.round(base + base * (markupPercent || 0) / 100 * 1.18);
  };
})(typeof window !== 'undefined' ? window : this);
