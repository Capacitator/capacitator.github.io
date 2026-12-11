/* Sasta: turns one typed line (English, Hindi or Hinglish) into a flight search.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved.

   No language model and no server. It is word lists, a few grammar rules and a typo matcher,
   so it runs in the browser, works offline and never sends what you type anywhere.

   SastaParse.parse("dilli se mumbai 25 dec 2 log", new Date())
     -> { lang, from, to, depart, ret, adults, children, infants, cabin, time, nonstop, missing }
*/
(function (root) {
  var Places = root.SastaPlaces || (typeof require !== 'undefined' ? require('./places.js') : null);

  // ---------- word lists ----------
  var MONTHS = {
    jan: 1, january: 1, janvari: 1, janwari: 1, 'जनवरी': 1,
    feb: 2, february: 2, farvari: 2, farwari: 2, 'फरवरी': 2,
    mar: 3, march: 3, 'मार्च': 3,
    apr: 4, april: 4, aprail: 4, 'अप्रैल': 4,
    may: 5, mai: 5, 'मई': 5,
    jun: 6, june: 6, 'जून': 6,
    jul: 7, july: 7, julai: 7, 'जुलाई': 7,
    aug: 8, august: 8, agast: 8, 'अगस्त': 8,
    sep: 9, sept: 9, september: 9, sitambar: 9, 'सितंबर': 9, 'सितम्बर': 9,
    oct: 10, october: 10, aktubar: 10, 'अक्टूबर': 10, 'अक्तूबर': 10,
    nov: 11, november: 11, navambar: 11, 'नवंबर': 11, 'नवम्बर': 11,
    dec: 12, december: 12, disambar: 12, disamber: 12, 'दिसंबर': 12, 'दिसम्बर': 12
  };
  var WEEKDAYS = {
    sun: 0, sunday: 0, ravivar: 0, raviwar: 0, itwar: 0, itvar: 0, 'रविवार': 0, 'इतवार': 0,
    mon: 1, monday: 1, somvar: 1, somwar: 1, 'सोमवार': 1,
    tue: 2, tues: 2, tuesday: 2, mangalvar: 2, mangalwar: 2, mangal: 2, 'मंगलवार': 2,
    wed: 3, wednesday: 3, budhvar: 3, budhwar: 3, budh: 3, 'बुधवार': 3,
    thu: 4, thur: 4, thurs: 4, thursday: 4, guruvar: 4, guruwar: 4, brihaspativar: 4, 'गुरुवार': 4, 'बृहस्पतिवार': 4,
    fri: 5, friday: 5, shukravar: 5, shukrawar: 5, shukrvar: 5, 'शुक्रवार': 5,
    sat: 6, saturday: 6, shanivar: 6, shaniwar: 6, 'शनिवार': 6
  };
  var NUMS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    a: 1, an: 1,
    ek: 1, 'do': 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, cheh: 6, chhah: 6,
    saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10,
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'छह': 6, 'छः': 6, 'छे': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10
  };
  var REL = {
    today: 0, aaj: 0, aj: 0, tonight: 0, 'आज': 0,
    tomorrow: 1, tmrw: 1, tmr: 1, tomm: 1, kal: 1, 'कल': 1,
    parso: 2, parson: 2, overmorrow: 2, 'परसों': 2, 'परसो': 2,
    narso: 3, tarso: 3, 'नरसों': 3
  };
  function set(s) { var o = {}; s.split(' ').forEach(function (w) { o[w] = 1; }); return o; }

  var ADULT_W = set('log logo logon logg people persons person adults adult pax passengers passenger travellers travelers traveller traveler bande banda jan jane jano tickets ticket tkt tkts seats seat sawari savari guys friends dost yatri लोग लोगों व्यक्ति यात्री टिकट टिकटें सवारी बड़े');
  var CHILD_W = set('bachche bachhe bache bacche bachcha baccha bacha kids kid children child bachchon बच्चे बच्चा बच्चों');
  var INFANT_W = set('infant infants baby babies शिशु');
  var FROM_AFTER = set('se say से');                       // "dilli se"
  var TO_AFTER = set('jana jaana jaane jane tak pahunchna जाना जाने तक पहुंचना'); // "mumbai jana hai"
  var TO_BEFORE = set('to till towards into');
  var FROM_BEFORE = set('from ex');
  var RETURN_W = set('return returning ret back wapas wapis vapas wapsi vapsi wapasi lautna lautenge laut returns वापस वापसी लौटना लौटेंगे');
  var UNTIL_W = set('tak till until upto तक');
  var NEXT_W = set('next agle agla agli aane अगले अगला अगली');
  var DAY_W = set('din days day dino nights night raat raate दिन दिनों रात रातें');
  var WEEK_W = set('week weeks hafta hafte hafton saptah हफ्ता हफ्ते सप्ताह');
  var HINGLISH = set('se ko ka ki ke hai hain hu hoon jana jaana chahiye kal parso aaj log liye wapas wapsi sasta sasti subah shaam sham raat din ek tak mujhe mujhko hum humko karna karo dikhao batao kitna kitne bhai yaar tarikh agle hafte bache dono akela akele seedha baje baad pehle');
  var MONTH_W = set('mahine mahina maheene maheena month mah महीने महीना माह');
  var THIS_W = set('is iss isi this current chalu इस इसी');
  var ANY_W = set('kabhi anytime flexible flexi whenever कभी');
  var IATA_BLOCK = set('per can man dad ham gay pat bah nag mad sea raj may mar sat sun mon');

  // Words that must never be read as a misspelt city.
  var VOCAB = {};
  [MONTHS, WEEKDAYS, NUMS, REL, ADULT_W, CHILD_W, INFANT_W, FROM_AFTER, TO_AFTER, TO_BEFORE, FROM_BEFORE,
    RETURN_W, UNTIL_W, NEXT_W, DAY_W, WEEK_W, HINGLISH, MONTH_W, THIS_W, ANY_W].forEach(function (o) { for (var k in o) VOCAB[k] = 1; });
  ('flight flights fare fares cheap cheapest sasta sasti booking book india indian please want need going travel trip ' +
   'morning evening afternoon night business first class economy premium direct nonstop stop stops family couple ' +
   'alone solo weekend month there after before around under price budget lowest deals deal offer offers ' +
   'airline airlines airport plane udaan with without other every would could should about their where which ' +
   'chahiye dikhao batao karna karni wali wala mujhe tarikh hafte mahine sabse cheapest lowest koi bhi kabhi mein main andar end start shuru aakhir').split(' ').forEach(function (w) { VOCAB[w] = 1; });

  // ---------- text clean-up ----------
  var DEV_DIGITS = '०१२३४५६७८९';
  function normalize(s) {
    s = String(s || '').toLowerCase();
    s = s.replace(/[०-९]/g, function (d) { return DEV_DIGITS.indexOf(d); });
    s = s.replace(/़/g, '').replace(/ँ/g, 'ं');   // drop nukta, chandrabindu -> anusvara
    s = s.replace(/[,;!?()\[\]{}"'`।|]+/g, ' ');
    s = s.replace(/(\d)(st|nd|rd|th)\b/g, '$1');
    s = s.replace(/\s*(?:→|->|=>|➜|>)\s*/g, ' to ');
    s = s.replace(/([^\d\s])[-–—]+([^\d\s])/g, '$1 $2');        // delhi-mumbai, but keep 25-12-2026
    s = s.replace(/(\d)\s*(am|pm)\b/g, '$1$2');
    s = s.replace(/(\d)([a-z\u0900-\u097f]{3,})/g, '$1 $2');      // 25dec, 1kabhi -> split the number off
    return s.replace(/\s+/g, ' ').trim();
  }
  function normAlias(s) { return normalize(s); }

  // ---------- place index ----------
  var ALIAS = {};      // "new delhi" -> "DEL"
  var FUZZY = [];      // single latin words, 5+ letters, for typo matching
  var MAXWORDS = 1;
  (function build() {
    if (!Places) return;
    Places.rows.forEach(function (r) {
      var names = [r[1].replace(/\s*\(.*\)/, '')].concat(r.slice(3));
      if (/\(/.test(r[1])) names.push(r[1].replace(/[()]/g, ''));
      names.forEach(function (n) {
        n = normAlias(n);
        if (!n) return;
        if (!ALIAS[n]) ALIAS[n] = r[0];
        var wc = n.split(' ').length;
        if (wc > MAXWORDS) MAXWORDS = wc;
        if (wc === 1 && /^[a-z]{5,}$/.test(n)) FUZZY.push([n, r[0]]);
      });
    });
    Places.rows.forEach(function (r) {
      var c = r[0].toLowerCase();
      if (!ALIAS[c] && !IATA_BLOCK[c] && !VOCAB[c]) ALIAS[c] = r[0];
    });
  })();

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var best = cur[0];
      for (j = 1; j <= b.length; j++) {
        var c = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prevprev[j - 2] + 1);
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      var prevprev = prev; prev = cur;
    }
    return prev[b.length];
  }
  function fuzzyCity(w) {
    if (!/^[a-z]{5,}$/.test(w) || VOCAB[w]) return null;
    var max = w.length >= 8 ? 2 : 1, best = null, bestD = max + 1;
    for (var i = 0; i < FUZZY.length; i++) {
      var n = FUZZY[i][0];
      if (n[0] !== w[0]) continue;
      var d = lev(w, n, max);
      if (d < bestD) { bestD = d; best = FUZZY[i][1]; }
    }
    return best;
  }

  // ---------- dates ----------
  function ymd(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }
  function mk(y, m, d) {
    var x = new Date(y, m - 1, d);
    return (x.getMonth() === m - 1 && x.getDate() === d) ? x : null;
  }
  // day + month with no year: the next time that date comes round
  function futureDM(d, m, today) {
    var x = mk(today.getFullYear(), m, d);
    if (!x) return null;
    if (x < today) x = mk(today.getFullYear() + 1, m, d);
    return x;
  }
  // a bare day number ("25 ko"): this month, or next month if it has passed
  function futureD(d, today) {
    var x = mk(today.getFullYear(), today.getMonth() + 1, d);
    if (!x || x < today) {
      var n = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      x = mk(n.getFullYear(), n.getMonth() + 1, d);
    }
    return x;
  }
  function fullYear(y) { y = +y; return y < 100 ? 2000 + y : y; }

  function num(tok) {
    if (/^\d{1,3}$/.test(tok)) return +tok;
    return NUMS.hasOwnProperty(tok) ? NUMS[tok] : null;
  }

  // ---------- main ----------
  function parse(text, now) {
    var today = startOfDay(now || new Date());
    var raw = String(text || '');
    var norm = normalize(raw);
    var t = norm ? norm.split(' ') : [];
    var used = [];
    var out = {
      text: raw, lang: 'en', from: null, to: null, depart: null, ret: null,
      adults: 1, children: 0, infants: 0, cabin: 'economy', time: null, nonstop: false,
      guessed: [], missing: []
    };
    function take(i, n) { for (var k = i; k < i + (n || 1); k++) used[k] = 1; }
    function free(i) { return i >= 0 && i < t.length && !used[i]; }

    // language
    var dev = (raw.match(/[ऀ-ॿ]/g) || []).length;
    var lat = (raw.match(/[a-z]/gi) || []).length;
    var hits = 0;
    t.forEach(function (w) { if (HINGLISH[w]) hits++; });
    out.lang = dev > 0 && dev >= lat ? 'hi' : (hits > 0 || dev > 0 ? 'hinglish' : 'en');

    // --- dates: every hit is { i (token index), date, kind } ---
    var dates = [];
    var i, m, w, n, d;
    for (i = 0; i < t.length; i++) {
      w = t[i];
      if (used[i]) continue;
      // 2026-12-25
      if ((m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(w))) {
        d = mk(+m[1], +m[2], +m[3]);
        if (d) { dates.push({ i: i, date: d }); take(i); continue; }
      }
      // 25/12/2026, 25-12-26, 25/12 (day first, the Indian way)
      if ((m = /^(\d{1,2})[-\/.](\d{1,2})(?:[-\/.](\d{2}|\d{4}))?$/.exec(w))) {
        d = m[3] ? mk(fullYear(m[3]), +m[2], +m[1]) : futureDM(+m[1], +m[2], today);
        if (d) { dates.push({ i: i, date: d }); take(i); continue; }
      }
      // 25 dec [2026]  /  25 se 30 dec handled below through the month carry
      if (/^\d{1,2}$/.test(w) && MONTHS[t[i + 1]]) {
        var yr = /^\d{4}$/.test(t[i + 2] || '') ? +t[i + 2] : null;
        d = yr ? mk(yr, MONTHS[t[i + 1]], +w) : futureDM(+w, MONTHS[t[i + 1]], today);
        if (d) { dates.push({ i: i, n: yr ? 3 : 2, date: d }); take(i, yr ? 3 : 2); continue; }
      }
      // dec 25 [2026]
      if (MONTHS[w] && /^\d{1,2}$/.test(t[i + 1] || '') && !ADULT_W[t[i + 2]] && !CHILD_W[t[i + 2]] && !INFANT_W[t[i + 2]]) {
        var yr2 = /^\d{4}$/.test(t[i + 2] || '') ? +t[i + 2] : null;
        d = yr2 ? mk(yr2, MONTHS[w], +t[i + 1]) : futureDM(+t[i + 1], MONTHS[w], today);
        if (d) { dates.push({ i: i, n: yr2 ? 3 : 2, date: d }); take(i, yr2 ? 3 : 2); continue; }
      }
      // day after tomorrow
      if (w === 'day' && t[i + 1] === 'after' && (t[i + 2] === 'tomorrow' || t[i + 2] === 'tmrw')) {
        dates.push({ i: i, n: 3, date: addDays(today, 2) }); take(i, 3); continue;
      }
      // aaj, kal, parso, tomorrow
      if (REL.hasOwnProperty(w)) {
        dates.push({ i: i, date: addDays(today, REL[w]) }); take(i); continue;
      }
      // weekend
      if (w === 'weekend' || w === 'वीकेंड') {
        var sat = (6 - today.getDay() + 7) % 7;
        if (NEXT_W[t[i - 1]]) sat += 7;
        dates.push({ i: i, date: addDays(today, sat) }); take(i);
        if (NEXT_W[t[i - 1]] || t[i - 1] === 'this' || t[i - 1] === 'is' || t[i - 1] === 'इस') take(i - 1);
        continue;
      }
      // friday, shukravar, next friday, agle shukravar
      if (WEEKDAYS.hasOwnProperty(w) && !ADULT_W[t[i + 1]]) {   // "sat log" is seven people, not Saturday
        var diff = (WEEKDAYS[w] - today.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        if (NEXT_W[t[i - 1]] && free(i - 1)) {
          // "next friday" = the Friday of next week
          var toMon = (8 - today.getDay()) % 7 || 7;
          diff = toMon + ((WEEKDAYS[w] + 6) % 7);
          take(i - 1);
        }
        dates.push({ i: i, date: addDays(today, diff) }); take(i); continue;
      }
      // next week, agle hafte
      if (WEEK_W[w] && NEXT_W[t[i - 1]]) {
        dates.push({ i: i, date: addDays(today, 7), soft: true }); take(i - 1, 2); continue;
      }
    }
    // "25 se 30 dec": the first number borrows the month of the date right after it
    for (i = 0; i < t.length; i++) {
      if (used[i] || !/^\d{1,2}$/.test(t[i]) || +t[i] < 1 || +t[i] > 31) continue;
      var link = t[i + 1];
      if ((FROM_AFTER[link] || link === 'to' || link === '-' || UNTIL_W[link]) && used[i + 2]) {
        var nx = null;
        dates.forEach(function (x) { if (x.i === i + 2) nx = x; });
        if (nx) {
          d = mk(nx.date.getFullYear(), nx.date.getMonth() + 1, +t[i]);
          if (d && d > nx.date) d = mk(nx.date.getFullYear(), nx.date.getMonth(), +t[i]) || d;
          if (d) { dates.push({ i: i, date: d }); take(i, 2); }
        }
      }
    }
    // "25 tarikh", "25 ko", "25 को", "on 25"
    for (i = 0; i < t.length; i++) {
      if (used[i] || !/^\d{1,2}$/.test(t[i]) || +t[i] < 1 || +t[i] > 31) continue;
      var nxt = t[i + 1], prv = t[i - 1];
      if (nxt === 'tarikh' || nxt === 'tareekh' || nxt === 'तारीख' || nxt === 'ko' || nxt === 'को' || prv === 'on') {
        d = futureD(+t[i], today);
        if (d) { var dn = (nxt === 'ko' || nxt === 'को' || /^tar|^तारीख/.test(nxt || '')) ? 2 : 1; dates.push({ i: i, n: dn, date: d }); take(i, dn); }
      }
    }
    // --- "is mahine 15", "agle mahine", "january mein kabhi bhi", "anytime" ---
    var mctx = null, mAt = -1, any = false;
    function countWord(k) { var x = t[k + 1]; return ADULT_W[x] || CHILD_W[x] || INFANT_W[x] || DAY_W[x] || WEEK_W[x] || x === 'baje' || x === 'बजे'; }
    for (i = 0; i < t.length; i++) {
      w = t[i];
      if (ANY_W[w] || (w === 'any' && /^(day|date|time|din)$/.test(t[i + 1] || '')) || ((w === 'koi' || w === 'कोई') && (t[i + 1] === 'bhi' || t[i + 1] === 'भी'))) any = true;
      if (used[i]) continue;
      if (MONTH_W[w] && (THIS_W[t[i - 1]] || NEXT_W[t[i - 1]])) {
        var base = new Date(today.getFullYear(), today.getMonth() + (NEXT_W[t[i - 1]] ? 1 : 0), 1);
        mctx = { y: base.getFullYear(), m: base.getMonth() + 1, named: !NEXT_W[t[i - 1]] ? 'this' : 'next' }; mAt = i; take(i - 1, 2);
      } else if (MONTHS[w] && w !== 'may' && w !== 'mar' && w !== 'mai' || (MONTHS[w] && /^(in|mein|main|me|में)$/.test((t[i - 1] || '') + '|' + (t[i + 1] || '')) )) {
        var fm = futureDM(1, MONTHS[w], new Date(today.getFullYear(), today.getMonth(), 1));
        if (fm) { mctx = { y: fm.getFullYear(), m: MONTHS[w] }; mAt = i; take(i); }
      }
    }
    if (mctx && !any) {
      // a day number sitting next to the month words: "is mahine 15", "15 is mahine", "agle mahine 5 ko"
      var dayAt = -1;
      for (i = Math.max(0, mAt - 3); i <= Math.min(t.length - 1, mAt + 2); i++) {
        if (!used[i] && /^\d{1,2}$/.test(t[i]) && +t[i] >= 1 && +t[i] <= 31 && !countWord(i)) { dayAt = i; if (i > mAt) break; }
      }
      for (i = 0; i < dates.length && dayAt < 0; i++) {
        // the day was already read on its own ("5 ko"); move it into the month that was named
        if (Math.abs(dates[i].i - mAt) <= 3) { var moved = mk(mctx.y, mctx.m, dates[i].date.getDate()); if (moved) { dates[i].date = moved; mctx.done = true; } }
      }
      if (dayAt >= 0) {
        d = mk(mctx.y, mctx.m, +t[dayAt]);
        if (d && d < today && mctx.named === 'this') { d = futureD(+t[dayAt], today); out.guessed.push('That day has passed this month, so I used next month.'); }
        if (d) { dates.push({ i: dayAt, date: d }); take(dayAt); mctx.done = true; }
      }
    }
    // a lone number and no other date: "raipur delhi 15"
    if (!dates.length && !mctx && !any) {
      for (i = 0; i < t.length; i++) {
        if (!used[i] && /^\d{1,2}$/.test(t[i]) && +t[i] >= 1 && +t[i] <= 31 && !countWord(i) && t[i - 1] !== 'hum' && t[i - 1] !== 'of' && t[i - 1] !== 'हम') {
          d = futureD(+t[i], today); if (d) { dates.push({ i: i, date: d }); take(i); break; }
        }
      }
    }
    // no fixed day: search the whole month
    if (!dates.length && (any || (mctx && !mctx.done))) {
      if (!mctx) {
        var left = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate();
        var b2 = new Date(today.getFullYear(), today.getMonth() + (left < 5 ? 1 : 0), 1);
        mctx = { y: b2.getFullYear(), m: b2.getMonth() + 1 };
      }
      var first = mk(mctx.y, mctx.m, 1), last = new Date(mctx.y, mctx.m, 0);
      if (first <= today) first = addDays(today, 1);
      if (first > last) first = last;
      out.flex = { month: mctx.y + '-' + ('0' + mctx.m).slice(-2), from: ymd(first), to: ymd(last) };
      // a stand-in day so every site has something to open: about a week in, never past month end
      var mid = addDays(first, 7); if (mid > last) mid = first;
      dates.push({ i: mAt >= 0 ? mAt : 0, date: mid });
      for (i = 0; i < t.length; i++) if (!used[i] && /^\d{1,2}$/.test(t[i]) && !countWord(i)) take(i);   // stray "1" in "1kabhi bhi"
    }
    dates.sort(function (a, b) { return a.i - b.i; });

    // --- trip length: "5 din ke liye", "for 5 days", "ek hafte ke liye" ---
    var stay = null;
    for (i = 0; i < t.length; i++) {
      if (used[i]) continue;
      n = num(t[i]);
      if (n === null || used[i + 1]) continue;
      if (DAY_W[t[i + 1]]) { stay = n; take(i, 2); }
      else if (WEEK_W[t[i + 1]]) { stay = n * 7; take(i, 2); }
    }

    // --- people ---
    var adults = null, kids = 0, infants = 0, familyOf = null;
    for (i = 0; i < t.length; i++) {
      if (used[i]) continue;
      w = t[i];
      n = num(w);
      if (n !== null && n > 0 && n < 10 && !used[i + 1]) {
        var nw = t[i + 1];
        if (ADULT_W[nw]) { adults = (adults || 0) + n; take(i, 2); continue; }
        if (CHILD_W[nw]) { kids += n; take(i, 2); continue; }
        if (INFANT_W[nw]) { infants += n; take(i, 2); continue; }
      }
      if ((w === 'hum' || w === 'हम' || w === 'we') && !used[i + 1]) {
        var k = num(t[i + 1]) !== null ? i + 1 : (t[i + 1] === 'are' && num(t[i + 2]) !== null ? i + 2 : -1);
        if (k > 0 && !used[k] && num(t[k]) < 10) { adults = num(t[k]); take(i, k - i + 1); continue; }
      }
      if (w === 'family' && t[i + 1] === 'of' && num(t[i + 2]) !== null) { familyOf = num(t[i + 2]); take(i, 3); continue; }
      if (w === 'akela' || w === 'akele' || w === 'akeli' || w === 'alone' || w === 'solo' || w === 'अकेला' || w === 'अकेले' || w === 'अकेली') { adults = 1; take(i); continue; }
      if (w === 'couple' || w === 'dono' || w === 'दोनों') { adults = 2; take(i); continue; }
    }
    if (familyOf !== null) adults = Math.max(1, familyOf - kids - infants);
    out.adults = adults || 1; out.children = kids; out.infants = infants;
    if (adults === null && familyOf === null) out.guessed.push('people');

    // --- cabin, time of day, non-stop ---
    for (i = 0; i < t.length; i++) {
      w = t[i];
      if (w === 'business' || w === 'बिजनेस') out.cabin = 'business';
      else if (w === 'first' && t[i + 1] === 'class') out.cabin = 'first';
      else if (w === 'premium') out.cabin = 'premium';
      if (w === 'nonstop' || w === 'direct' || w === 'seedha' || w === 'seedhi' || w === 'सीधी' || w === 'सीधा' || (w === 'non' && t[i + 1] === 'stop')) out.nonstop = true;
      if (used[i]) continue;
      if (w === 'morning' || w === 'subah' || w === 'savere' || w === 'सुबह' || w === 'सवेरे') out.time = 'morning';
      else if (w === 'afternoon' || w === 'dopahar' || w === 'dopeher' || w === 'दोपहर') out.time = 'afternoon';
      else if (w === 'evening' || w === 'shaam' || w === 'sham' || w === 'शाम') out.time = 'evening';
      else if (w === 'night' || w === 'raat' || w === 'रात' || w === 'redeye') out.time = 'night';
      else if ((m = /^(\d{1,2})(?::(\d{2}))?(am|pm)$/.exec(w))) out.time = m[1] + (m[2] ? ':' + m[2] : '') + ' ' + m[3];
      else if (/^\d{1,2}$/.test(w) && (t[i + 1] === 'baje' || t[i + 1] === 'बजे')) { out.time = w + ' baje'; take(i, 2); }
    }

    // --- places ---
    var spots = [];
    for (i = 0; i < t.length; i++) {
      if (used[i]) continue;
      var hit = null, len = 0;
      for (n = Math.min(MAXWORDS, t.length - i); n >= 1 && !hit; n--) {
        var ok = true;
        for (var q = i; q < i + n; q++) if (used[q]) ok = false;
        if (!ok) continue;
        var phrase = t.slice(i, i + n).join(' ');
        if (ALIAS[phrase]) { hit = ALIAS[phrase]; len = n; }
      }
      var fuzzy = false;
      if (!hit) { hit = fuzzyCity(t[i]); len = 1; fuzzy = !!hit; }
      if (hit) { spots.push({ i: i, end: i + len - 1, code: hit, fuzzy: fuzzy }); take(i, len); i += len - 1; }
    }
    // the same airport named twice ("delhi ncr") counts once
    spots = spots.filter(function (s, k) { return k === 0 || spots[k - 1].code !== s.code; });

    var from = null, to = null;
    spots.forEach(function (s) {
      var before = t[s.i - 1], after = t[s.end + 1], after2 = t[s.end + 2];
      if (FROM_BEFORE[before] || FROM_AFTER[after]) s.role = 'from';
      else if (TO_BEFORE[before] || TO_AFTER[after] || after === 'ke' && (after2 === 'liye' || after2 === 'lie') ||
               after === 'के' && after2 === 'लिए' || after === 'ka' && ADULT_W[after2] || after === 'की' || after === 'का' && after2 === 'टिकट') s.role = 'to';
    });
    spots.forEach(function (s) { if (s.role === 'from' && !from) from = s; });
    spots.forEach(function (s) { if (s.role === 'to' && !to && s !== from) to = s; });
    spots.forEach(function (s) {
      if (s === from || s === to) return;
      if (!from) from = s; else if (!to) to = s;
    });
    // one city only: it is where you are going; the page fills "from" with your home airport
    if (from && !to && from.role !== 'from') { to = from; from = null; }

    function place(s) { var p = Places.byCode[s.code]; return { code: p.code, city: p.city, country: p.country, fuzzy: s.fuzzy }; }
    if (from) out.from = place(from);
    if (to) out.to = place(to);

    // --- which date is which ---
    var dep = null, ret = null;
    // A "return" word belongs to the date that follows it ("wapsi 30 ko"); if none follows, to the one before ("30 ko wapas").
    for (i = 0; i < t.length; i++) {
      if (!RETURN_W[t[i]] && !UNTIL_W[t[i]]) continue;
      var nextD = null, prevD = null;
      dates.forEach(function (x) {
        var e = x.i + (x.n || 1) - 1;
        if (x.i > i && x.i - i <= 3 && !nextD) nextD = x;
        if (e < i && i - e <= 2) prevD = x;
      });
      if (UNTIL_W[t[i]]) { if (prevD) prevD.back = true; }
      else if (nextD) nextD.back = true;
      else if (prevD) prevD.back = true;
    }
    dates.forEach(function (x) { if (!x.back && !dep) dep = x; });
    dates.forEach(function (x) { if (x !== dep && !ret && (x.back || dep)) ret = x; });
    if (dep && ret && ret.date < dep.date) {
      // "25 dec to 2 jan" style wrap, or dates given in reverse
      var bumped = mk(ret.date.getFullYear() + 1, ret.date.getMonth() + 1, ret.date.getDate());
      if (bumped && (bumped - dep.date) / 864e5 < 200) ret = { date: bumped }; else { var sw = dep; dep = ret; ret = sw; }
    }
    if (dep) out.depart = ymd(dep.date);
    if (ret) out.ret = ymd(ret.date);
    if (dep && !ret && stay) out.ret = ymd(addDays(dep.date, stay));
    out.stay = stay;

    if (!out.to) out.missing.push('to');
    if (!out.from) out.missing.push('from');
    if (!out.depart) out.missing.push('depart');
    return out;
  }

  var api = { parse: parse, normalize: normalize, ymd: ymd };
  root.SastaParse = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : this);
