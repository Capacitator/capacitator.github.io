/* Sasta saman: one typed line -> a product search on every shopping and grocery app.
   Copyright (c) 2026 Sufal Chhabra. All rights reserved.
   Word lists and rules only. No language model, no server. */
(function (root) {
  // Hindi / Hinglish -> the word shops index under. Left side is what people type.
  var WORDS = {
    doodh: 'milk', dudh: 'milk', 'दूध': 'milk', atta: 'atta', aata: 'atta', 'आटा': 'atta', chawal: 'rice', chaawal: 'rice', 'चावल': 'rice',
    cheeni: 'sugar', chini: 'sugar', shakkar: 'sugar', 'चीनी': 'sugar', namak: 'salt', 'नमक': 'salt', tel: 'oil', 'तेल': 'oil',
    pyaz: 'onion', pyaaz: 'onion', 'प्याज': 'onion', aloo: 'potato', aalu: 'potato', 'आलू': 'potato', tamatar: 'tomato', 'टमाटर': 'tomato',
    anda: 'eggs', ande: 'eggs', 'अंडा': 'eggs', 'अंडे': 'eggs', dahi: 'curd', 'दही': 'curd', paneer: 'paneer', 'पनीर': 'paneer', ghee: 'ghee', 'घी': 'ghee',
    makhan: 'butter', makkhan: 'butter', 'मक्खन': 'butter', chai: 'tea', chaipatti: 'tea', 'चाय': 'tea', daal: 'dal', dal: 'dal', 'दाल': 'dal',
    sabzi: 'vegetables', sabji: 'vegetables', 'सब्जी': 'vegetables', phal: 'fruits', 'फल': 'fruits', kela: 'banana', kele: 'banana', 'केला': 'banana',
    seb: 'apple', 'सेब': 'apple', aam: 'mango', 'आम': 'mango', nimbu: 'lemon', 'नींबू': 'lemon', adrak: 'ginger', 'अदरक': 'ginger', lehsun: 'garlic', 'लहसुन': 'garlic',
    mirch: 'chilli', 'मिर्च': 'chilli', haldi: 'turmeric', 'हल्दी': 'turmeric', jeera: 'cumin', 'जीरा': 'cumin', besan: 'besan', 'बेसन': 'besan',
    maida: 'maida', 'मैदा': 'maida', suji: 'sooji', sooji: 'sooji', 'सूजी': 'sooji', poha: 'poha', 'पोहा': 'poha', pani: 'water', paani: 'water', 'पानी': 'water',
    sabun: 'soap', saabun: 'soap', 'साबुन': 'soap', manjan: 'toothpaste', 'तौलिया': 'towel', tauliya: 'towel',
    kapde: 'clothes', kapda: 'clothes', 'कपड़े': 'clothes', joote: 'shoes', juta: 'shoes', jute: 'shoes', 'जूते': 'shoes', chappal: 'slippers', 'चप्पल': 'slippers',
    ghadi: 'watch', 'घड़ी': 'watch', chashma: 'glasses', 'चश्मा': 'glasses', kurta: 'kurta', 'कुर्ता': 'kurta', saree: 'saree', sari: 'saree', 'साड़ी': 'saree',
    'फोन': 'phone', 'मोबाइल': 'mobile phone', mobile: 'mobile phone', pankha: 'fan', 'पंखा': 'fan', dawai: 'medicine', dawa: 'medicine', 'दवाई': 'medicine', 'दवा': 'medicine',
    kitab: 'book', kitaab: 'book', 'किताब': 'book', khilona: 'toy', khilone: 'toys', 'खिलौना': 'toy', bartan: 'utensils', 'बर्तन': 'utensils',
    chadar: 'bedsheet', 'चादर': 'bedsheet', takiya: 'pillow', 'तकिया': 'pillow', 'जूता': 'shoes', 'लैपटॉप': 'laptop', 'टीवी': 'tv'
  };
  function set(s) { var o = {}; s.split(' ').forEach(function (w) { o[w] = 1; }); return o; }
  var FILLER = set('mujhe mujhko muje chahiye chaiye chahie lena leni lene hai hain h ka ki ke ko kitne kitna kitni rate price daam dam kimat keemat sasta sasti saste sabse cheap cheapest best lowest ' +
    'dikhao dikha batao bata do dedo de dena kharidna khareedna buy want need i a an the please plz bhai yaar ji for me find search kaha kahan milega milegi online wala wali accha achha acha ' +
    'मुझे चाहिए लेना लेनी है का की के को कितने कितना दाम कीमत सस्ता सस्ती सबसे दिखाओ बताओ खरीदना कहां मिलेगा वाला वाली अच्छा भाई');
  var UNIT = { kg: 'kg', kilo: 'kg', kilos: 'kg', 'किलो': 'kg', g: 'g', gm: 'g', gram: 'g', grams: 'g', 'ग्राम': 'g', l: 'l', ltr: 'l', litre: 'l', liter: 'l', litres: 'l', 'लीटर': 'l', ml: 'ml',
    packet: 'pack', pack: 'pack', packets: 'pack', 'पैकेट': 'pack', dozen: 'dozen', darjan: 'dozen', 'दर्जन': 'dozen', piece: 'pc', pieces: 'pc', pcs: 'pc', pc: 'pc' };
  var NUM = { ek: 1, 'do': 2, teen: 3, char: 4, paanch: 5, aadha: 0.5, adha: 0.5, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'आधा': 0.5, one: 1, two: 2, half: 0.5 };
  var CATS = {
    grocery: set('milk atta rice sugar salt oil onion potato tomato eggs curd paneer ghee butter tea dal vegetables fruits banana apple mango lemon ginger garlic chilli turmeric cumin besan maida sooji poha water bread maggi noodles biscuit biscuits chips coffee soap toothpaste shampoo detergent surf cola juice chocolate namkeen masala flour honey oats cornflakes ketchup jam curd yogurt cheese icecream diaper diapers tissue'),
    electronics: set('phone mobile iphone samsung oneplus pixel redmi realme laptop macbook tv television earbuds earphones headphones airpods charger powerbank cable tablet ipad camera fridge refrigerator ac cooler fan washing machine microwave mixer geyser router speaker watch smartwatch monitor keyboard mouse ssd printer trimmer'),
    fashion: set('clothes shoes slippers kurta saree shirt tshirt jeans dress jacket hoodie sneakers sandals bag backpack glasses sunglasses lehenga suit trousers shorts socks belt wallet'),
    beauty: set('lipstick sunscreen moisturizer serum perfume deodorant facewash kajal foundation cream lotion makeup conditioner'),
    medicine: set('medicine tablet tablets syrup paracetamol crocin dolo vitamin vitamins protein bandage thermometer mask sanitizer'),
    food: set('pizza biryani burger momos dosa thali roll sandwich pasta cake shawarma paratha chaat samosa kebab noodles')
  };
  var DEV = '०१२३४५६७८९';

  function parse(text) {
    var raw = String(text || '');
    var s = raw.toLowerCase().replace(/[०-९]/g, function (d) { return DEV.indexOf(d); })
      .replace(/़/g, '').replace(/ँ/g, 'ं').replace(/[,;!?()"'।]+/g, ' ')
      .replace(/(\d)(kg|g|gm|ml|l|ltr)\b/g, '$1 $2').replace(/₹\s*/g, 'rs ').replace(/\s+/g, ' ').trim();
    var t = s ? s.split(' ') : [], keep = [], out = { text: raw, qty: null, budget: null, category: 'general' };
    for (var i = 0; i < t.length; i++) {
      var w = t[i], n = /^\d+(\.\d+)?$/.test(w) ? +w : (NUM.hasOwnProperty(w) ? NUM[w] : null);
      // "under 500", "500 ke andar", "500 tak", "rs 500 se kam"
      if ((w === 'under' || w === 'below' || w === 'upto' || w === 'within') && /^\d+$/.test(t[i + 1] === 'rs' ? t[i + 2] : t[i + 1] || '')) {
        var k = t[i + 1] === 'rs' ? i + 2 : i + 1; out.budget = +t[k]; i = k; continue;
      }
      if (/^\d+$/.test(w) && (t[i + 1] === 'tak' || t[i + 1] === 'तक' || (t[i + 1] === 'ke' && (t[i + 2] === 'andar' || t[i + 2] === 'niche' || t[i + 2] === 'neeche')) ||
          (t[i + 1] === 'से' && t[i + 2] === 'कम') || (t[i + 1] === 'se' && t[i + 2] === 'kam') || (t[i + 1] === 'के' && t[i + 2] === 'अंदर'))) {
        out.budget = +w; i += (t[i + 1] === 'tak' || t[i + 1] === 'तक') ? 1 : 2; continue;
      }
      if (w === 'rs' || w === 'rupees' || w === 'rupaye' || w === 'रुपये') continue;
      if (n !== null && UNIT[t[i + 1]]) { out.qty = n + ' ' + UNIT[t[i + 1]]; keep.push(out.qty.replace(' pack', '')); if (UNIT[t[i + 1]] === 'pack' || UNIT[t[i + 1]] === 'pc') keep.pop(); i++; continue; }
      if (FILLER[w]) continue;
      keep.push(WORDS[w] || w);
    }
    out.query = keep.join(' ').replace(/\s+/g, ' ').trim();
    var score = {}, best = 0;
    out.query.split(' ').forEach(function (w) { for (var c in CATS) if (CATS[c][w]) { score[c] = (score[c] || 0) + 1; } });
    for (var c in score) if (score[c] > best) { best = score[c]; out.category = c; }
    return out;
  }

  // name, kind, which categories it is good for ('*' = everything), search URL, Android package
  var STORES = [
    { id: 'amazon', name: 'Amazon', kind: 'shop', cats: '*', url: 'https://www.amazon.in/s?k={q}', pkg: 'in.amazon.mShop.android.shopping' },
    { id: 'flipkart', name: 'Flipkart', kind: 'shop', cats: '*', url: 'https://www.flipkart.com/search?q={q}', pkg: 'com.flipkart.android' },
    { id: 'gshop', name: 'Google Shopping', kind: 'compare', cats: '*', url: 'https://www.google.com/search?tbm=shop&gl=in&hl=en&q={q}' },
    { id: 'blinkit', name: 'Blinkit', kind: 'quick', cats: 'grocery beauty general electronics medicine', url: 'https://blinkit.com/s/?q={q}', pkg: 'com.grofers.customerapp' },
    { id: 'instamart', name: 'Swiggy Instamart', kind: 'quick', cats: 'grocery beauty general', url: 'https://www.swiggy.com/instamart/search?query={q}', pkg: 'in.swiggy.android' },
    { id: 'zepto', name: 'Zepto', kind: 'quick', cats: 'grocery beauty general', url: 'https://www.zeptonow.com/search?query={q}', pkg: 'com.zeptoconsumerapp' },
    { id: 'bigbasket', name: 'BigBasket', kind: 'quick', cats: 'grocery beauty general', url: 'https://www.bigbasket.com/ps/?q={q}', pkg: 'com.bigbasket.mobileapp' },
    { id: 'jiomart', name: 'JioMart', kind: 'shop', cats: 'grocery general electronics fashion', url: 'https://www.jiomart.com/search/{q}', pkg: 'com.jpl.jiomart' },
    { id: 'dmart', name: 'DMart Ready', kind: 'shop', cats: 'grocery', url: 'https://www.dmart.in/search?searchTerm={q}', pkg: 'in.dmart' },
    { id: 'croma', name: 'Croma', kind: 'shop', cats: 'electronics', url: 'https://www.croma.com/searchB?q={q}%3Arelevance&text={q}' },
    { id: 'reliance', name: 'Reliance Digital', kind: 'shop', cats: 'electronics', url: 'https://www.reliancedigital.in/products?q={q}' },
    { id: 'vijay', name: 'Vijay Sales', kind: 'shop', cats: 'electronics', url: 'https://www.vijaysales.com/search-listing?q={q}' },
    { id: 'tatacliq', name: 'Tata CLiQ', kind: 'shop', cats: 'electronics fashion beauty', url: 'https://www.tatacliq.com/search/?searchCategory=all&text={q}' },
    { id: 'myntra', name: 'Myntra', kind: 'shop', cats: 'fashion beauty', url: 'https://www.myntra.com/{dash}?rawQuery={q}', pkg: 'com.myntra.android' },
    { id: 'ajio', name: 'AJIO', kind: 'shop', cats: 'fashion', url: 'https://www.ajio.com/search/?text={q}', pkg: 'com.ril.ajio' },
    { id: 'meesho', name: 'Meesho', kind: 'shop', cats: 'fashion general beauty', url: 'https://www.meesho.com/search?q={q}', pkg: 'com.meesho.supply' },
    { id: 'nykaa', name: 'Nykaa', kind: 'shop', cats: 'beauty', url: 'https://www.nykaa.com/search/result/?q={q}', pkg: 'com.fsn.nykaa' },
    { id: 'onemg', name: 'Tata 1mg', kind: 'shop', cats: 'medicine', url: 'https://www.1mg.com/search/all?name={q}', pkg: 'com.aranoah.healthkart.plus' },
    { id: 'pharmeasy', name: 'PharmEasy', kind: 'shop', cats: 'medicine', url: 'https://pharmeasy.in/search/all?name={q}', pkg: 'com.phonegap.rxpal' },
    { id: 'swiggy', name: 'Swiggy', kind: 'food', cats: 'food', url: 'https://www.swiggy.com/search?query={q}', pkg: 'in.swiggy.android' },
    { id: 'zomato', name: 'Zomato', kind: 'food', cats: 'food', url: 'https://www.zomato.com/', pkg: 'com.application.zomato', manual: true },
    { id: 'cred', name: 'CRED Store', kind: 'shop', cats: 'electronics fashion beauty general', url: 'https://cred.club/', pkg: 'com.dreamplug.androidapp', manual: true }
  ];
  function build(p) {
    var q = encodeURIComponent(p.query), dash = p.query.trim().replace(/\s+/g, '-');
    var out = [];
    STORES.forEach(function (s) {
      if (s.cats === '*' ? p.category === 'food' : (' ' + s.cats + ' ').indexOf(' ' + p.category + ' ') < 0) return;
      var url = s.url.replace(/\{q\}/g, q).replace('{dash}', encodeURIComponent(dash));
      if (p.budget && s.id === 'amazon') url += '&high-price=' + p.budget;
      if (p.budget && s.id === 'flipkart') url += '&p%5B%5D=facets.price_range.from%3DMin&p%5B%5D=facets.price_range.to%3D' + p.budget;
      var app = null;
      if (s.pkg) app = s.manual
        ? 'intent://#Intent;package=' + s.pkg + ';S.browser_fallback_url=' + encodeURIComponent(url) + ';end'
        : 'intent://' + url.replace(/^https:\/\//, '') + '#Intent;scheme=https;package=' + s.pkg + ';S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
      out.push({ key: s.id, name: s.name, kind: s.kind, url: url, app: app, manual: !!s.manual });
    });
    return out;
  }
  var api = { parse: parse, build: build, STORES: STORES };
  root.SastaShop = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : this);
