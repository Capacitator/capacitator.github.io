/* 學中文: a small window about learning Taiwan Mandarin, with a "word of the visit" card.
   Contract: docs/ARCHITECTURE.md. Styles: apps/mandarin.css (scoped under .app-mandarin).
   The words are Taiwan usage: Traditional characters, pinyin with tone marks, zhuyin (bopomofo).
   To add a word, add one line to WORDS. Check the zhuyin against the MOE dictionary (dict.revised.moe.edu.tw).
   The tracker link lives in data/now.json as "mandarin_tracker_url" (PLACEHOLDER until it has a URL). */
(function () {
  'use strict';
  if (!window.SufalOS) return;

  // zh = Traditional characters, py = pinyin, zy = zhuyin, en = meaning, note = when you would actually say it,
  // note_zh = the same note for Chinese mode. 'en' is shown in both languages on purpose: the English meaning IS the content.
  var WORDS = [
    { zh: '不好意思', py: 'bù hǎo yìsi', zy: 'ㄅㄨˋ ㄏㄠˇ ㄧˋ ˙ㄙ', en: 'excuse me / sorry / thanks, sort of', note: 'The Taiwan multi-tool. Works for squeezing past people, asking questions and existing in general.',
      note_zh: '台灣的萬用工具。借過、問問題、甚至只是存在，都可以用。' },
    { zh: '請問', py: 'qǐngwèn', zy: 'ㄑㄧㄥˇ ㄨㄣˋ', en: 'may I ask…', note: 'Put it in front of any question and you instantly sound polite.',
      note_zh: '放在任何問題前面，馬上變得很有禮貌。' },
    { zh: '謝謝', py: 'xièxie', zy: 'ㄒㄧㄝˋ ˙ㄒㄧㄝ', en: 'thank you', note: 'Second syllable is light. Say it a lot.',
      note_zh: '第二個字是輕聲。多說就對了。' },
    { zh: '聽不懂', py: 'tīng bù dǒng', zy: 'ㄊㄧㄥ ㄅㄨˋ ㄉㄨㄥˇ', en: 'I don\'t understand (what I\'m hearing)', note: 'The most honest sentence a learner owns.',
      note_zh: '學中文的人最誠實的一句話。' },
    { zh: '慢慢來', py: 'mànmàn lái', zy: 'ㄇㄢˋ ㄇㄢˋ ㄌㄞˊ', en: 'take your time, no rush', note: 'Also solid advice for learning tones.',
      note_zh: '拿來學聲調也很受用。' },
    { zh: '多少錢', py: 'duōshǎo qián', zy: 'ㄉㄨㄛ ㄕㄠˇ ㄑㄧㄢˊ', en: 'how much is it?', note: 'Understanding the number that comes back is level two.',
      note_zh: '聽懂對方回的數字，是第二關。' },
    { zh: '內用', py: 'nèiyòng', zy: 'ㄋㄟˋ ㄩㄥˋ', en: 'eating in', note: 'Half of every food order: 內用 or 外帶?',
      note_zh: '每次點餐的一半：內用還是外帶？' },
    { zh: '外帶', py: 'wàidài', zy: 'ㄨㄞˋ ㄉㄞˋ', en: 'takeaway', note: 'The other half of every food order.',
      note_zh: '每次點餐的另一半。' },
    { zh: '便當', py: 'biàndāng', zy: 'ㄅㄧㄢˋ ㄉㄤ', en: 'boxed meal, lunch box', note: 'Rice, a main, three sides, one box. Taiwan runs on these.',
      note_zh: '白飯、主菜、三樣配菜，一個盒子。台灣就是靠它運轉的。' },
    { zh: '珍珠奶茶', py: 'zhēnzhū nǎichá', zy: 'ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ', en: 'bubble milk tea', note: 'Invented in Taiwan. Taichung will tell you exactly where.',
      note_zh: '台灣發明的。至於是哪一家，台中人會很清楚地告訴你。' },
    { zh: '半糖少冰', py: 'bàn táng shǎo bīng', zy: 'ㄅㄢˋ ㄊㄤˊ ㄕㄠˇ ㄅㄧㄥ', en: 'half sugar, less ice', note: 'The drink shop always asks. Have an answer ready.',
      note_zh: '飲料店一定會問，答案要先想好。' },
    { zh: '可以刷卡嗎', py: 'kěyǐ shuākǎ ma', zy: 'ㄎㄜˇ ㄧˇ ㄕㄨㄚ ㄎㄚˇ ˙ㄇㄚ', en: 'can I pay by card?', note: 'Often the answer is cash. Carry cash.',
      note_zh: '答案常常是只收現金。記得帶現金。' },
    { zh: '發票', py: 'fāpiào', zy: 'ㄈㄚ ㄆㄧㄠˋ', en: 'receipt', note: 'Every receipt is also a lottery ticket. Yes, really.',
      note_zh: '每張發票同時也是一張彩券。對，是真的。' },
    { zh: '載具', py: 'zàijù', zy: 'ㄗㄞˋ ㄐㄩˋ', en: 'e-receipt barcode ("carrier")', note: 'The cashier asks 要載具嗎? It means: do you want the receipt saved to your phone barcode?',
      note_zh: '店員問「要載具嗎？」意思是：發票要不要存到手機條碼裡？' },
    { zh: '悠遊卡', py: 'Yōuyóu kǎ', zy: 'ㄧㄡ ㄧㄡˊ ㄎㄚˇ', en: 'EasyCard', note: 'Bus, train, MRT, convenience store. One card to tap them all.',
      note_zh: '公車、火車、捷運、便利商店，一張卡嗶到底。' },
    { zh: '便利商店', py: 'biànlì shāngdiàn', zy: 'ㄅㄧㄢˋ ㄌㄧˋ ㄕㄤ ㄉㄧㄢˋ', en: 'convenience store', note: 'Food, bills, parcels, printing, wifi, air conditioning. It is basically a government office with snacks.',
      note_zh: '吃的、繳費、寄包裹、列印、wifi、冷氣。基本上就是有賣零食的區公所。' },
    { zh: '夜市', py: 'yèshì', zy: 'ㄧㄝˋ ㄕˋ', en: 'night market', note: 'Dinner, but you walk the whole time.',
      note_zh: '吃晚餐，只是全程都在走路。' },
    { zh: '捷運', py: 'jiéyùn', zy: 'ㄐㄧㄝˊ ㄩㄣˋ', en: 'MRT, the metro', note: 'Do not eat or drink on it. Not even water. They mean it.',
      note_zh: '裡面不能吃東西、不能喝飲料，連水都不行。他們是認真的。' },
    { zh: '機車', py: 'jīchē', zy: 'ㄐㄧ ㄔㄜ', en: 'scooter, motorbike', note: 'Also slang for "annoying, difficult" about a person. Context does a lot of work.',
      note_zh: '也可以用來形容一個人很難搞。全靠上下文。' },
    { zh: '腳踏車', py: 'jiǎotàchē', zy: 'ㄐㄧㄠˇ ㄊㄚˋ ㄔㄜ', en: 'bicycle', note: 'The Taiwan word. Literally "foot-step vehicle".',
      note_zh: '台灣的說法。字面上就是「用腳踏的車」。' },
    { zh: '環島', py: 'huándǎo', zy: 'ㄏㄨㄢˊ ㄉㄠˇ', en: 'a trip around the whole island', note: 'A Taiwan rite of passage: all the way around the island.',
      note_zh: '台灣人的成年禮：繞整座島一圈。' },
    { zh: '垃圾車', py: 'lèsè chē', zy: 'ㄌㄜˋ ㄙㄜˋ ㄔㄜ', en: 'garbage truck', note: 'In Taiwan 垃圾 is lèsè, not lājī. The truck plays music and you run out to meet it.',
      note_zh: '在台灣「垃圾」念 lèsè，不是 lājī。垃圾車會放音樂，你要自己跑出去追。' },
    { zh: '論文', py: 'lùnwén', zy: 'ㄌㄨㄣˋ ㄨㄣˊ', en: 'thesis, academic paper', note: 'The word currently living in my head rent-free.',
      note_zh: '目前在我腦袋裡免費長住的詞。' },
    { zh: '加油', py: 'jiāyóu', zy: 'ㄐㄧㄚ ㄧㄡˊ', en: 'you can do it! (literally "add oil")', note: 'Say it to a friend, a runner, or yourself before a tone drill.',
      note_zh: '可以對朋友說、對跑者說，或是練聲調前對自己說。' }
  ];

  var last = -1;

  function pick() {
    var i = Math.floor(Math.random() * WORDS.length);
    if (WORDS.length > 1 && i === last) i = (i + 1) % WORDS.length;
    last = i;
    return i;
  }

  function wordCard(os, w, small) {
    return os.el('div', { class: 'os-card md-card' + (small ? ' md-card--small' : '') }, [
      os.el('div', { class: 'md-zh os-cjk', lang: 'zh-Hant', text: w.zh }),
      os.el('div', { class: 'md-py', lang: 'zh-Latn', text: w.py }),
      os.el('div', { class: 'md-zy os-cjk', lang: 'zh-Hant', 'aria-label': os.t('zhuyin: ', '注音：') + w.zy, text: w.zy }),
      os.el('div', { class: 'md-en', text: w.en }),
      small ? null : os.el('p', { class: 'md-note os-muted', text: os.pick(w, 'note') })
    ]);
  }

  window.SufalOS.registerApp({
    id: 'mandarin',
    title: '學中文 (mandarin)',
    label: '學中文',
    title_zh: '學中文',
    icon: '學',
    tint: 'blue',
    width: 380,
    order: 80,

    // one random word per hover
    peek: function (el, os) {
      el.appendChild(wordCard(os, WORDS[pick()], true));
      el.appendChild(os.el('span', { class: 'os-muted', text: os.t('Learning Taiwan Mandarin. Around A2.', '正在學中文（台灣版）。大約 A2。') }));
    },

    mount: function (el, os) {
      var at = pick();
      var seen = 1;
      var slot = os.el('div', { class: 'md-slot', role: 'status', 'aria-live': 'polite' });
      var count = os.el('span', { class: 'os-muted', text: '' });

      function show() {
        slot.textContent = '';
        slot.appendChild(wordCard(os, WORDS[at], false));
        count.textContent = seen >= WORDS.length
          ? os.t('That is all ' + WORDS.length + '. You now know as much as I do.', WORDS.length + ' 個全看完了。你現在會的跟我一樣多。')
          : os.t('word ' + seen + ' of ' + WORDS.length + ' this visit', '這次來訪的第 ' + seen + ' / ' + WORDS.length + ' 個詞');
      }

      el.appendChild(os.el('div', { class: 'os-row' }, [
        os.el('h3', { class: 'os-title', text: os.t('Word of the visit', '本次單字') }),
        os.el('span', { class: 'os-tag os-tag--blue', text: os.t('around A2', '大約 A2') })
      ]));
      el.appendChild(slot);
      el.appendChild(os.el('div', { class: 'os-row' }, [
        os.el('button', {
          class: 'os-btn os-btn--primary', type: 'button', text: os.t('another one', '再來一個'),
          onclick: function () { at = (at + 1) % WORDS.length; last = at; seen++; show(); }
        }),
        count
      ]));

      el.appendChild(os.el('p', { class: 'md-about', text: os.t(
        'I\'m learning Taiwan Mandarin: Traditional characters, zhuyin on the side, and the local words (it is 腳踏車 here, thank you). ' +
        'I\'m around A2. These are words that earn their keep in Taichung every single day.',
        '我正在學台灣的中文：繁體字、旁邊配注音，還有在地的說法（這裡叫腳踏車，謝謝）。' +
        '我大約 A2。這些都是在台中每天派得上用場的詞。') }));

      var tracker = os.el('div', { class: 'os-card md-tracker' }, [
        os.el('strong', { text: os.t('The full study tracker', '完整的學習紀錄') }),
        os.el('span', { class: 'os-muted', text: os.t('It is a separate project with its own home. This window is just the highlights reel.', '那是另一個獨立的計畫，有自己的家。這個視窗只是精華片段。') })
      ]);
      var linkSlot = os.el('div', { class: 'md-link' }, os.link(null, os.t('Open the tracker', '打開學習紀錄')));
      tracker.appendChild(linkSlot);
      el.appendChild(tracker);

      os.data('now').then(function (now) {
        if (!linkSlot.isConnected) return;
        linkSlot.textContent = '';
        linkSlot.appendChild(os.link(now && now.mandarin_tracker_url, os.t('Open the tracker', '打開學習紀錄')));
      }).catch(function () { /* keep the disabled "coming soon" button */ });

      show();
    }
  });
})();
