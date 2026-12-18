// Tests for Sasta saman: the maths and price log (track.js), the page logic (../js/shopapp.js, on a tiny fake page)
// and the offline worker (sw.js, on fake caches). No Node on this Mac, so this runs on the JavaScript engine that ships with macOS:
//   cd site/sasta/saman && /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc saman.test.js
// Copyright (c) 2026 Sufal Chhabra. All rights reserved.
load('../js/shop.js');
load('track.js');
var S = this.SastaShop, T = this.SastaTrack, n = 0, fails = [];
function eq(got, want, what) { n++; if (JSON.stringify(got) !== JSON.stringify(want)) fails.push(what + '\n    got  ' + JSON.stringify(got) + '\n    want ' + JSON.stringify(want)); }
function memory() { var m = {}; return { getItem: function (k) { return m.hasOwnProperty(k) ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, raw: m }; }

// money
eq(T.inr(99), '₹99', 'inr whole');
eq(T.inr(54.96), '₹55', 'inr rounds to a clean rupee');
eq(T.inr(7.25), '₹7.3', 'inr one decimal under 100');
eq(T.inr(220.4), '₹220', 'inr whole rupees above 100');
eq(T.inr(129900), '₹1,29,900', 'inr Indian commas');
eq(T.inr(12345678), '₹1,23,45,678', 'inr crore commas');
eq(T.num('₹1,299'), 1299, 'num strips rupee sign and commas');
eq(T.num('२४५'), 245, 'num reads Devanagari digits');
eq([T.num(''), T.num('abc'), T.num(-5), T.num(null)], [0, 0, 0, 0], 'num of junk is 0');

// sizes
eq(T.parseSize('5 kg'), { size: 5, unit: 'kg' }, 'size 5 kg');
eq(T.parseSize('450g'), { size: 450, unit: 'g' }, 'size 450g');
eq(T.parseSize('1.5 l'), { size: 1.5, unit: 'l' }, 'size 1.5 l');
eq(T.parseSize('750ML'), { size: 750, unit: 'ml' }, 'size 750ML');
eq(T.parseSize('1 dozen'), { size: 12, unit: 'pc' }, 'a dozen is 12 pieces');
eq(T.parseSize('2 pack'), { size: 2, unit: 'pc' }, 'packs count as pieces');
eq(T.parseSize('6x200ml'), { size: 1200, unit: 'ml' }, 'multipack');
eq(T.parseSize('५ किलो'), { size: 5, unit: 'kg' }, 'Hindi size');
eq(T.parseSize('5'), { size: 5, unit: '' }, 'bare number has no unit');
eq([T.parseSize(''), T.parseSize('kg'), T.parseSize('5 bananas'), T.parseSize('0 kg')], [null, null, null, null], 'bad sizes');
['1 kg', '5 kg', '500 g', '1 l', '750 ml', '1 dozen', '2 pack', '6 pc', '0.5 kg'].forEach(function (q) { n++; if (!T.parseSize(q)) fails.push('parseSize cannot read the parser quantity ' + q); });

// per-unit maths: (price + fees) / pack size
eq(T.perUnit(99, 0, 450, 'g'), { per: 220, base: 'kg', qty: 0.45 }, '99 for 450 g is 220 per kg');
eq(T.perUnit(189, 0, 1, 'kg'), { per: 189, base: 'kg', qty: 1 }, '189 for 1 kg');
eq(T.perUnit(99, 30, 450, 'g').per, 129000 / 450, 'fees are added before dividing');
eq(T.perUnit(68, 0, 500, 'ml'), { per: 136, base: 'l', qty: 0.5 }, 'ml to litre');
eq(T.perUnit(84, 0, 12, 'pc'), { per: 7, base: 'pc', qty: 12 }, 'per piece');
eq(T.perUnit(100, 0, 4, ''), { per: 25, base: '', qty: 4 }, 'no unit: per unit as typed');
eq([T.perUnit(0, 0, 5, 'kg'), T.perUnit(100, 0, 0, 'kg'), T.perUnit(100, 0, 5, 'constructor').base], [null, null, ''], 'no price or no size means no per-unit price');
eq(T.perText(220, 'kg') + ' ' + T.perText(136, 'l') + ' ' + T.perText(7, 'pc') + ' ' + T.perText(25, ''), '₹220/kg ₹136/litre ₹7/piece ₹25/unit', 'perText');
eq(T.packText({ price: 245, fee: 25, size: 5, unit: 'kg' }), '₹245 + ₹25 fees for 5 kg', 'packText');
eq(T.packText({ price: 245, fee: 0, size: 0, unit: '' }), '₹245', 'packText price only');

// ranking
var r = T.rank([{ key: 'a', name: 'Pack A', price: 99, size: 450, unit: 'g' }, { key: 'b', name: 'Pack B', price: 189, size: 1, unit: 'kg' }]);
eq([r.perUnit, r.base, r.note], [true, 'kg', ''], 'rank per kg');
eq(r.rows.map(function (x) { return x.name + ' ' + x.score; }), ['Pack B 189', 'Pack A 220'], 'the bigger pack wins per kg');
eq(Math.round(r.rows[1].more * 100) / 100, 13.95, 'extra money for the same 450 g');
eq(T.bits(r, 0), ['₹189 for 1 kg.'], 'bits best');
eq(T.bits(r, 1), ['₹99 for 450 g.', '₹14 more than Pack B for the same amount.'], 'bits second');
eq(T.perLabel(r), 'per kg', 'perLabel');
r = T.rank([{ key: 'a', name: 'A', price: 245, fee: 25, size: 5, unit: 'kg' }, { key: 'b', name: 'B', price: 260, size: 5, unit: 'kg' }]);
eq(r.rows.map(function (x) { return x.key + ' ' + x.score; }), ['b 52', 'a 54'], 'fees change the winner');
eq(T.bits(r, 1), ['₹245 plus ₹25 fees.', '₹270 for 5 kg.', '₹10 more than B for the same amount.'], 'bits with fees');
r = T.rank([{ key: 'a', name: 'A', price: 245, size: 5, unit: 'kg' }, { key: 'b', name: 'B', price: 240 }]);
eq([r.perUnit, r.note, r.rows[0].key, r.rows[1].more], [false, 'size', 'b', 5], 'a missing size falls back to total price');
r = T.rank([{ key: 'a', name: 'A', price: 50, size: 1, unit: 'kg' }, { key: 'b', name: 'B', price: 40, size: 1, unit: 'l' }]);
eq([r.perUnit, r.note, r.rows[0].key], [false, 'mixed', 'b'], 'kg against litres falls back to total price');
r = T.rank([{ key: 'a', name: 'A', price: 0, size: 1, unit: 'kg' }, { key: 'b', name: 'B', price: 40 }]);
eq([r.rows.length, r.perUnit, r.note, T.bits(r, 0)], [1, false, '', []], 'rows without a price are left out');
r = T.rank([{ key: 'a', name: 'A', price: 100, size: 1, unit: 'kg' }, { key: 'b', name: 'B', price: 50, size: 500, unit: 'g' }]);
eq([r.rows[0].key, T.bits(r, 1)[1]], ['b', 'Same as B.'], 'a tie says so, and the smaller bill goes first');
eq(T.rank([]).rows.length + T.rank(null).rows.length, 0, 'empty rank');

// dates
eq(T.today(new Date(2026, 11, 3)), '2026-12-03', 'today is the local date');
eq([T.dayText('2026-12-03', '2026-12-12'), T.dayText('2025-11-30', '2026-12-12'), T.dayText('2026-12-12'), T.dayText('nope')], ['3 Dec', '30 Nov 2025', '12 Dec 2026', ''], 'dayText');

// the log
var d = T.blank();
eq(T.put(d, { item: 'Atta', q: 'atta 5 kg', store: 'blinkit', name: 'Blinkit', price: 245, fee: 25, size: 5, unit: 'kg', date: '2026-12-03', t: 100 }),
  { item: 'atta', q: 'atta 5 kg', store: 'blinkit', name: 'Blinkit', price: 245, fee: 25, size: 5, unit: 'kg', per: 54, base: 'kg', date: '2026-12-03', t: 100 }, 'put saves item, store, pack, price, per-unit price and date');
T.put(d, { item: 'atta', q: 'atta 5 kg', store: 'zepto', name: 'Zepto', price: 235, size: 5, unit: 'kg', date: '2026-12-03', t: 101 });
T.put(d, { item: 'atta', q: 'atta 10 kg', store: 'dmart', name: 'DMart Ready', price: 440, size: 10, unit: 'kg', date: '2026-12-10', t: 200 });
T.put(d, { item: 'atta', q: 'atta 10 kg', store: 'blinkit', name: 'Blinkit', price: 250, size: 5, unit: 'kg', date: '2026-12-12', t: 300 });
eq(d.log.length, 4, 'four prices');
T.put(d, { item: 'atta', q: 'atta 5 kg', store: 'blinkit', name: 'Blinkit', price: 248, size: 5, unit: 'kg', date: '2026-12-12', t: 301 });
eq([d.log.length, T.history(d, 'atta')[0].price], [4, 248], 'same item + store + day replaces, it does not pile up');
eq([T.put(d, { item: 'atta', store: 'x', price: 0, date: '2026-12-12' }), T.put(d, { item: '', store: 'x', price: 5, date: '2026-12-12' }), T.put(d, { item: 'a', store: 'x', price: 5, date: '12/12/2026' }), T.put(d, null)], [null, null, null, null], 'bad prices are refused');
eq([T.put(T.blank(), { item: 'a', store: 's', price: 5, date: '2026-13-45' }), T.put(T.blank(), { item: {}, store: 's', price: 5, date: '2026-12-12' }), T.put(T.blank(), { item: 'a', store: 's', price: 1e12, date: '2026-12-12' })], [null, null, null], 'an impossible date, an item that is not text and an absurd price are refused');
eq([T.rank([{ key: 'a', name: 'A', price: 1e308, fee: 1e308, size: 1, unit: 'kg' }, { key: 'b', name: 'B', price: 5, size: 1, unit: 'kg' }]).rows.map(function (x) { return x.key; }), T.unpack('1e300_1kg'), T.inr(1e21), T.inr(Infinity)], [['b'], null, '₹1e+21', '₹Infinity'], 'absurd numbers are left out of the ranking and never break the rupee text');
eq(T.clean({ log: [], list: [null, 5, { item: {} }, { item: 'ghee' }] }).list.map(function (l) { return l.item; }), ['5', 'ghee'].slice(1), 'a list row that is not text is dropped');
var st = T.stats(T.history(d, 'atta'));
eq([st.count, st.by, st.base, st.last.store, st.last.date, st.lowest.store, st.lowest.per], [4, 'per', 'kg', 'blinkit', '2026-12-12', 'dmart', 44], 'stats: last and lowest per kg');
eq(T.lastLine(st, '2026-12-12'), '₹248 for 5 kg at Blinkit, 12 Dec (₹49.6/kg)', 'lastLine');
eq(T.lowLine(st, '2026-12-12'), '₹44/kg at DMart Ready, 10 Dec (₹440 for 10 kg)', 'lowLine');
T.put(d, { item: 'boat earbuds', q: 'boat earbuds 1500 tak', store: 'amazon', name: 'Amazon', price: 1299, date: '2026-12-11', t: 250 });
T.put(d, { item: 'boat earbuds', q: 'boat earbuds 1500 tak', store: 'flipkart', name: 'Flipkart', price: 1199, fee: 40, date: '2026-12-11', t: 251 });
st = T.stats(T.history(d, 'boat earbuds'));
eq([st.by, st.lowest.store, T.lowLine(st, '2026-12-12'), T.lastLine(st, '2026-12-12')], ['total', 'flipkart', '₹1,199 + ₹40 fees at Flipkart, 11 Dec', '₹1,199 + ₹40 fees at Flipkart, 11 Dec'], 'stats without sizes use the total');
eq(T.stats([]), null, 'no prices, no stats');
T.note(d, 'Milk', 'doodh 1 litre', 50);
eq(T.items(d).map(function (it) { return it.item + ':' + it.rows.length + ':' + it.q; }), ['atta:4:atta 5 kg', 'boat earbuds:2:boat earbuds 1500 tak', 'milk:0:doodh 1 litre'], 'meri list, newest first, with the last sentence typed');
eq(T.items(d)[2].stats, null, 'a listed item with no price yet');
eq([T.drop(d, 'atta', 'zepto', '2026-12-03'), T.history(d, 'atta').length], [1, 3], 'drop one price');
var mem = memory();
eq(T.write(mem, d), true, 'write');
eq(Object.keys(mem.raw), ['sasta.saman.log.v1'], 'the one storage key');
eq(T.read(mem), d, 'read gives back what was written');
eq(T.read(memory()), T.blank(), 'nothing saved reads as blank');
mem.setItem(T.KEY, '{not json'); eq(T.read(mem), T.blank(), 'broken storage reads as blank');
eq(T.write({ setItem: function () { throw new Error('full'); } }, d), false, 'a full or blocked storage says so');
eq([T.forget(d, 'boat earbuds'), T.items(d).length], [2, 2], 'forget removes the item and its prices');

// import and export
var other = { app: 'sasta-saman', v: 1, shop: 'Sharma Kirana', list: [{ item: 'sugar', q: 'chini 1 kilo', t: 5 }], log: [
  { item: 'atta', q: 'atta 5 kg', store: 'blinkit', name: 'Blinkit', price: 240, size: 5, unit: 'kg', date: '2026-12-12', t: 999 },
  { item: 'atta', q: 'atta 5 kg', store: 'dmart', name: 'DMart Ready', price: 1, size: 10, unit: 'kg', date: '2026-12-10', t: 1 },
  { item: 'atta', q: 'atta 5 kg', store: 'local', name: 'Sharma Kirana', price: 230, size: 5, unit: 'kg', date: '2026-12-11', t: 500 },
  { item: 'bad', store: 'x', price: 'free', date: '2026-12-11' }, 'junk', null] };
eq(T.merge(d, other), { added: 1, updated: 1, same: 1, skipped: 3, items: 1 }, 'merge counts');
eq([T.history(d, 'atta')[0].price, d.shop, T.items(d).map(function (it) { return it.item; })], [240, 'Sharma Kirana', ['atta', 'milk', 'sugar']], 'merge keeps the newer copy');
eq([T.merge(d, { log: [] }), T.merge(d, 'x'), T.merge(d, null), T.merge(d, { app: 'sasta-saman' })], [null, null, null, null], 'a wrong file is refused');
eq(T.merge(T.blank(), [{ item: 'salt', store: 'zepto', price: 28, size: 1, unit: 'kg', date: '2026-12-01' }]).added, 1, 'a bare array of prices is fine');
var c = T.clean({ log: [{ item: '<b>x</b>', store: 'S', price: '12', unit: 'toString', size: 2, date: '2026-01-01' }, { item: '__proto__', store: 'constructor', price: 3, date: '2026-01-02' }] });
eq([c.log[0].item, c.log[0].unit, c.log[0].per, c.log[0].base, c.list.length, T.items(c).length], ['<b>x</b>', '', 6, '', 2, 2], 'clean keeps odd text as plain text and drops unknown units');
var big = T.blank(), i;
for (i = 0; i < T.MAX + 20; i++) T.put(big, { item: 'x' + i, store: 's', price: 1, date: '2026-12-12', t: i });
eq([big.log.length, big.log.some(function (e) { return e.t < 20; })], [T.MAX, false], 'the log is capped, oldest go first');

// stores named in the line
function pick(s) { var p = T.pickStores(s); return p.ids.join(',') + '|' + p.text; }
eq(pick('atta 5 kg blinkit vs zepto vs instamart'), 'blinkit,zepto,instamart|atta 5 kg', 'three stores');
eq(pick('Blinkit vs Zepto vs Instamart price atta'), 'blinkit,zepto,instamart|price atta', 'store names first');
eq(pick('blinkit ya zepto, doodh 1 litre'), 'blinkit,zepto|doodh 1 litre', 'ya and a comma');
eq(pick('iphone 16 amazon vs flipkart'), 'amazon,flipkart|iphone 16', 'two shops');
eq(pick('compare 1 kg sugar on bigbasket and jiomart'), 'bigbasket,jiomart|1 kg sugar', 'compare ... on ... and ...');
eq(pick('swiggy instamart vs big basket maggi'), 'instamart,bigbasket|maggi', 'two-word names');
eq(pick('blinkit par atta ka rate'), 'blinkit|atta ka rate', 'one store with par');
eq(pick('amazon echo dot'), '|amazon echo dot', 'one bare name is left alone');
eq(pick('salt & pepper'), '|salt & pepper', 'no store, nothing changes');
eq(pick('ब्लिंकिट या ज़ेप्टो आटा 5 किलो'), 'blinkit,zepto|आटा 5 किलो', 'Hindi names');
eq(pick('dmart vs jiomart'), 'dmart,jiomart|', 'stores only');
eq(pick(''), '|', 'empty line');
var ids = S.STORES.map(function (s) { return s.id; });
['atta 5 kg blinkit vs zepto vs instamart', 'iphone 16 amazon vs flipkart', 'swiggy instamart vs big basket maggi', 'tata 1mg ya pharmeasy dolo 650', 'nykaa vs myntra lipstick', 'croma vs reliance digital vs vijay sales tv', 'tata cliq vs ajio vs meesho kurta', 'swiggy vs zomato biryani', 'google shopping vs d mart atta']
  .forEach(function (s) { T.pickStores(s).ids.forEach(function (id) { n++; if (ids.indexOf(id) < 0) fails.push('pickStores gave an id that shop.js does not have: ' + id); }); });

// the item, from the real parser
function item(s) { return T.itemOf(S.parse(T.pickStores(s).text)); }
eq([item('mujhe 5 kg atta chahiye'), item('आटा 5 किलो'), item('atta 10kg blinkit vs zepto'), item('sabse sasta atta kahan milega')], ['atta', 'atta', 'atta', 'atta'], 'one item however it is typed');
eq([item('amul butter 500g'), item('दूध 1 लीटर'), item('1 dozen eggs'), item('2 packet maggi'), item('iphone 16 128gb ka price'), item('maggi 2 minute 2 packet'), item('5 kg')], ['amul butter', 'milk', 'eggs', 'maggi', 'iphone 16 128gb', 'maggi 2 minute', '5 kg'], 'itemOf');
eq(T.parseSize(S.parse('aadha kilo paneer').qty), { size: 0.5, unit: 'kg' }, 'the parser quantity becomes the default pack size');

// result links
eq(T.pack({ price: 245, size: 5, unit: 'kg', fee: 25 }), '245_5kg_25', 'pack all three');
eq([T.pack({ price: 245 }), T.pack({ price: 99.5, size: 450, unit: 'g' }), T.pack({ price: 245, fee: 25 }), T.pack({ price: 100, size: 4, unit: '' })], ['245', '99.5_450g', '245__25', '100_4'], 'pack short forms');
eq(T.unpack('245_5kg_25'), { price: 245, size: 5, unit: 'kg', fee: 25 }, 'unpack');
eq([T.unpack('245'), T.unpack('245__25'), T.unpack('99.5_450g'), T.unpack('245:5kg:25'), T.unpack('abc'), T.unpack('')],
  [{ price: 245, size: 0, unit: '', fee: 0 }, { price: 245, size: 0, unit: '', fee: 25 }, { price: 99.5, size: 450, unit: 'g', fee: 0 }, { price: 245, size: 5, unit: 'kg', fee: 25 }, null, null], 'unpack short and loose forms');
var url = T.link('https://capacitator.github.io/sasta/saman/', 'atta 5 kg', { blinkit: { price: 245, size: 5, unit: 'kg', fee: 25 }, zepto: { price: 235, size: 5, unit: 'kg' }, dmart: { price: 0 } }, ['zepto', 'blinkit', 'dmart']);
eq(url, 'https://capacitator.github.io/sasta/saman/?q=atta+5+kg&zepto=235_5kg&blinkit=245_5kg_25', 'link');
eq(T.readLink(url.split('/saman/')[1], ids), { q: 'atta 5 kg', prices: { blinkit: { price: 245, size: 5, unit: 'kg', fee: 25 }, zepto: { price: 235, size: 5, unit: 'kg', fee: 0 } } }, 'a link reads back to the same prices');
eq(T.readLink('?q=atta%205%20kg&utm_source=x&nope=5&zepto=', ids), { q: 'atta 5 kg', prices: {} }, 'old %20 links and unknown names');
eq(T.readLink('?q=%E0%A4%A6%E0%A5%82%E0%A4%A7+1+%E0%A4%B2%E0%A5%80%E0%A4%9F%E0%A4%B0', ids).q, 'दूध 1 लीटर', 'Hindi in a link');
eq(T.link('/x/', "kid's (new) toy!", null), '/x/?q=kid%27s+%28new%29+toy%21', 'punctuation that breaks chat links is escaped');
eq([T.readLink('?q=%E0%A4%A', ids).q, T.readLink('', ids).q, T.readLink(null, ids).q], ['', '', ''], 'broken links do not throw');

// WhatsApp text
r = T.rank([{ key: 'a', name: 'Pack A', price: 99, size: 450, unit: 'g' }, { key: 'b', name: 'Pack B', price: 189, size: 1, unit: 'kg' }]);
eq(T.resultText({ title: 'atta', res: r, url: 'https://capacitator.github.io/sasta/saman/?q=atta', date: '2026-12-12' }),
  'atta, cheapest first (per kg)\n1. Pack B: ₹189/kg (₹189 for 1 kg)\n2. Pack A: ₹220/kg (₹99 for 450 g)\nPrices I saw on 12 Dec 2026. Check yours: https://capacitator.github.io/sasta/saman/?q=atta', 'resultText');
r = T.rank([{ key: 'a', name: 'Amazon', price: 1299 }]);
eq(T.resultText({ title: 'boat earbuds', res: r, url: 'u', date: '2026-12-12' }), 'boat earbuds\n1. Amazon: ₹1,299\nPrices I saw on 12 Dec 2026. Check yours: u', 'resultText with one price');
var two = T.blank();
T.put(two, { item: 'atta', q: 'atta 5 kg', store: 'zepto', name: 'Zepto', price: 235, size: 5, unit: 'kg', date: '2026-12-03', t: 1 });
T.put(two, { item: 'atta', q: 'atta 5 kg', store: 'blinkit', name: 'Blinkit', price: 245, fee: 25, size: 5, unit: 'kg', date: '2026-12-12', t: 2 });
T.note(two, 'milk', 'doodh 1 litre', 0);
eq(T.listText({ data: two, url: 'https://capacitator.github.io/sasta/saman/', date: '2026-12-12' }),
  'Meri list (Sasta saman), 12 Dec 2026\n1. atta: last ₹245 + ₹25 fees for 5 kg at Blinkit, 12 Dec (₹54/kg). Lowest ₹47/kg at Zepto, 3 Dec (₹235 for 5 kg).\n2. milk: no price yet\nhttps://capacitator.github.io/sasta/saman/', 'listText');


/* ================= part 2: the page logic, on a tiny fake page ================= */

var window = this, timers = [], opened = [], copied = [], downloads = [], urls = [];
function Node(tag) { this.tagName = String(tag || '').toUpperCase(); this.children = []; this.attrs = {}; this.on = {}; this.text = ''; this.hidden = false; this.value = ''; this.className = ''; this.style = {}; this.parentNode = null; }
Node.prototype = {
  appendChild: function (c) { c.parentNode = this; this.children.push(c); return c; },
  removeChild: function (c) { this.children = this.children.filter(function (x) { return x !== c; }); return c; },
  setAttribute: function (k, v) { this.attrs[k] = String(v); },
  getAttribute: function (k) { return this.attrs.hasOwnProperty(k) ? this.attrs[k] : null; },
  addEventListener: function (t, f) { (this.on[t] = this.on[t] || []).push(f); },
  fire: function (t, ev) { var me = this; ev = ev || {}; ev.target = ev.target || me; ev.preventDefault = function () { ev.stopped = true; }; (me.on[t] || []).forEach(function (f) { f.call(me, ev); }); return ev; },
  enter: function (v) { this.value = String(v); this.fire('input'); },
  click: function () { this.fire('click', {}); },
  focus: function () { document.activeElement = this; }, select: function () {}, scrollIntoView: function () {}, closest: function () { return null; },
  get textContent() { return this.text + this.children.map(function (c) { return c.textContent; }).join(''); },
  set textContent(v) { this.children = []; this.text = String(v); },
  get classList() { var me = this; return { add: function (c) { me.className += ' ' + c; } }; },
  find: function (test) { var out = []; (function walk(n) { n.children.forEach(function (c) { if (test(c)) out.push(c); walk(c); }); })(this); return out; },
  field: function (label) { return this.find(function (c) { return c.attrs['aria-label'] === label; })[0]; }
};
var ids, document, location, history, navigator, localStorage = memory();
var HIDDEN = ['mic', 'micmsg', 'miclang', 'only', 'results', 'linknote', 'rank', 'track', 'listempty', 'listbar', 'walist', 'export', 'clear', 'importfile', 'clearask', 'installbar', 'totop'];
function $(id) { return document.getElementById(id); }
function tick() { var run = timers; timers = []; run.forEach(function (t) { t.f(); }); }
this.setTimeout = function (f) { var t = { f: f }; timers.push(t); return t; };
this.clearTimeout = function (t) { timers = timers.filter(function (x) { return x !== t; }); };
this.addEventListener = function () {};
this.open = function (u) { opened.push(u); };
this.Blob = function (parts) { this.text = parts.join(''); };
this.URL = { createObjectURL: function (b) { downloads.push(b.text); return 'blob:x'; }, revokeObjectURL: function () {} };
this.FileReader = function () { var me = this; this.readAsText = function (f) { me.result = f.text; me.onload(); }; };
// Open the page afresh at an address, as a reload would. The storage is kept unless wipe is true.
function boot(search, wipe) {
  ids = {}; timers = []; opened = []; copied = []; downloads = []; urls = [];
  if (wipe) localStorage = memory();
  window.localStorage = localStorage;
  document = { body: new Node('body'), activeElement: null, visibilityState: 'visible', on: {},
    getElementById: function (id) { if (!ids[id]) { ids[id] = new Node('div'); ids[id].id = id; ids[id].hidden = HIDDEN.indexOf(id) >= 0; } return ids[id]; },
    createElement: function (tag) { return new Node(tag); },
    createTextNode: function (t) { var n = new Node('#text'); n.text = String(t); return n; },
    addEventListener: function (t, f) { (this.on[t] = this.on[t] || []).push(f); },
    execCommand: function () { copied.push(document.body.children[document.body.children.length - 1].value); return true; } };
  location = { href: 'https://capacitator.github.io/sasta/saman/' + search, pathname: '/sasta/saman/', search: search, protocol: 'https:', hostname: 'capacitator.github.io' };
  history = { replaceState: function (a, b, u) { urls.push(u); location.search = u.indexOf('?') < 0 ? '' : u.slice(u.indexOf('?')); } };
  navigator = { userAgent: 'jsc', language: 'en-IN' };
  load('../js/shopapp.js');
}
function saved() { return JSON.parse(localStorage.getItem(T.KEY) || '{"log":[],"list":[]}'); }
function ranking() { return $('ranking').children.map(function (c) { return c.textContent; }); }

boot('', true);
eq([$('results').hidden, $('rank').hidden, $('track').hidden, $('listempty').hidden, $('listbar').hidden, $('export').hidden, $('mic').hidden], [true, true, true, false, false, true, true], 'a first visit: only the empty list shows');

$('q').enter('mujhe 5 kg atta chahiye'); tick();
eq([$('results').hidden, $('line').textContent, $('got').textContent], [false, '9 stores', 'Searching for "5 kg atta" in grocery.'], 'typing a line shows the stores');
eq($('sites').find(function (c) { return c.className === 'group'; }).map(function (c) { return c.textContent; }), ['compare', 'delivered in minutes', 'delivered in days', 'your own shop'], 'store groups, plus your own shop');
eq([$('sites').field('Blinkit size').value, $('sites').field('Blinkit size is in').value, $('sites').field('Blinkit ₹ price').attrs.inputmode], [5, 'kg', 'decimal'], 'the pack size comes from the line; price boxes ask for a number pad');
eq($('sites').find(function (c) { return c.tagName === 'A' && c.textContent === 'Blinkit'; })[0].href, 'https://blinkit.com/s/?q=5%20kg%20atta', 'the store link is the one shop.js builds');
$('sites').field('Blinkit ₹ price').enter('245'); $('sites').field('Blinkit + fees').enter('25'); $('sites').field('Zepto ₹ price').enter('235');
eq(ranking(), ['1.Zepto₹235 for 5 kg.₹47per kg', '2.Blinkit₹245 plus ₹25 fees. ₹270 for 5 kg. ₹35 more than Zepto for the same amount.₹54per kg'], 'ranked per kg with fees');
eq([$('rank').hidden, saved().log.length], [false, 0], 'nothing is written until the typing pauses');
tick();
eq(saved().log.map(function (e) { return [e.item, e.store, e.name, e.price, e.fee, e.size, e.unit, e.per, e.base, e.date === T.today()]; }),
  [['atta', 'blinkit', 'Blinkit', 245, 25, 5, 'kg', 54, 'kg', true], ['atta', 'zepto', 'Zepto', 235, 0, 5, 'kg', 47, 'kg', true]], 'each price is saved with item, store, pack, per-unit price and date');
eq([$('track').hidden, $('trackitem').textContent, $('history').children.length, /^Last: .* Lowest seen: ₹47\/kg at Zepto, .*2 prices saved on this phone\.$/.test($('tracksum').textContent)], [false, 'atta', 2, true], 'price history for the item');
eq([$('items').children.length, $('items').find(function (c) { return c.tagName === 'A'; })[0].textContent, $('listempty').hidden, $('export').hidden], [1, 'atta', true, false], 'the item is on meri list');
eq(decodeURIComponent($('wa').href.split('?text=')[1]).split('\n').slice(0, 3), ['5 kg atta, cheapest first (per kg)', '1. Zepto: ₹47/kg (₹235 for 5 kg)', '2. Blinkit: ₹54/kg (₹245 + ₹25 fees for 5 kg)'], 'WhatsApp text of the ranking');
eq(/Check yours: https:\/\/capacitator\.github\.io\/sasta\/saman\/\?q=mujhe\+5\+kg\+atta\+chahiye&zepto=235_5kg&blinkit=245_5kg_25$/.test(decodeURIComponent($('wa').href.split('?text=')[1])), true, 'the shared link carries the prices');
eq(decodeURIComponent($('walist').href.split('?text=')[1]).split('\n')[1].indexOf('1. atta: last '), 0, 'WhatsApp text of the list');
$('copylink').click();
eq([copied[0], $('sharemsg').textContent], ['https://capacitator.github.io/sasta/saman/?q=mujhe+5+kg+atta+chahiye&zepto=235_5kg&blinkit=245_5kg_25', 'Link copied. It opens this page with these prices filled in.'], 'copy link to this result');
$('f').fire('submit');
eq([urls[urls.length - 1], location.search.indexOf('245')], ['/sasta/saman/?q=mujhe+5+kg+atta+chahiye', -1], 'the address bar gets the search, never the prices');
$('sites').field('Zepto ₹ price').enter('230'); tick();
eq([saved().log.length, saved().log[1].price], [2, 230], 'typing again today replaces the price');
$('sites').field('Name of your own shop').enter('Sharma Kirana'); $('sites').field('Sharma Kirana ₹ price') || 0;
$('sites').field('Kirana / local shop ₹ price').enter('225'); tick();
eq([ranking()[0].indexOf('1.Sharma Kirana'), saved().log[2].store, saved().log[2].name, saved().shop], [0, 'local', 'Sharma Kirana', 'Sharma Kirana'], 'your own shop is ranked and saved');

boot('?q=mujhe+5+kg+atta+chahiye');
eq([$('q').value, $('sites').field('Blinkit ₹ price').value, $('sites').field('Blinkit + fees').value, $('sites').field('Zepto ₹ price').value, ranking().length, $('linknote').hidden], ['mujhe 5 kg atta chahiye', 245, 25, 230, 3, true], 'after a reload, what was typed today is back');
$('q').enter('atta 10 kg'); tick();
eq([$('sites').field('Blinkit ₹ price').value, $('sites').field('Blinkit size').value, $('trackitem').textContent], [245, 5, 'atta'], 'a new quantity is still the same item');
$('q').enter('doodh 1 litre'); tick();
eq([$('sites').field('Blinkit ₹ price').value, $('sites').field('Blinkit size').value, $('sites').field('Blinkit size is in').value, $('rank').hidden, $('track').hidden], ['', 1, 'l', true, true], 'another item starts clean');
$('keep').click();
eq([saved().list.map(function (l) { return l.item; }), $('items').children.length], [['atta', 'milk'], 2], '+ meri list saves an item without a price');
$('q').enter(''); tick();
eq([$('results').hidden, $('rank').hidden, $('got').textContent], [true, true, ''], 'an empty box hides the results');

boot('?q=atta+5+kg&blinkit=250&zepto=260_5kg_10', true);
eq(ranking().map(function (r) { return r.slice(0, 9); }), ['1.Blinkit', '2.Zepto₹2'], 'a result link opens ranked, with the quantity in the line as the missing pack size');
eq([$('linknote').hidden, saved().log.length, $('items').children.length], [false, 0, 0], 'prices from a link are shown, not saved');
$('savelink').click();
eq([$('linknote').hidden, saved().log.length], [true, 2], 'until you tap save');
boot('?q=sunscreen&dmart=199_50ml', true);
eq([$('sites').field('DMart Ready ₹ price').value, ranking().length], [199, 1], 'a link can price a store outside the usual ones for that item');
boot('?q=%E0%A4%A', true);
eq($('results').hidden, true, 'a broken link opens the empty page');

boot('', true);
$('q').enter('atta 5 kg blinkit vs zepto vs instamart'); tick();
eq([$('line').textContent, $('only').hidden, $('onlytext').textContent, $('got').textContent], ['3 stores', false, 'Only the stores you named.', 'Searching for "atta 5 kg" in grocery.'], 'a line that names stores shows only those');
$('allstores').click();
eq([$('line').textContent, $('allstores').textContent], ['9 stores', 'back to the ones I named'], 'show all stores');
$('q').enter('blinkit vs zepto'); tick();
eq([$('results').hidden, $('got').textContent], [true, 'Now add what to compare, like "atta 5 kg blinkit vs zepto".'], 'stores without an item ask for the item');
$('q').enter('iphone 16 zepto vs amazon'); tick();
eq($('sites').find(function (c) { return c.tagName === 'A' && c.attrs['aria-label'] === undefined && c.className !== 'app'; }).map(function (c) { return c.textContent; }), ['Zepto', 'Amazon'], 'a named store shows even outside its usual category, in the usual group order');
$('openall').click();
eq([opened.length, urls[urls.length - 1]], [2, '/sasta/saman/?q=iphone+16+zepto+vs+amazon'], 'open all in tabs');

boot('?q=toor+dal+1+kg', true);
$('sites').field('Amazon ₹ price').enter('180'); $('sites').field('Flipkart ₹ price').enter('170'); $('sites').field('Flipkart size').enter('');
eq([ranking()[0].slice(0, 10), ranking()[2]], ['1.Flipkart', 'Fill in the size for every store you priced to rank per unit.'], 'a missing size ranks by total and says so');
$('sites').field('Flipkart size').enter('500'); $('sites').field('Flipkart size is in').value = 'g'; $('sites').field('Flipkart size is in').fire('change');
eq(ranking().map(function (r) { return r.slice(0, 10); }), ['1.Amazon₹1', '2.Flipkart'], 'changing the unit re-ranks');
eq(saved().log.map(function (e) { return e.store + ' ' + e.per; }), ['amazon 180', 'flipkart 340'], 'and saves at once');
$('export').click();
var file = JSON.parse(downloads[0]);
eq([file.app, file.v, file.log.length, file.list.length], ['sasta-saman', 1, 2, 1], 'export writes the list as JSON');
$('history').find(function (c) { return c.tagName === 'BUTTON'; })[0].click();
eq([saved().log.length, $('sites').field('Amazon ₹ price').value + $('sites').field('Flipkart ₹ price').value, ranking().length], [1, '170', 1], 'remove one price from the history');
$('clear').click();
eq([$('clearask').hidden, /^Delete 1 price and 1 item from this phone\?/.test($('clearwhat').textContent), saved().log.length], [false, true, 1], 'clear all asks first');
$('clearno').click();
eq([$('clearask').hidden, saved().log.length], [true, 1], 'keep it keeps it');
$('clear').click(); $('clearyes').click();
eq([localStorage.getItem(T.KEY), $('items').children.length, $('listempty').hidden, $('rank').hidden, $('track').hidden], [null, 0, false, true, true], 'yes deletes everything on this phone');
$('importfile').files = [{ size: 100, text: downloads[0] }]; $('importfile').fire('change');
eq([saved().log.length, $('listmsg').textContent, $('sites').field('Amazon ₹ price').value], [2, 'Imported: 2 new prices, 0 updated, 0 already here.', 180], 'import brings the file back');
$('importfile').files = [{ size: 100, text: '{"hello":1}' }]; $('importfile').fire('change');
eq([saved().log.length, $('listmsg').textContent], [2, 'That file is not a Sasta saman list.'], 'a wrong file is refused');
$('items').find(function (c) { return c.tagName === 'BUTTON' && c.textContent === 'check again'; })[0].click();
eq($('q').value, 'toor dal 1 kg', 'check again searches the saved line');
$('items').find(function (c) { return c.tagName === 'BUTTON' && /^remove toor dal and its 2 prices$/.test(c.textContent); })[0].click();
eq([saved().log.length, saved().list.length, $('sites').field('Amazon ₹ price').value], [0, 0, ''], 'remove an item and its prices');
localStorage = { getItem: function () { return null; }, setItem: function () { throw new Error('blocked'); }, removeItem: function () {} };
boot('?q=atta');
$('sites').field('Amazon ₹ price').enter('60'); tick();
eq([/not letting the page save/.test($('listmsg').textContent), ranking().length], [true, 1], 'blocked storage: the calculator still works and the page says it cannot save');

/* ================= part 3: the offline worker, on fake caches ================= */

function Url(u, base) {
  if (!/^https?:/.test(u)) {
    var b = /^(https?:\/\/[^\/]+)(\/[^?#]*)?/.exec(String(base)), dir = (b[2] || '/').replace(/[^\/]*$/, '');
    var parts = (u.charAt(0) === '/' ? u : dir + u).split('/'), out = [];
    parts.forEach(function (p, i) { if (p === '..') out.pop(); else if (p !== '.' && !(p === '' && i && i < parts.length - 1)) out.push(p); });
    u = b[1] + (out.join('/').charAt(0) === '/' ? '' : '/') + out.join('/');
  }
  var m = /^(https?:\/\/([^\/?#]+))([^?#]*)(\?[^#]*)?/.exec(u);
  this.href = u; this.origin = m[1]; this.hostname = m[2]; this.pathname = m[3] || '/'; this.search = m[4] || '';
}
eq([new Url('./', 'https://h/sasta/saman/sw.js').href, new Url('../js/shop.js', 'https://h/sasta/saman/').href, new Url('/img/a.jpg', 'https://h/sasta/saman/').href, new Url('https://h/sasta/saman/?q=a+b').pathname], ['https://h/sasta/saman/', 'https://h/sasta/js/shop.js', 'https://h/img/a.jpg', '/sasta/saman/'], 'the test URL helper');
var net = {}, online = true, asked = [], boxes = {}, sw = {}, claimed = false, skipped = false;
function Reply(body, tag, ok) { this.body = body; this.ok = ok !== false; this.redirected = false; this.status = this.ok ? 200 : 404; var me = this; this.headers = { get: function (h) { return h === 'ETag' ? tag || null : null; } }; this.clone = function () { return new Reply(me.body, tag, me.ok); }; }
function Box() { var m = {}; this.m = m; this.put = function (k, r) { m[k.url || k] = r; return Promise.resolve(); }; this.match = function (k) { return Promise.resolve(m[k.url || k]); }; }
var self = this;
self.URL = Url;
self.Request = function (u, o) { this.url = u.url || u; this.method = 'GET'; this.mode = (o && o.mode) || 'no-cors'; this.cache = o && o.cache; };
self.Response = function (body, o) { Reply.call(this, body, null, false); this.status = o.status; };
self.fetch = function (r, o) { var u = r.url || r; asked.push(u + (o && o.mode ? ' ' + o.mode : '')); return online && net[u] ? Promise.resolve(net[u].clone()) : Promise.reject(new Error('offline')); };
self.caches = { open: function (n) { return Promise.resolve(boxes[n] || (boxes[n] = new Box())); }, keys: function () { return Promise.resolve(Object.keys(boxes)); }, delete: function (n) { delete boxes[n]; return Promise.resolve(true); },
  match: function (k) { var hit; Object.keys(boxes).forEach(function (n) { hit = hit || boxes[n].m[k.url || k]; }); return Promise.resolve(hit); } };
self.location = { href: 'https://capacitator.github.io/sasta/saman/sw.js', origin: 'https://capacitator.github.io' };
self.addEventListener = function (t, f) { sw[t] = f; };
self.skipWaiting = function () { skipped = true; return Promise.resolve(); };
self.clients = { claim: function () { claimed = true; return Promise.resolve(); } };
self.setTimeout = function () {};
load('sw.js');
var R = 'https://capacitator.github.io/sasta/saman/', mine = [R, R + 'saman.css', R + 'track.js', R + 'manifest.webmanifest', R + 'icons/icon-192.png', R + 'icons/icon-512.png', R + 'icons/apple-touch-icon.png',
  'https://capacitator.github.io/sasta/sasta.css', 'https://capacitator.github.io/sasta/js/shop.js', 'https://capacitator.github.io/sasta/js/shopapp.js', 'https://capacitator.github.io/img/sufal-face.jpg'];
mine.forEach(function (u) { net[u] = new Reply('v1 ' + u, 'e1'); });
delete net['https://capacitator.github.io/img/sufal-face.jpg'];   // one missing file must not break the install
function ask(type, req) { var got, ev = { request: req, waitUntil: function (p) { ev.wait = p; }, respondWith: function (p) { ev.answer = p; } }; sw[type](ev); if (ev.answer) Promise.resolve(ev.answer).then(function (r) { got = r; }, function () { got = 'failed'; }); drainMicrotasks(); return ev.answer ? got : undefined; }
function get(u, mode) { return ask('fetch', { url: u, method: 'GET', mode: mode || 'no-cors' }); }
boxes['sasta-saman-v0'] = new Box(); boxes['taiwan-tools-v3'] = new Box();
ask('install', null); ask('activate', null);
eq([skipped, claimed, Object.keys(boxes).sort(), Object.keys(boxes['sasta-saman-v1'].m).length], [true, true, ['sasta-saman-v1', 'taiwan-tools-v3'], 10], 'install saves the page and its files, takes over at once, and removes only its own old copy');
asked = [];
eq([get(R + '?q=atta+5+kg', 'navigate').body, asked], ['v1 ' + R, [R + '?q=atta+5+kg']], 'online: the page comes from the network');
eq([get(R + 'track.js').body, get('https://capacitator.github.io/sasta/js/shopapp.js').body], ['v1 ' + R + 'track.js', 'v1 https://capacitator.github.io/sasta/js/shopapp.js'], 'own files come from the saved copy');
eq([get('https://capacitator.github.io/flights/'), get('https://capacitator.github.io/sasta/saman/sw.js'), get('https://www.googletagmanager.com/gtm.js?id=x'), ask('fetch', { url: R, method: 'POST', mode: 'navigate' })], [undefined, undefined, undefined, undefined], 'everything else is left alone');
online = false;
eq([get(R + '?q=doodh+1+litre', 'navigate').body, get(R + 'index.html', 'navigate').body, get(R + 'saman.css').body], ['v1 ' + R, 'v1 ' + R, 'v1 ' + R + 'saman.css'], 'offline: the saved page opens for any ?q= link, with its files');
online = true;
mine.slice(0, 10).forEach(function (u) { net[u] = new Reply('v2 ' + u, 'e2'); });
asked = [];
eq([get(R, 'navigate').body, asked.length, get(R + 'track.js').body], ['v2 ' + R, 11, 'v2 ' + R + 'track.js'], 'a changed page refreshes its files before it is shown, so new HTML never meets old JavaScript');
net[R + 'track.js'] = new Reply('v3 track', 'e3');
eq([get(R + 'track.js').body, get(R + 'track.js').body], ['v2 ' + R + 'track.js', 'v3 track'], 'a changed file is picked up in the background for the next load');
var down = new Reply('host error page', null, false), wasPage = net[R]; down.status = 503; down.clone = function () { return down; };
net[R] = down;
eq(get(R, 'navigate').body, 'v2 ' + R, 'the host answers with a 5xx page: the saved copy opens instead');
net[R] = wasPage;
net['https://fonts.googleapis.com/css2?family=Geist+Mono'] = new Reply('font css', null);
asked = [];
eq([get('https://fonts.googleapis.com/css2?family=Geist+Mono').body, asked, (online = false, get('https://fonts.googleapis.com/css2?family=Geist+Mono').body)], ['font css', ['https://fonts.googleapis.com/css2?family=Geist+Mono cors'], 'font css'], 'the font is asked for with CORS once, then served offline');
boxes = {};
eq([get(R, 'navigate').status, get(R + 'saman.css')], [503, 'failed'], 'offline with nothing saved: a plain message, not a crash');

print(fails.length ? 'FAILED ' + fails.length + ' of ' + n + '\n\n' + fails.join('\n\n') : 'ok: ' + n + ' checks passed');
if (fails.length) throw new Error('tests failed');
