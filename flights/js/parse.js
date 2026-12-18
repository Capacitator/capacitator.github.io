/* Sasti Flight: reads a flight request typed in English, Hindi or Hinglish.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved. See /flights/LICENSE.txt

   No language model and no server. It is word lists, patterns and fuzzy spelling
   matching, all running in the browser. Entry point:

     SF.parse("kal delhi se mumbai 2 log", { today: new Date(), home: 'DEL' })

   returns { lang, from, to, depart, ret, oneWay, adults, children, infants, cabin, time,
             assumedFrom, fuzzy: [...] }  (dates are 'YYYY-MM-DD' strings, airports are IATA codes)

   Tests: tools/flights-test.sh in the repo. Add a line there whenever you teach it a new phrase. */
(function (root) {
  'use strict';
  var SF = root.SF = root.SF || {};

  // ---------- word lists ----------
  var MONTHS = {
    1: 'january jan janvari janwari janavari', 2: 'february feb farvari farwari pharvari',
    3: 'march mar', 4: 'april apr aprail', 5: 'may mai', 6: 'june jun', 7: 'july jul julai',
    8: 'august aug agast agust', 9: 'september sept sep sitambar sitamber',
    10: 'october oct aktubar aktoobar', 11: 'november nov navambar navamber',
    12: 'december dec disambar disamber dicember'
  };
  var WEEKDAYS = {
    0: 'sunday sun ravivar raviwar itvar itwar itvaar', 1: 'monday mon somvar somwar',
    2: 'tuesday tues tue mangalvar mangalwar', 3: 'wednesday wed budhvar budhwar',
    4: 'thursday thurs thur thu guruvar guruwar brihaspativar veervar',
    5: 'friday fri shukravar shukrawar', 6: 'saturday sat shanivar shaniwar'
  };
  var NUMS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    ek: 1, 'do': 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhe: 6, che: 6, chhah: 6,
    saat: 7, aath: 8, nau: 9, das: 10, a: 1
  };
  // Hindi written in Devanagari -> the Hinglish word the rest of the parser already knows.
  var DEV = {
    'से': 'se', 'को': 'ko', 'का': 'ka', 'की': 'ki', 'के': 'ke', 'लिए': 'liye', 'तक': 'tak', 'में': 'mein',
    'जाना': 'jana', 'जाने': 'jaane', 'जाऊंगा': 'jaunga', 'जाऊँगा': 'jaunga', 'जाएंगे': 'jayenge', 'चलना': 'chalna',
    'है': 'hai', 'हैं': 'hain', 'चाहिए': 'chahiye', 'मुझे': 'mujhe', 'हम': 'hum', 'हमें': 'hume',
    'आज': 'aaj', 'कल': 'kal', 'परसों': 'parso', 'अगले': 'agle', 'अगली': 'agle', 'इस': 'is',
    'हफ्ते': 'hafte', 'हफ़्ते': 'hafte', 'सप्ताह': 'hafte', 'दिन': 'din', 'दिनों': 'din', 'रात': 'raat',
    'तारीख': 'tarikh', 'तारीख़': 'tarikh', 'बजे': 'baje', 'बाद': 'baad',
    'सुबह': 'subah', 'सवेरे': 'subah', 'दोपहर': 'dopahar', 'शाम': 'shaam',
    'वापसी': 'wapsi', 'वापस': 'wapas', 'लौटना': 'wapas',
    'लोग': 'log', 'लोगों': 'log', 'व्यक्ति': 'log', 'यात्री': 'yatri', 'जन': 'log', 'जने': 'log',
    'बच्चा': 'bachcha', 'बच्चे': 'bachche', 'बच्चों': 'bachche', 'शिशु': 'infant',
    'टिकट': 'ticket', 'फ्लाइट': 'flight', 'फ़्लाइट': 'flight', 'उड़ान': 'flight', 'सस्ती': 'sasti', 'सस्ता': 'sasta',
    'बिज़नेस': 'business', 'बिजनेस': 'business', 'इकोनॉमी': 'economy',
    'एक': 'ek', 'दो': 'do', 'तीन': 'teen', 'चार': 'char', 'पांच': 'panch', 'पाँच': 'panch', 'छह': 'chhe', 'छः': 'chhe',
    'सात': 'saat', 'आठ': 'aath', 'नौ': 'nau', 'दस': 'das', 'दोनों': 'dono', 'अकेले': 'akele', 'अकेला': 'akela',
    'तरफ': 'taraf', 'तरफ़': 'taraf',
    'जनवरी': 'january', 'फरवरी': 'february', 'फ़रवरी': 'february', 'मार्च': 'march', 'अप्रैल': 'april', 'मई': 'may',
    'जून': 'june', 'जुलाई': 'july', 'अगस्त': 'august', 'सितंबर': 'september', 'सितम्बर': 'september',
    'अक्टूबर': 'october', 'अक्तूबर': 'october', 'नवंबर': 'november', 'नवम्बर': 'november', 'दिसंबर': 'december', 'दिसम्बर': 'december',
    'सोमवार': 'monday', 'मंगलवार': 'tuesday', 'बुधवार': 'wednesday', 'गुरुवार': 'thursday', 'बृहस्पतिवार': 'thursday',
    'शुक्रवार': 'friday', 'शनिवार': 'saturday', 'रविवार': 'sunday', 'इतवार': 'sunday'
  };
  // Words that tell us the sentence is Hinglish (Hindi in English letters).
  var HINGLISH = wordSet('se ko ka ki ke hai hain jana jaana jaane chahiye kal parso aaj log logo wapsi wapas tak liye mujhe hume hum ' +
    'subah shaam raat din baje tarikh sasta sasti agle hafte bachche bachcha dikhao batao karna karni chalo chalna ek teen char ' +
    'panch paanch saat aath nau das dono akela akele taraf baad mein ticket-chahiye jaunga jayenge bhai yaar');
  // Never try to read these as a misspelt city.
  var STOP = wordSet('flight flights ticket tickets cheap cheapest sasta sasti sabse lowest price prices fare fares under budget book booking ' +
    'want need going travel travelling traveling trip journey please show find search looking about around there their where which ' +
    'after before between month today family friend friends office urgent early later direct nonstop class adult adults people person ' +
    'chahiye mujhe hume karna karni karo dikhao batao dedo wali wala wale jaana jaane jaunga jayenge chalna chalo pahunchna paise paisa ' +
    'rupaye rupees night evening morning afternoon weekend return going leaving arriving airport airlines airline indigo vistara ' +
    'akasa spicejet emirates qatar-airways with without stops stop baggage meal window seat seats passenger passengers hello thanks ' +
    'bhaiya bhai yaar kitna kitne kitni kaise kahan kaha hoga hogi milega milegi sakta sakti sirf only also from till until towards ' +
    'birth india indian bharat desh videsh abroad international domestic');
  // Three letter airport codes that are also everyday words: only accepted when typed in CAPITALS.
  var AMBIG3 = wordSet('dad med can per sin mad bud den hel ber man las mia sea bah dar los ala tas pen han');

  var FROM_BEFORE = wordSet('from ex leaving departing');
  var TO_BEFORE = wordSet('to till towards into visit visiting reach reaching');
  var FROM_AFTER = wordSet('se');
  var TO_AFTER = wordSet('ko tak jana jaana jaane jane ja jaa jaunga jaungi jayenge jaenge chalna chalo pahunchna ka ki ke');

  function wordSet(s) { var o = {}; s.split(/\s+/).forEach(function (w) { if (w) o[w] = 1; }); return o; }
  function alt(map) {           // regex alternation of every word in a {key: 'w1 w2'} map, longest first
    var all = [];
    Object.keys(map).forEach(function (k) { map[k].split(' ').forEach(function (w) { all.push(w); }); });
    return all.sort(function (a, b) { return b.length - a.length; }).join('|');
  }
  function lookup(map, word) {  // which key owns this word
    for (var k in map) if ((' ' + map[k] + ' ').indexOf(' ' + word + ' ') >= 0) return +k;
    return null;
  }
  var MON = alt(MONTHS), WD = alt(WEEKDAYS);
  var NUM = Object.keys(NUMS).filter(function (k) { return k !== 'a'; }).sort(function (a, b) { return b.length - a.length; }).join('|');
  function num(s) { return /^\d+$/.test(s) ? +s : (NUMS[s] || null); }

  // ---------- dates (kept as plain y/m/d so time zones cannot shift them) ----------
  function ymd(d) { return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; }
  function toUTC(o) { return Date.UTC(o.y, o.m - 1, o.d, 12); }
  function fromUTC(t) { var d = new Date(t); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
  function addDays(o, n) { return fromUTC(toUTC(o) + n * 86400000); }
  function cmp(a, b) { return toUTC(a) - toUTC(b); }
  function iso(o) { return o.y + '-' + ('0' + o.m).slice(-2) + '-' + ('0' + o.d).slice(-2); }
  function valid(y, m, d) { if (m < 1 || m > 12 || d < 1 || d > 31) return false; var t = fromUTC(Date.UTC(y, m - 1, d, 12)); return t.m === m && t.d === d; }
  function weekday(o) { return new Date(toUTC(o)).getUTCDay(); }

  // ---------- Devanagari ----------
  var DV_CONS = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h' };
  var DV_VOW = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऋ': 'ri', 'ऑ': 'o' };
  var DV_MATRA = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ॉ': 'o', 'ं': 'n', 'ँ': 'n', 'ः': 'h' };
  var DV_NUKTA = { 'ज': 'z', 'फ': 'f', 'ड': 'r', 'ढ': 'rh', 'क': 'q', 'ख': 'kh', 'ग': 'g' };
  function translit(w) {        // rough Devanagari -> Latin, good enough for the fuzzy matcher
    var out = '', i, c, n;
    for (i = 0; i < w.length; i++) {
      c = w[i]; n = w[i + 1];
      if (DV_CONS[c]) {
        var base = DV_CONS[c];
        if (n === '़') { base = DV_NUKTA[c] || base; i++; n = w[i + 1]; }
        out += base;
        if (n === '्') i++;                                  // virama: no vowel
        else if (!DV_MATRA[n] || n === 'ं' || n === 'ँ' || n === 'ः') { if (i + 1 < w.length) out += 'a'; }
      } else if (DV_VOW[c]) out += DV_VOW[c];
      else if (DV_MATRA[c]) out += DV_MATRA[c];
    }
    return out;
  }
  var HAS_DEV = /[ऀ-ॿ]/;

  // ---------- place index ----------
  function norm(s) { return s.toLowerCase().replace(/[.'’\-]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function phon(s) {            // spelling-proof key: "banglore", "bangalore" and "bengaluru" land close together
    return s.toLowerCase().replace(/[^a-z]/g, '')
      .replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j').replace(/ck|q/g, 'k').replace(/c(?!h)/g, 'k')
      .replace(/ee|ea|ie/g, 'i').replace(/oo|ou/g, 'u').replace(/aa/g, 'a').replace(/y$/, 'i')
      .replace(/([bdgjkpt])h/g, '$1').replace(/(.)\1+/g, '$1');
  }
  function lev(a, b) {
    var m = a.length, n = b.length, i, j, prev, row = [];
    for (j = 0; j <= n; j++) row[j] = j;
    for (i = 1; i <= m; i++) {
      prev = row[0]; row[0] = i;
      for (j = 1; j <= n; j++) {
        var t = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = t;
      }
    }
    return row[n];
  }
  var index = null;
  function buildIndex() {
    var exact = {}, codes = {}, keys = [];
    SF.AIRPORTS.forEach(function (row) {
      var code = row[0];
      codes[code.toLowerCase()] = code;
      row.slice(1).forEach(function (name, i) {
        if (i === 1) return;                       // row[2] is the country code, not a name
        var k = HAS_DEV.test(name) ? name : norm(name);
        if (!exact[k]) exact[k] = code;
        if (!HAS_DEV.test(name) && k.indexOf(' ') < 0 && k.length >= 5) keys.push({ key: phon(k), code: code });
      });
    });
    index = { exact: exact, codes: codes, keys: keys };
  }
  function fuzzyPlace(word) {
    var k = phon(word);
    if (k.length < 4) return null;
    var limit = k.length >= 9 ? 2 : 1, best = null, bestD = 99;
    for (var i = 0; i < index.keys.length; i++) {
      var c = index.keys[i];
      if (c.key[0] !== k[0] || Math.abs(c.key.length - k.length) > limit) continue;
      var d = lev(k, c.key);
      if (d < bestD) { bestD = d; best = c.code; if (!d) break; }
    }
    return bestD <= limit ? best : null;
  }

  // ---------- language ----------
  function detectLang(raw) {
    if (HAS_DEV.test(raw)) return 'hi';
    var words = raw.toLowerCase().split(/[^a-z]+/), hits = 0;
    for (var i = 0; i < words.length; i++) if (HINGLISH[words[i]]) hits++;
    return hits ? 'hinglish' : 'en';
  }

  // ---------- the parser ----------
  SF.parse = function (text, opts) {
    opts = opts || {};
    if (!index) buildIndex();
    var today = ymd(opts.today || new Date());
    var raw = String(text || '');
    var out = { lang: detectLang(raw), from: null, to: null, depart: null, ret: null, oneWay: false, adults: 1, children: 0,
      infants: 0, cabin: 'economy', time: null, assumedFrom: false, fuzzy: [], paxGiven: false };

    // airport codes typed in capitals are always trusted
    var caps = {};
    (raw.match(/\b[A-Z]{3}\b/g) || []).forEach(function (c) { caps[c.toLowerCase()] = 1; });

    // Devanagari digits and known Hindi words -> Latin
    var s = raw.replace(/[०-९]/g, function (d) { return String(d.charCodeAt(0) - 0x0966); })
      .replace(/[।,;!?()]/g, ' ')
      .replace(/[ऀ-ॿ]+/g, function (w) { return DEV[w] || w; })
      .toLowerCase().replace(/[‐‑–—]/g, '-');

    // Blank out each piece we understand so nothing is read twice. '|' is a wall the place finder will not cross.
    function eat(re, fn) {
      s = s.replace(re, function (m) {
        var off = arguments[arguments.length - 2];
        if (fn(arguments, off, m) === false) return m;
        return '|' + new Array(m.length).join(' ');
      });
    }

    // airline names first, so "qatar airways" is not read as a trip to Qatar
    eat(/\b(?:qatar airways|air india express|air india|singapore airlines|thai airways|malaysia airlines|turkish airlines|sri ?lankan(?: airlines)?|air ?asia|vietjet|china airlines|eva air|japan airlines|korean air|british airways|american airlines|air canada|air arabia|etihad|emirates|indigo|vistara|akasa(?: air)?|spicejet|lufthansa|cathay(?: pacific)?|scoot|flydubai)\b/g, function () {});

    // cabin and trip type
    eat(/\bfirst class\b/g, function () { out.cabin = 'first'; });
    eat(/\bbusiness(?: class)?\b|\bbiz\b/g, function () { out.cabin = 'business'; });
    eat(/\bpremium(?: economy)?\b/g, function () { out.cabin = 'premium'; });
    eat(/\beconomy(?: class)?\b/g, function () { out.cabin = 'economy'; });
    eat(/\bone[ -]?way\b|\bek taraf\b|\bsirf jana\b|\bno return\b|\bsingle trip\b/g, function () { out.oneWay = true; });
    var wantsReturn = false;
    eat(/\bround[ -]?trip\b|\breturn ticket\b|\baana[ -]jana\b|\bdono taraf\b|\bup and down\b/g, function () { wantsReturn = true; });

    var dates = [];   // { off, y, m, d } or { off, dom } (day of month only) in the order they appear
    function pushDate(off, y, m, d) {
      if (y && y < 100) y += 2000;
      if (y) { if (!valid(y, m, d)) return false; dates.push({ off: off, date: { y: y, m: m, d: d } }); return; }
      if (!valid(2028, m, d)) return false;        // 2028 is a leap year, so 29 Feb passes
      dates.push({ off: off, md: { m: m, d: d } });
    }

    // "15 se 20 jan", "15-20 jan", "jan 15-20"
    eat(new RegExp('\\b(\\d{1,2})\\s*(?:se|to|till|until|-)\\s*(\\d{1,2})\\s*(' + MON + ')\\b\\.?(?:\\s*,?\\s*(\\d{4}))?(?:\\s*tak\\b)?', 'g'), function (a, off) {
      var m = lookup(MONTHS, a[3]), y = a[4] ? +a[4] : 0;
      if (pushDate(off, y, m, +a[1]) === false) return false;
      pushDate(off + 1, y, m, +a[2]);
    });
    eat(new RegExp('\\b(' + MON + ')\\b\\.?\\s*(\\d{1,2})\\s*(?:-|to)\\s*(\\d{1,2})\\b', 'g'), function (a, off) {
      var m = lookup(MONTHS, a[1]);
      if (pushDate(off, 0, m, +a[2]) === false) return false;
      pushDate(off + 1, 0, m, +a[3]);
    });
    // 2027-01-15, 15/01/2027, 15/01, 15-01-2027
    eat(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, function (a, off) { return pushDate(off, +a[1], +a[2], +a[3]); });
    eat(/\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{4}|\d{2}))?\b/g, function (a, off) { return pushDate(off, a[3] ? +a[3] : 0, +a[2], +a[1]); });
    eat(/\b(\d{1,2})-(\d{1,2})-(\d{4}|\d{2})\b/g, function (a, off) { return pushDate(off, +a[3], +a[2], +a[1]); });
    // "15 jan", "15th of january 2027", "jan 15"
    eat(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(' + MON + ')\\b\\.?(?:\\s*,?\\s*(\\d{4})\\b)?', 'g'), function (a, off) {
      return pushDate(off, a[3] ? +a[3] : 0, lookup(MONTHS, a[2]), +a[1]);
    });
    eat(new RegExp('\\b(' + MON + ')\\b\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s*,?\\s*(\\d{4})\\b)?', 'g'), function (a, off) {
      return pushDate(off, a[3] ? +a[3] : 0, lookup(MONTHS, a[1]), +a[2]);
    });
    // today, tomorrow, day after
    eat(/\bday after tomorrow\b|\bparso[n]?\b/g, function (a, off) { dates.push({ off: off, date: addDays(today, 2) }); });
    eat(/\btomorrow\b|\btmrw\b|\bkal\b/g, function (a, off) { dates.push({ off: off, date: addDays(today, 1) }); });
    eat(/\btoday\b|\btonight\b|\baaj\b/g, function (a, off) { dates.push({ off: off, date: today }); });
    // "friday", "next friday", "agle shukravar", "is ravivar ko"
    eat(new RegExp('\\b(?:(next|agle|agli|this|is|coming)\\s+)?(' + WD + ')\\b', 'g'), function (a, off) {
      var want = lookup(WEEKDAYS, a[2]), ahead = (want - weekday(today) + 7) % 7 || 7;
      // "next friday" said on a Monday means the Friday of the following week
      if ((a[1] === 'next' || a[1] === 'agle' || a[1] === 'agli') && ahead <= 6 - weekday(today)) ahead += 7;
      dates.push({ off: off, date: addDays(today, ahead) });
    });
    eat(/\bnext week\b|\bagle haft[ea]\b/g, function (a, off) { dates.push({ off: off, date: addDays(today, 7) }); });

    // length of stay: "for 5 days", "5 din ke liye", "ek hafte ke liye"; or "3 din baad" = leave in 3 days
    var stay = null, leaveIn = null;
    eat(new RegExp('\\b(?:(for|in)\\s+)?(\\d{1,2}|' + NUM + '|a)\\s*(days?|din|nights?|raate?n?|weeks?|haft[ea])\\b(?:\\s*(ke liye|baad|later))?', 'g'), function (a) {
      var n = num(a[2]); if (!n) return false;
      if (/^(week|haft)/.test(a[3])) n *= 7;
      if (a[1] === 'in' || a[4] === 'baad' || a[4] === 'later') leaveIn = n; else stay = n;
    });

    // time of day
    var bucket = null, clock = null;
    eat(/\b(early morning|morning|subah|savere)\b/g, function () { bucket = 'morning'; });
    eat(/\b(afternoon|dopahar|dopeher)\b/g, function () { bucket = 'afternoon'; });
    eat(/\b(evening|shaam|sham)\b/g, function () { bucket = 'evening'; });
    eat(/\b(late night|night|raat|red[ -]?eye)\b/g, function () { bucket = 'night'; });
    eat(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/g, function (a) {
      var h = +a[1] % 12 + (a[3] === 'pm' ? 12 : 0); clock = { h: h, min: +(a[2] || 0) };
    });
    eat(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, function (a) { clock = { h: +a[1], min: +a[2] }; });
    eat(/\b(\d{1,2})\s*baje\b/g, function (a) {
      var h = +a[1]; if (h > 23) return false;
      if (h < 12 && (bucket === 'evening' || bucket === 'night' || bucket === 'afternoon') && !(bucket === 'night' && h < 5)) h += 12;
      clock = { h: h, min: 0 };
    });
    if (clock) {
      out.time = { label: ('0' + clock.h).slice(-2) + ':' + ('0' + clock.min).slice(-2),
        bucket: clock.h < 5 ? 'night' : clock.h < 12 ? 'morning' : clock.h < 17 ? 'afternoon' : clock.h < 21 ? 'evening' : 'night' };
    } else if (bucket) out.time = { label: bucket, bucket: bucket };

    // passengers
    eat(new RegExp('\\b(\\d{1,2}|' + NUM + ')\\s*(?:infants?|bab(?:y|ies)|shishu)\\b', 'g'), function (a) { out.infants = num(a[1]); out.paxGiven = true; });
    eat(new RegExp('\\b(\\d{1,2}|' + NUM + ')\\s*(?:child(?:ren)?|kids?|bac+h*c*h*[aeo]\\w*)\\b', 'g'), function (a) { out.children = num(a[1]); out.paxGiven = true; });
    eat(new RegExp('\\b(\\d{1,2}|' + NUM + ')\\s*(?:adults?|people|persons?|pax|passengers?|travell?ers?|logo?n?|jane|bande|yatri|tickets?|seats?|vyakti|guys|friends|dost|members?|of us|sawari)\\b', 'g'), function (a) {
      var n = num(a[1]); if (!n || n > 9) return false; out.adults = n; out.paxGiven = true;
    });
    eat(new RegExp('\\b(?:hum|we|family of)\\s+(\\d|' + NUM + ')\\b', 'g'), function (a) { var n = num(a[1]); if (!n) return false; out.adults = n; out.paxGiven = true; });
    eat(/\bboth of us\b|\bdono\b|\bcouple\b/g, function () { out.adults = 2; out.paxGiven = true; });
    eat(/\bakel[ae]\b|\balone\b|\bsolo\b|\bjust me\b/g, function () { out.adults = 1; out.paxGiven = true; });

    // a bare day of the month: "15 tarikh", "20 ko", "on the 15th", "15th"
    eat(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:tarikh|tareekh|tarik|ko)\b/g, function (a, off) { if (+a[1] < 1 || +a[1] > 31) return false; dates.push({ off: off, dom: +a[1] }); });
    eat(/\bon\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b/g, function (a, off) { if (+a[1] < 1 || +a[1] > 31) return false; dates.push({ off: off, dom: +a[1] }); });
    eat(/\b(\d{1,2})(?:st|nd|rd|th)\b/g, function (a, off) { if (+a[1] < 1 || +a[1] > 31) return false; dates.push({ off: off, dom: +a[1] }); });

    // words that mark the return date
    var backs = [];
    eat(/\b(?:returning|return|coming back|come back|back|wapsi|waapsi|wapas|vapas|vapsi|lautna|laut)\b/g, function (a, off, m) { backs.push([off, off + m.length]); wantsReturn = true; });

    // turn every date into a real one, in reading order
    dates.sort(function (a, b) { return a.off - b.off; });
    var ref = today;
    dates.forEach(function (e) {
      if (e.md) {
        var y = ref.y; e.date = { y: y, m: e.md.m, d: e.md.d };
        if (!valid(y, e.md.m, e.md.d) || cmp(e.date, ref) < 0) e.date = { y: y + 1, m: e.md.m, d: e.md.d };
      } else if (e.dom) {
        var t = { y: ref.y, m: ref.m, d: e.dom }, guard = 0;
        while ((!valid(t.y, t.m, t.d) || cmp(t, ref) < 0) && guard++ < 14) { t.m++; if (t.m > 12) { t.m = 1; t.y++; } }
        e.date = t;
      }
      ref = e.date;
    });
    function isBack(e, onlyBefore) {
      for (var i = 0; i < backs.length; i++) {
        if (e.off >= backs[i][1] && e.off - backs[i][1] <= 14) return true;                    // "return 20 jan"
        if (!onlyBefore && backs[i][0] > e.off && backs[i][0] - e.off <= 16) return true;      // "20 ko wapas"
      }
      return false;
    }
    if (dates.length === 1) {
      // "wapsi 20 ko" gives only the way back; "15 jan return" gives the way out and asks for a round trip
      if (isBack(dates[0], true)) out.ret = dates[0].date; else out.depart = dates[0].date;
    } else if (dates.length > 1) {
      var a0 = dates[0], a1 = dates[1];
      if (isBack(a0) && !isBack(a1)) { out.ret = a0.date; out.depart = a1.date; }
      else { out.depart = a0.date; out.ret = a1.date; }
      if (cmp(out.ret, out.depart) < 0) { var sw = out.ret; out.ret = out.depart; out.depart = sw; }
    }
    if (!out.depart && leaveIn !== null) out.depart = addDays(today, leaveIn);
    if (out.depart && !out.ret && stay) out.ret = addDays(out.depart, stay);
    if (out.oneWay) out.ret = null;
    out.wantsReturn = wantsReturn && !out.ret && !out.oneWay;

    // ---- places
    var toks = [], re = /\||[a-z0-9ऀ-ॿ]+/g, mm;
    while ((mm = re.exec(s))) toks.push(mm[0]);
    var places = [];
    for (var i = 0; i < toks.length; i++) {
      var hit = null, used = 0;
      for (var n = 3; n >= 1 && !hit; n--) {
        if (i + n > toks.length) continue;
        var part = toks.slice(i, i + n);
        if (part.indexOf('|') >= 0) continue;
        var phrase = part.join(' ');
        if (index.exact[phrase]) { hit = { code: index.exact[phrase] }; used = n; }
      }
      if (!hit && toks[i] !== '|') {
        var w = toks[i];
        if (HAS_DEV.test(w)) {
          var lat = translit(w);
          if (index.exact[lat]) hit = { code: index.exact[lat] };
          else { var f1 = fuzzyPlace(lat); if (f1) hit = { code: f1, guess: w }; }
        } else if (w.length === 3 && index.codes[w] && (caps[w] || (!STOP[w] && !HINGLISH[w] &&
            (!AMBIG3[w] || FROM_BEFORE[toks[i - 1]] || TO_BEFORE[toks[i - 1]] || FROM_AFTER[toks[i + 1]] || toks[i + 1] === 'to')))) {
          hit = { code: index.codes[w] };
        } else if (w.length >= 5 && !STOP[w] && !HINGLISH[w] && !/\d/.test(w)) {
          var f2 = fuzzyPlace(w); if (f2) hit = { code: f2, guess: w };
        }
        if (hit) used = 1;
      }
      if (hit) {
        hit.prev = toks[i - 1]; hit.next = toks[i + used]; hit.next2 = toks[i + used + 1];
        places.push(hit); i += used - 1;
      }
    }
    places.forEach(function (p) {
      if (FROM_AFTER[p.next] || FROM_BEFORE[p.prev]) p.role = 'from';
      else if (TO_BEFORE[p.prev] || TO_AFTER[p.next]) p.role = 'to';
    });
    places.forEach(function (p) { if (p.role && !out[p.role]) { out[p.role] = p.code; p.done = true; } });
    var free = places.filter(function (p) { return !p.done; });
    if (free.length === 1 && !out.from && !out.to && places.length === 1) { out.to = free[0].code; free = []; }
    free.forEach(function (p) {
      if (!out.from && p.code !== out.to) out.from = p.code;
      else if (!out.to && p.code !== out.from) out.to = p.code;
    });
    if (out.from && out.from === out.to) out.to = null;
    if (!out.from && out.to && opts.home && opts.home !== out.to) { out.from = opts.home; out.assumedFrom = true; }
    places.forEach(function (p) { if (p.guess && (p.code === out.from || p.code === out.to)) out.fuzzy.push({ typed: p.guess, code: p.code }); });

    out.depart = out.depart ? iso(out.depart) : null;
    out.ret = out.ret ? iso(out.ret) : null;
    return out;
  };

  SF.dates = { iso: iso, ymd: ymd, addDays: addDays, weekday: weekday,
    parse: function (str) { var p = String(str).split('-'); return { y: +p[0], m: +p[1], d: +p[2] }; } };
})(typeof window !== 'undefined' ? window : this);
