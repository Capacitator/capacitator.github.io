/* Sasta: builds the search link for every flight site, already filled in.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved.

   Nothing here scrapes or logs in anywhere. Each link is the site's own public search URL,
   the same one you would reach by typing the trip into that site by hand.

   The Google Flights "tfs" value is a small protobuf message. Field numbers follow the layout
   documented by the open-source fast-flights project (MIT licence, github.com/AWeirdDev/flights).
*/
(function (root) {
  // ---- tiny protobuf writer (varints + length-delimited only) ----
  function varint(n) { var o = []; while (n > 127) { o.push((n & 127) | 128); n = n >>> 7; } o.push(n); return o; }
  function tag(field, wire) { return varint((field << 3) | wire); }
  function fInt(field, n) { return tag(field, 0).concat(varint(n)); }
  function fBytes(field, bytes) { return tag(field, 2).concat(varint(bytes.length), bytes); }
  function fStr(field, s) { var b = []; for (var i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 255); return fBytes(field, b); }
  function b64url(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    var b = (typeof btoa !== 'undefined') ? btoa(s) : b64(s);
    return b.replace(/\+/g, '-').replace(/\//g, '_');
  }
  function b64(s) { // only used when testing outside a browser
    var c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', o = '', i = 0;
    while (i < s.length) {
      var a = s.charCodeAt(i++), b = s.charCodeAt(i++), d = s.charCodeAt(i++);
      o += c[a >> 2] + c[((a & 3) << 4) | (b >> 4)] + (isNaN(b) ? '=' : c[((b & 15) << 2) | (d >> 6)]) + (isNaN(d) ? '=' : c[d & 63]);
    }
    return o;
  }

  var SEAT = { economy: 1, premium: 2, business: 3, first: 4 };
  function googleTfs(q) {
    function leg(date, a, b) {
      var m = fStr(2, date).concat(fBytes(13, fStr(2, a)), fBytes(14, fStr(2, b)));
      if (q.nonstop) m = fStr(2, date).concat(fInt(5, 0), fBytes(13, fStr(2, a)), fBytes(14, fStr(2, b)));
      return fBytes(3, m);
    }
    var msg = leg(q.depart, q.from.code, q.to.code);
    if (q.ret) msg = msg.concat(leg(q.ret, q.to.code, q.from.code));
    var k;
    for (k = 0; k < q.adults; k++) msg = msg.concat(fInt(8, 1));
    for (k = 0; k < q.children; k++) msg = msg.concat(fInt(8, 2));
    for (k = 0; k < q.infants; k++) msg = msg.concat(fInt(8, 4));
    msg = msg.concat(fInt(9, SEAT[q.cabin] || 1), fInt(19, q.ret ? 1 : 2));
    return b64url(msg);
  }

  // ---- date shapes ----
  function parts(d) { return { y: d.slice(0, 4), m: d.slice(5, 7), d: d.slice(8, 10) }; }
  function dmy(d, sep) { var p = parts(d); return p.d + sep + p.m + sep + p.y; }
  function yymmdd(d) { var p = parts(d); return p.y.slice(2) + p.m + p.d; }
  function compact(d) { return d.replace(/-/g, ''); }
  function ddmmyyyy(d) { var p = parts(d); return p.d + p.m + p.y; }

  // ---- countries: currency and the local edition of each site ----
  var MARKET = {
    IN: { cur: 'INR', kayak: 'www.kayak.co.in', label: 'India' },
    US: { cur: 'USD', kayak: 'www.kayak.com', label: 'USA' },
    TW: { cur: 'TWD', kayak: 'www.tw.kayak.com', label: 'Taiwan' },
    AE: { cur: 'AED', kayak: 'www.kayak.ae', label: 'UAE' },
    SG: { cur: 'SGD', kayak: 'www.kayak.sg', label: 'Singapore' },
    TH: { cur: 'THB', kayak: 'www.kayak.co.th', label: 'Thailand' },
    MY: { cur: 'MYR', kayak: 'www.kayak.com.my', label: 'Malaysia' },
    HK: { cur: 'HKD', kayak: 'www.kayak.com.hk', label: 'Hong Kong' },
    JP: { cur: 'JPY', kayak: 'www.kayak.co.jp', label: 'Japan' },
    KR: { cur: 'KRW', kayak: 'www.kayak.co.kr', label: 'Korea' },
    GB: { cur: 'GBP', kayak: 'www.kayak.co.uk', label: 'UK' },
    DE: { cur: 'EUR', kayak: 'www.kayak.de', label: 'Germany' },
    FR: { cur: 'EUR', kayak: 'www.kayak.fr', label: 'France' },
    AU: { cur: 'AUD', kayak: 'www.kayak.com.au', label: 'Australia' },
    CA: { cur: 'CAD', kayak: 'www.ca.kayak.com', label: 'Canada' },
    ID: { cur: 'IDR', kayak: 'www.kayak.co.id', label: 'Indonesia' },
    VN: { cur: 'VND', kayak: 'www.vn.kayak.com', label: 'Vietnam' },
    TR: { cur: 'TRY', kayak: 'www.kayak.com.tr', label: 'Turkey' }
  };

  // The editions worth comparing for a trip: India, USA, and both ends of the route.
  function markets(q) {
    var list = ['IN', 'US'];
    [q.from.country, q.to.country].forEach(function (c) { if (MARKET[c] && list.indexOf(c) < 0) list.push(c); });
    return list;
  }

  var CAB = {
    sky: { economy: 'economy', premium: 'premiumeconomy', business: 'business', first: 'first' },
    mmt: { economy: 'E', premium: 'PE', business: 'B', first: 'F' },
    goi: { economy: 'E', premium: 'W', business: 'B', first: 'F' },
    ixi: { economy: 'e', premium: 'w', business: 'b', first: 'f' },
    ct: { economy: 'Economy', premium: 'Premium Economy', business: 'Business', first: 'First' },
    kayak: { economy: '', premium: '/premium', business: '/business', first: '/first' },
    trip: { economy: 'y', premium: 's', business: 'c', first: 'f' },
    emt: { economy: '0', premium: '4', business: '2', first: '1' }
  };
  function rep(n, s, sep) { var a = []; for (var i = 0; i < n; i++) a.push(s); return a.join(sep); }

  // Every builder returns a plain https URL.
  var B = {
    google: function (q, mk) {
      return 'https://www.google.com/travel/flights/search?tfs=' + googleTfs(q) +
        '&hl=en&gl=' + mk + '&curr=' + MARKET[mk].cur;
    },
    skyscanner: function (q, mk) {
      var u = 'https://www.skyscanner.net/transport/flights/' + q.from.code.toLowerCase() + '/' + q.to.code.toLowerCase() +
        '/' + yymmdd(q.depart) + '/' + (q.ret ? yymmdd(q.ret) + '/' : '') +
        '?adultsv2=' + q.adults + '&cabinclass=' + CAB.sky[q.cabin] + '&rtn=' + (q.ret ? 1 : 0) +
        '&preferdirects=' + (q.nonstop ? 'true' : 'false');
      var ages = [];
      if (q.children) ages.push(rep(q.children, '8', '|'));
      if (q.infants) ages.push(rep(q.infants, '1', '|'));
      if (ages.length) u += '&childrenv2=' + encodeURIComponent(ages.join('|'));
      return u + '&market=' + mk + '&currency=' + MARKET[mk].cur + '&locale=en-GB';
    },
    kayak: function (q, mk) {
      var pax = q.adults + 'adults';
      var kids = [];
      if (q.children) kids.push(rep(q.children, '11', '-'));
      if (q.infants) kids.push(rep(q.infants, '1L', '-'));
      if (kids.length) pax += '/children-' + kids.join('-');
      return 'https://' + MARKET[mk].kayak + '/flights/' + q.from.code + '-' + q.to.code + '/' + q.depart +
        (q.ret ? '/' + q.ret : '') + CAB.kayak[q.cabin] + '/' + pax + '?sort=price_a' + (q.nonstop ? '&fs=stops=0' : '');
    },
    makemytrip: function (q) {
      var it = q.from.code + '-' + q.to.code + '-' + dmy(q.depart, '/');
      if (q.ret) it += '_' + q.to.code + '-' + q.from.code + '-' + dmy(q.ret, '/');
      return 'https://www.makemytrip.com/flight/search?itinerary=' + it + '&tripType=' + (q.ret ? 'R' : 'O') +
        '&paxType=A-' + q.adults + '_C-' + q.children + '_I-' + q.infants +
        '&intl=' + (q.intl ? 'true' : 'false') + '&cabinClass=' + CAB.mmt[q.cabin] + '&lang=eng';
    },
    goibibo: function (q) {
      return 'https://www.goibibo.com/flights/air-' + q.from.code + '-' + q.to.code + '-' + compact(q.depart) + '-' +
        (q.ret ? compact(q.ret) : '') + '-' + q.adults + '-' + q.children + '-' + q.infants + '-' + CAB.goi[q.cabin] +
        '-' + (q.intl ? 'I' : 'D') + '/';
    },
    ixigo: function (q) {
      return 'https://www.ixigo.com/search/result/flight?from=' + q.from.code + '&to=' + q.to.code +
        '&date=' + ddmmyyyy(q.depart) + (q.ret ? '&returnDate=' + ddmmyyyy(q.ret) : '') +
        '&adults=' + q.adults + '&children=' + q.children + '&infants=' + q.infants +
        '&class=' + CAB.ixi[q.cabin] + '&source=Search+Form';
    },
    cleartrip: function (q) {
      return 'https://www.cleartrip.com/flights/results?adults=' + q.adults + '&childs=' + q.children + '&infants=' + q.infants +
        '&class=' + encodeURIComponent(CAB.ct[q.cabin]) + '&depart_date=' + dmy(q.depart, '/') +
        (q.ret ? '&return_date=' + dmy(q.ret, '/') : '') + '&from=' + q.from.code + '&to=' + q.to.code +
        '&intl=' + (q.intl ? 'y' : 'n');
    },
    easemytrip: function (q) {
      function leg(a, b, d) { return a.code + '-' + a.city.replace(/\s*\(.*\)/, '') + '|' + b.code + '-' + b.city.replace(/\s*\(.*\)/, '') + '|' + dmy(d, '/'); }
      var s = leg(q.from, q.to, q.depart) + (q.ret ? '-' + dmy(q.ret, '/') : '');
      return 'https://flight.easemytrip.com/FlightList/Index?srch=' + encodeURI(s) +
        '&px=' + q.adults + '-' + q.children + '-' + q.infants + '&cbn=' + CAB.emt[q.cabin] +
        '&ar=undefined&isow=' + (q.ret ? 'false' : 'true') + '&isdm=' + (q.intl ? 'false' : 'true') + '&lang=en-us';
    },
    // Yatra's results page cannot be opened from a link, so this one goes to its search form.
    yatra: function () { return 'https://www.yatra.com/flights'; },
    trip: function (q, mk) {
      return 'https://www.trip.com/flights/showfarefirst?dcity=' + q.from.code.toLowerCase() + '&acity=' + q.to.code.toLowerCase() +
        '&ddate=' + q.depart + (q.ret ? '&rdate=' + q.ret : '') + '&triptype=' + (q.ret ? 'rt' : 'ow') +
        '&class=' + CAB.trip[q.cabin] + '&quantity=' + (q.adults + q.children) + '&nonstoponly=' + (q.nonstop ? 'on' : 'off') +
        '&locale=en-XX&curr=' + MARKET[mk].cur;
    },
    wego: function (q) {
      return 'https://www.wego.co.in/flights/searches/' + q.from.code + '-' + q.to.code + '-' + q.depart +
        (q.ret ? ':' + q.to.code + '-' + q.from.code + '-' + q.ret : '') + '/' +
        (q.cabin === 'premium' ? 'premium_economy' : q.cabin) + '/' + q.adults + 'a:' + q.children + 'c:' + q.infants + 'i';
    }
  };

  // id, name, kind, Android package (for "open in app"), which editions it has
  var SITES = [
    { id: 'google', name: 'Google Flights', kind: 'compare', multi: true },
    { id: 'skyscanner', name: 'Skyscanner', kind: 'compare', multi: true, pkg: 'net.skyscanner.android.main' },
    { id: 'kayak', name: 'Kayak', kind: 'compare', multi: true, pkg: 'com.kayak.android' },
    { id: 'makemytrip', name: 'MakeMyTrip', kind: 'book', pkg: 'com.makemytrip' },
    { id: 'goibibo', name: 'Goibibo', kind: 'book', pkg: 'com.goibibo' },
    { id: 'ixigo', name: 'ixigo', kind: 'book', pkg: 'com.ixigo' },
    { id: 'cleartrip', name: 'Cleartrip', kind: 'book', pkg: 'com.cleartrip.android' },
    { id: 'easemytrip', name: 'EaseMyTrip', kind: 'book', pkg: 'com.easemytrip.android' },
    { id: 'yatra', name: 'Yatra', kind: 'book', manual: true },
    { id: 'trip', name: 'Trip.com', kind: 'book', multi: true, pkg: 'ctrip.english' },
    { id: 'wego', name: 'Wego', kind: 'compare' }
  ];

  // Android only: ask the phone to open the link in the app, with the web page as the fallback.
  function androidIntent(url, pkg) {
    var rest = url.replace(/^https:\/\//, '');
    return 'intent://' + rest + '#Intent;scheme=https;package=' + pkg + ';S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
  }

  function build(q) {
    q = Object.assign({}, q);
    q.intl = !(q.from.country === 'IN' && q.to.country === 'IN');
    var mks = markets(q);
    var out = [];
    if (q.flex) {
      // No fixed day: these three can show a whole month or a few days either side.
      var ym = q.flex.month.slice(2, 4) + q.flex.month.slice(5, 7);
      out.push({ key: 'm:sky', site: 'skyscanner', name: 'Skyscanner, whole month', kind: 'month', market: 'IN', marketLabel: 'India', currency: 'INR',
        note: 'one price per day for the month',
        url: 'https://www.skyscanner.net/transport/flights/' + q.from.code.toLowerCase() + '/' + q.to.code.toLowerCase() + '/?adultsv2=' + q.adults +
          '&cabinclass=' + CAB.sky[q.cabin] + '&rtn=0&oym=' + ym + '&market=IN&currency=INR&locale=en-GB',
        app: null });
      out.push({ key: 'm:google', site: 'google', name: 'Google Flights, date grid', kind: 'month', market: 'IN', marketLabel: 'India', currency: 'INR',
        note: 'tap the date at the top, the calendar shows a price under every day', url: B.google(q, 'IN'), app: null });
      out.push({ key: 'm:kayak', site: 'kayak', name: 'Kayak, 3 days either side', kind: 'month', market: 'IN', marketLabel: 'India', currency: 'INR',
        note: 'a week of prices around ' + q.depart,
        url: 'https://www.kayak.co.in/flights/' + q.from.code + '-' + q.to.code + '/' + q.depart + '-flexible-3days/' + q.adults + 'adults?sort=price_a', app: null });
    }
    SITES.forEach(function (s) {
      // Indian booking sites sell in rupees only; the others get one link per edition.
      var list = s.multi ? mks : ['IN'];
      list.forEach(function (mk) {
        var url = B[s.id](q, mk);
        out.push({
          key: s.id + ':' + mk, site: s.id, name: s.name, kind: s.kind, market: mk,
          marketLabel: MARKET[mk].label, currency: MARKET[mk].cur, url: url, manual: !!s.manual,
          app: s.pkg ? androidIntent(url, s.pkg) : null
        });
      });
    });
    return out;
  }

  var api = { build: build, googleTfs: googleTfs, SITES: SITES, MARKET: MARKET, markets: markets };
  root.SastaLinks = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : this);
