/* Sasti Flight: builds a ready-filled search link for each flight site.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved. See /flights/LICENSE.txt

   Nothing here fetches prices. Each function returns the address of that site's own results
   page for the trip, so the visitor's browser (or the site's phone app) does the search.

   trip = { from:'DEL', to:'TPE', depart:'2027-01-15', ret:'2027-01-20' or null,
            adults:1, children:0, infants:0, cabin:'economy'|'premium'|'business'|'first' }

   If a site changes its address format, fix its function here and nowhere else.
   Formats last checked by opening them: see docs/FLIGHTS.md in the repo. */
(function (root) {
  'use strict';
  var SF = root.SF = root.SF || {};

  function parts(d) { var p = d.split('-'); return { y: p[0], m: p[1], d: p[2] }; }
  function dmy(d, sep) { var p = parts(d); return p.d + sep + p.m + sep + p.y; }
  function isIntl(t) { return SF.airport(t.from).country !== 'IN' || SF.airport(t.to).country !== 'IN'; }
  function qs(o) {
    return Object.keys(o).filter(function (k) { return o[k] !== null && o[k] !== undefined; })
      .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&');
  }

  // ----- Google Flights: the trip is packed into the "tfs" parameter (protocol buffer, base64) -----
  function varint(n) { var out = []; while (n > 127) { out.push((n & 127) | 128); n >>>= 7; } out.push(n); return out; }
  function field(no, type) { return varint((no << 3) | type); }
  function bytes(no, arr) { return field(no, 2).concat(varint(arr.length), arr); }
  function str(no, s) { var a = []; for (var i = 0; i < s.length; i++) a.push(s.charCodeAt(i)); return bytes(no, a); }
  function int(no, n) { return field(no, 0).concat(varint(n)); }
  function leg(date, from, to) { return bytes(3, str(2, date).concat(bytes(13, str(2, from)), bytes(14, str(2, to)))); }
  function b64(arr) {
    var bin = ''; for (var i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    var enc = typeof btoa === 'function' ? btoa(bin) : SF._btoa(bin);
    return enc.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  SF.googleTfs = function (t) {
    var msg = leg(t.depart, t.from, t.to);
    if (t.ret) msg = msg.concat(leg(t.ret, t.to, t.from));
    var pax = [], i;
    for (i = 0; i < t.adults; i++) pax.push(1);
    for (i = 0; i < t.children; i++) pax.push(2);
    for (i = 0; i < t.infants; i++) pax.push(4);          // 4 = infant on lap
    msg = msg.concat(bytes(8, pax), int(9, { economy: 1, premium: 2, business: 3, first: 4 }[t.cabin] || 1), int(19, t.ret ? 1 : 2));
    return b64(msg);
  };

  var CABIN = {
    skyscanner: { economy: 'economy', premium: 'premiumeconomy', business: 'business', first: 'first' },
    kayak: { economy: '', premium: 'premium/', business: 'business/', first: 'first/' },
    mmt: { economy: 'E', premium: 'PE', business: 'B', first: 'F' },
    cleartrip: { economy: 'Economy', premium: 'Premium Economy', business: 'Business', first: 'First' },
    ixigo: { economy: 'e', premium: 'w', business: 'b', first: 'f' },
    trip: { economy: 'y', premium: 's', business: 'c', first: 'f' }
  };

  /* Sites that take a country and currency: region = { country:'US', cur:'USD' } */
  SF.REGIONAL = {
    google: function (t, r) {
      return 'https://www.google.com/travel/flights/search?' + qs({ tfs: SF.googleTfs(t), hl: 'en', gl: r.country, curr: r.cur });
    },
    skyscanner: function (t, r) {
      function yymmdd(d) { var p = parts(d); return p.y.slice(2) + p.m + p.d; }
      var kids = [], i;
      for (i = 0; i < t.children; i++) kids.push(8);
      for (i = 0; i < t.infants; i++) kids.push(1);
      return 'https://www.skyscanner.net/transport/flights/' + t.from.toLowerCase() + '/' + t.to.toLowerCase() + '/' + yymmdd(t.depart) + '/' +
        (t.ret ? yymmdd(t.ret) + '/' : '') + '?' + qs({ adultsv2: t.adults, childrenv2: kids.length ? kids.join('|') : null,
          cabinclass: CABIN.skyscanner[t.cabin], rtn: t.ret ? 1 : 0, market: r.country, currency: r.cur, locale: 'en-GB' });
    },
    kayak: function (t, r) {
      var host = (SF.COUNTRIES[r.country] || {}).kayak;
      if (!host) return null;
      var kids = [], i;
      for (i = 0; i < t.children; i++) kids.push('11');
      for (i = 0; i < t.infants; i++) kids.push('1L');
      return 'https://' + host + '/flights/' + t.from + '-' + t.to + '/' + t.depart + (t.ret ? '/' + t.ret : '') + '/' +
        CABIN.kayak[t.cabin] + t.adults + 'adults' + (kids.length ? '/children-' + kids.join('-') : '') + '?sort=price_a';
    },
    trip: function (t, r) {
      return 'https://www.trip.com/flights/showfarefirst?' + qs({ dcity: t.from.toLowerCase(), acity: t.to.toLowerCase(), ddate: t.depart,
        rdate: t.ret, triptype: t.ret ? 'rt' : 'ow', 'class': CABIN.trip[t.cabin], quantity: t.adults, childqty: t.children || null,
        babyqty: t.infants || null, locale: 'en-' + (r.country === 'IN' ? 'IN' : r.country === 'US' ? 'US' : 'XX'), curr: r.cur });
    }
  };
  SF.REGIONAL_NAMES = { google: 'Google Flights', skyscanner: 'Skyscanner', kayak: 'Kayak', trip: 'Trip.com' };

  function mmtStyle(host, t) {
    var it = t.from + '-' + t.to + '-' + dmy(t.depart, '/') + (t.ret ? '_' + t.to + '-' + t.from + '-' + dmy(t.ret, '/') : '');
    return host + '/flight/search?itinerary=' + it + '&tripType=' + (t.ret ? 'R' : 'O') +
      '&paxType=A-' + t.adults + '_C-' + t.children + '_I-' + t.infants + '&intl=' + isIntl(t) + '&cabinClass=' + CABIN.mmt[t.cabin] + '&lang=eng';
  }

  /* Indian booking sites (prices in rupees, this is where the bank card offers live).
     id matches "seller" in data/offers.json. */
  SF.SELLERS = [
    { id: 'MakeMyTrip', app: true, pkg: 'com.makemytrip', url: function (t) { return mmtStyle('https://www.makemytrip.com', t); } },
    // Goibibo belongs to MakeMyTrip and now uses the same address format (its old /flights/air-... one times out)
    { id: 'Goibibo', app: true, pkg: 'com.goibibo', url: function (t) { return mmtStyle('https://www.goibibo.com', t); } },
    { id: 'Cleartrip', app: true, pkg: 'com.cleartrip.android', url: function (t) {
      return 'https://www.cleartrip.com/flights/' + (isIntl(t) ? 'international/' : '') + 'results?' + qs({ adults: t.adults, childs: t.children,
        infants: t.infants, 'class': CABIN.cleartrip[t.cabin], depart_date: dmy(t.depart, '/'), from: t.from, to: t.to,
        return_date: t.ret ? dmy(t.ret, '/') : null, intl: isIntl(t) ? 'y' : 'n' }).replace(/%2F/g, '/');
    } },
    { id: 'ixigo', app: true, pkg: 'com.ixigo', url: function (t) {
      return 'https://www.ixigo.com/search/result/flight?' + qs({ from: t.from, to: t.to, date: dmy(t.depart, ''), returnDate: t.ret ? dmy(t.ret, '') : null,
        adults: t.adults, children: t.children, infants: t.infants, 'class': CABIN.ixigo[t.cabin], source: 'Search Form' });
    } },
    { id: 'EaseMyTrip', app: true, pkg: 'com.easemytrip.android', url: function (t) {
      function ep(code) { var a = SF.airport(code); return code + '-' + a.city.replace(/\s*\(.*\)/, '').replace(/ /g, '') + '-' + (SF.COUNTRIES[a.country] || { name: '' }).name.replace(/ /g, ''); }
      return 'https://flight.easemytrip.com/FlightList/Index?srch=' + ep(t.from) + '|' + ep(t.to) + '|' + dmy(t.depart, '/') + (t.ret ? '-' + dmy(t.ret, '/') : '') +
        '&px=' + t.adults + '-' + t.children + '-' + t.infants + '&cbn=' + ({ economy: 0, premium: 4, business: 2, first: 1 }[t.cabin]) +
        '&ar=undefined&isow=' + (!t.ret) + '&isdm=' + (!isIntl(t)) + '&lang=en-us&IsDoubleSeat=false&CCODE=IN&curr=INR&apptype=B2C';
    } },
    { id: 'Yatra', app: true, home: true, url: function () { return 'https://www.yatra.com/flights'; } },
    { id: 'Paytm', app: true, home: true, url: function () { return 'https://tickets.paytm.com/flights/'; } }
  ];

  /* Airline's own site. These open the airline's home page: their search forms cannot be pre-filled by a link. */
  SF.AIRLINES = [
    { id: 'IndiGo', url: 'https://www.goindigo.in/' },
    { id: 'Air India', url: 'https://www.airindia.com/' },
    { id: 'Air India Express', url: 'https://www.airindiaexpress.com/' },
    { id: 'Akasa', url: 'https://www.akasaair.com/' }
  ];

  /* Android only: ask the phone to open the link in the seller's app, falling back to the web page if the app is not installed.
     Package names are the apps' Play Store ids. iPhones need nothing: they open the app from the ordinary link. */
  SF.APP_PKG = { skyscanner: 'net.skyscanner.android.main', kayak: 'com.kayak.android', trip: 'ctrip.english' };
  SF.androidIntent = function (url, pkg) {
    return 'intent://' + url.replace(/^https:\/\//, '') + '#Intent;scheme=https;package=' + pkg + ';S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
  };

  /* Hidden-city fares: a ticket A to C through B can cost less than A to B. */
  SF.skiplagged = function (t) {
    return 'https://skiplagged.com/flights/' + t.from + '/' + t.to + '/' + t.depart + (t.ret ? '/' + t.ret : '') + (t.adults > 1 ? '?adults=' + t.adults : '');
  };

  /* Which country storefronts are worth comparing for this trip: India, the US, and both ends of the route. */
  SF.regionsFor = function (t, extra) {
    var list = ['IN', 'US', SF.airport(t.from).country, SF.airport(t.to).country].concat(extra || []), seen = {}, out = [];
    list.forEach(function (c) {
      if (!c || seen[c] || !SF.COUNTRIES[c]) return;
      seen[c] = 1; out.push({ country: c, cur: SF.COUNTRIES[c].cur, name: SF.COUNTRIES[c].name });
    });
    return out;
  };
})(typeof window !== 'undefined' ? window : this);
