/* chai.exe (app id is still "coffee", so #coffee and coffee.html keep working): "Have too much money? Just donate to me."
   The wording is "buy me chai" / 請我喝杯奶茶. The actual tipping happens on Buy Me a Coffee or Ko-fi. Set "kofiUrl", "buyMeACoffeeUrl" and "gumroadProfile" in site/data/config.json.
   While it is "PLACEHOLDER" the button is disabled and says the tip jar opens soon.
   The slider is pointless on purpose. It takes no money and stores nothing. */
(function () {
  'use strict';
  if (!window.SufalOS) return;

  // Slider 0..100. First level whose max is >= the value wins.
  // English and Chinese side by side (tag / tag_zh ...), read with os.pick() at render time.
  var LEVELS = [
    { max: 9, tag: 'broke', verdict: 'You have no money.', line: 'Same. Close this window, we suffer together. Emotional support is free.',
      tag_zh: '沒錢', verdict_zh: '你沒有錢。', line_zh: '我也是。把視窗關掉，我們一起苦。精神支持免費。' },
    { max: 29, tag: 'fine', verdict: 'You have some money.', line: 'Keep it. Buy yourself a chai. Think of me while you drink it.',
      tag_zh: '還行', verdict_zh: '你有一點錢。', line_zh: '留著吧。買杯奶茶給自己，喝的時候想我一下。' },
    { max: 49, tag: 'comfortable', verdict: 'You have a healthy amount of money.', line: 'One chai will not hurt you. It will not even sting.',
      tag_zh: '小康', verdict_zh: '你的錢，數量很健康。', line_zh: '一杯奶茶傷不了你，連痛都不會痛。' },
    { max: 69, tag: 'suspicious', verdict: 'You have more money than plans.', line: 'I have more plans than money. You can see where this is going.',
      tag_zh: '可疑', verdict_zh: '你的錢比你的計畫還多。', line_zh: '我的計畫比我的錢還多。你應該知道接下來要做什麼了。' },
    { max: 89, tag: 'too much', verdict: 'This is officially too much money.', line: 'It is heavy. It is a burden. Let me carry some of it for you.',
      tag_zh: '太多了', verdict_zh: '這已經正式算是錢太多了。', line_zh: '很重，是個負擔。讓我幫你分擔一點。' },
    { max: 99, tag: 'way too much', verdict: 'You just bought something to feel something.', line: 'Buy me a chai instead. You will feel roughly the same, and I get a chai.',
      tag_zh: '多到誇張', verdict_zh: '你剛剛買東西，只是為了有點感覺。', line_zh: '不如請我喝杯奶茶。感覺差不多，而且我還多一杯奶茶。' },
    { max: 100, tag: 'problem', verdict: 'You are the economy.', line: 'Hello. I am Sufal. I am a very good cause. Please scroll down.',
      tag_zh: '有問題', verdict_zh: '你就是經濟本身。', line_zh: '你好，我是 Sufal。我是個很值得贊助的對象。請往下滑。' }
  ];

  // [English name, English reason, 中文名稱, 中文理由]
  var FUNDS = [
    ['Chai', 'mostly chai. The button is not a metaphor', '奶茶', '大部分是奶茶。按鈕不是比喻'],
    ['Travel', 'I want to see the whole world and so far I have seen some of it', '旅行', '我想看遍全世界，目前只看了一點點'],
    ['Video gear', 'so the Taiwan videos stop looking like they were filmed on a potato', '拍片器材', '這樣我拍的台灣影片，才不會看起來像監視器畫面']
  ];

  function level(v) {
    for (var i = 0; i < LEVELS.length; i++) if (v <= LEVELS[i].max) return LEVELS[i];
    return LEVELS[LEVELS.length - 1];
  }

  function isReal(os, url) {
    return !os.isPlaceholder(url) && /^https?:\/\//i.test(String(url).trim());
  }

  window.SufalOS.registerApp({
    id: 'coffee',
    title: 'chai.exe',
    label: 'chai.exe',
    title_zh: '請我喝奶茶.exe',
    label_zh: '請我喝奶茶.exe',
    icon: '茶',
    tint: 'yellow',
    width: 400,
    order: 60,

    peek: function (el, os) {
      var v = Math.floor(Math.random() * 101);
      var l = level(v);
      el.appendChild(os.el('strong', { text: os.t('Have too much money? Donate to me.', '錢太多嗎？捐給我。') }));
      el.appendChild(os.el('div', { class: 'cf-meter', 'aria-hidden': 'true' }, os.el('span', { style: { width: v + '%' } })));
      el.appendChild(os.el('span', { text: os.t('Random visitor scan: ' + v + '% too rich. ', '隨機訪客掃描：有錢過頭 ' + v + '%。') + os.pick(l, 'verdict') }));
      el.appendChild(os.el('span', { class: 'os-muted', text: os.t('Funds chai, travel and video gear.', '用來買奶茶、旅行和拍片器材。') }));
    },

    mount: function (el, os) {
      el.appendChild(os.el('h3', { class: 'os-title cf-shout', text: os.t('Have too much money?', '錢太多嗎？') }));
      el.appendChild(os.el('p', { class: 'cf-sub', text: os.t('Just donate to me. Buy me a chai. It is the fastest way to get rid of it.', '直接捐給我吧。請我喝杯奶茶，這是把錢花掉最快的方法。') }));

      var verdict = os.el('strong', { class: 'cf-verdict' });
      var line = os.el('span', { class: 'cf-line' });
      var tag = os.el('span', { class: 'os-tag os-tag--pink' });
      var readout = os.el('div', { class: 'os-screen cf-screen', role: 'status', 'aria-live': 'polite' }, [
        os.el('span', { class: 'cf-screen-top' }, [tag]), verdict, line
      ]);

      var slider = os.el('input', {
        class: 'cf-slider', type: 'range', min: '0', max: '100', step: '1', value: '42', id: 'cf-slider'
      });
      function update() {
        var v = parseInt(slider.value, 10) || 0;
        var l = level(v);
        tag.textContent = v + '% · ' + os.pick(l, 'tag');
        verdict.textContent = os.pick(l, 'verdict');
        line.textContent = os.pick(l, 'line');
        slider.setAttribute('aria-valuetext', os.t(v + ' percent. ', v + '%。') + os.pick(l, 'verdict'));
      }
      slider.addEventListener('input', update);
      update();

      el.appendChild(os.el('div', { class: 'os-card cf-box' }, [
        os.el('label', { class: 'cf-label', for: 'cf-slider', text: os.t('How much money is too much money?', '多少錢才算太多錢？') }),
        slider,
        os.el('div', { class: 'cf-ends os-muted', 'aria-hidden': 'true' }, [os.el('span', { text: os.t('none', '沒有') }), os.el('span', { text: os.t('help, it keeps coming', '救命，錢一直進來') })]),
        readout
      ]));

      var cta = os.el('div', { class: 'cf-cta' }, os.el('span', { class: 'os-muted', text: os.t('Looking for the tip jar…', '正在找打賞罐…') }));
      el.appendChild(cta);

      function soon(note) {
        cta.textContent = '';
        cta.appendChild(os.soonButton({ class: 'os-btn os-btn--primary cf-go' }, os.t('Chai fund opens soon', '打賞罐即將開張'), os.t('The chai fund is not open yet. Keep the money warm for me.', '打賞罐還沒開張。錢先幫我保溫一下。')));
        cta.appendChild(os.el('span', { class: 'os-muted', text: note }));
      }

      // Three ways to pay, each switched on by pasting its page address into site/data/config.json:
      // "kofiUrl" (Ko-fi), "buyMeACoffeeUrl" (Buy Me a Coffee; the older "coffeeUrl" still works), "gumroadProfile" (Gumroad shop).
      // Anything still "PLACEHOLDER" shows as a "soon" button, never as a broken link.
      os.data('config').then(function (cfg) {
        cfg = cfg || {};
        var ways = [
          { url: cfg.kofiUrl, en: 'Buy me chai on Ko-fi', zh: '在 Ko-fi 請我喝奶茶', name: 'Ko-fi' },
          { url: isReal(os, cfg.buyMeACoffeeUrl) ? cfg.buyMeACoffeeUrl : cfg.coffeeUrl, en: 'Buy Me a Coffee (it will be chai)', zh: 'Buy Me a Coffee（其實是奶茶）', name: 'Buy Me a Coffee' },
          { url: cfg.gumroadProfile, en: 'Buy something silly on Gumroad', zh: '到 Gumroad 買點沒用的東西', name: 'Gumroad' }
        ];
        var open = 0;
        cta.textContent = '';
        ways.forEach(function (w, i) {
          var cls = 'os-btn cf-go' + (i === 0 ? ' os-btn--primary' : '');
          if (isReal(os, w.url)) {
            open++;
            cta.appendChild(os.el('a', { class: cls, href: String(w.url).trim(), target: '_blank', rel: 'noopener noreferrer', text: os.t(w.en + ' \u2192', w.zh + ' \u2192') }));
          } else {
            cta.appendChild(os.soonButton({ class: cls + ' is-disabled' }, os.t(w.name + ' \u00b7 opens soon', w.name + ' \u00b7 即將開張'), os.t(w.name + ' is not connected yet. Keep the money warm for me.', w.name + ' 還沒接上。錢先幫我保溫一下。')));
          }
        });
        cta.appendChild(os.el('span', { class: 'os-muted', text: open
          ? os.t('Opens in a new tab. The slider above is decorative, you choose the real amount there.', '會在新分頁打開。上面的滑桿只是裝飾，真正的金額到那邊再選。')
          : os.t('The jars are not set up yet. Hold on to your money for now. I know, it is hard.', '罐子都還沒準備好。錢你先留著。我知道，很難。') }));
      }).catch(function () {
        soon(os.t('Could not find the jar. Try again in a bit.', '找不到罐子。等一下再試試。'));
      });

      var funds = os.el('ul', { class: 'os-list cf-funds' });
      FUNDS.forEach(function (f) {
        funds.appendChild(os.el('li', null, [os.el('strong', { text: os.t(f[0] + ': ', f[2] + '：') }), os.t(f[1] + '.', f[3] + '。')]));
      });
      el.appendChild(os.el('div', { class: 'cf-honest' }, [
        os.el('span', { class: 'os-tag', text: os.t('where it will probably go', '錢大概會去哪') }),
        funds,
        os.el('span', { class: 'os-muted', text: os.t('A forecast, not an audit. You get nothing back except my gratitude, which is loud.', '這是預測，不是帳目。你什麼都拿不回來，除了我的感謝，而且很大聲。') })
      ]));
    }
  });
})();
