/* book-me.cal: book a call with Sufal.
   The real booking happens on a third-party page (Google Calendar appointment schedule or Cal.com).
   Set "bookingUrl" in site/data/config.json. While it is "PLACEHOLDER" the button says booking opens soon.
   The menu below is jokes only. No prices live here; if a price ever exists it belongs on the booking page. */
(function () {
  'use strict';
  if (!window.SufalOS) return;

  // Both languages live side by side (name / name_zh ...) and are read with os.pick() at render time.
  var MENU = [
    { name: 'The 30 minute chat', time: '30 min', blurb: 'A normal call between two normal people. That is the plan, anyway.',
      name_zh: '30 分鐘閒聊', time_zh: '30 分鐘', blurb_zh: '兩個正常人之間的一通正常電話。至少計畫是這樣。' },
    { name: 'You talk, I nod', time: '30 min', blurb: 'You explain your whole situation. I nod like a man who understands.',
      name_zh: '你講，我點頭', time_zh: '30 分鐘', blurb_zh: '你把整個狀況講一遍，我像個聽得懂的人一樣點頭。' },
    { name: 'I talk, you nod', time: 'until stopped', blurb: 'The default setting. I am told I am a good speaker. I was the one who told me.',
      name_zh: '我講，你點頭', time_zh: '講到被阻止為止', blurb_zh: '預設模式。聽說我很會講話。這是我自己跟自己說的。' },
    { name: 'The Mandarin practice round', time: '10 min', blurb: 'We use my entire A2 vocabulary. Then we switch back to English, relieved.',
      name_zh: '中文練習時間', time_zh: '10 分鐘', blurb_zh: '把我全部的 A2 單字用完，然後我們鬆一口氣，換回英文。' },
    { name: 'The awkward silence', time: '5 min', blurb: 'Camera on. Nobody speaks. Strangely popular with introverts.',
      name_zh: '尷尬的沉默', time_zh: '5 分鐘', blurb_zh: '鏡頭打開，沒人說話。意外地很受內向的人歡迎。' },
    { name: 'Could have been an email', time: '0 min', blurb: 'The most efficient option. You do not book anything. We both win.',
      name_zh: '其實寄 email 就好', time_zh: '0 分鐘', blurb_zh: '最有效率的選項。你什麼都不用約，雙贏。' }
  ];

  var PEEK_LINES = [
    ['Today\'s special: you talk, I nod.', '今日特餐：你講，我點頭。'],
    ['Today\'s special: I talk, you nod.', '今日特餐：我講，你點頭。'],
    ['Today\'s special: five minutes of awkward silence.', '今日特餐：五分鐘尷尬的沉默。'],
    ['Today\'s special: a meeting that could have been an email.', '今日特餐：一場其實寄 email 就好的會議。']
  ];

  function isReal(os, url) {
    return !os.isPlaceholder(url) && /^https?:\/\//i.test(String(url).trim());
  }

  window.SufalOS.registerApp({
    id: 'book',
    title: 'book-me.cal',
    label: 'book-me.cal',
    title_zh: '約我.cal',
    label_zh: '約我.cal',
    icon: '約',
    tint: 'pink',
    width: 430,
    height: 560,
    order: 50,

    peek: function (el, os) {
      el.appendChild(os.el('strong', { text: os.t('Put yourself in my calendar.', '把你自己排進我的行事曆。') }));
      var line = PEEK_LINES[Math.floor(Math.random() * PEEK_LINES.length)];
      el.appendChild(os.el('span', { text: os.t(line[0], line[1]) }));
      var status = os.el('span', { class: 'os-tag os-tag--soon', text: os.t('checking the calendar', '查看行事曆中') });
      el.appendChild(os.el('div', null, status));
      os.data('config').then(function (cfg) {
        if (isReal(os, cfg && cfg.bookingUrl)) {
          status.className = 'os-tag';
          status.textContent = os.t('taking bookings', '開放預約中');
        } else {
          status.textContent = os.t('booking opens soon', '即將開放預約');
        }
      }).catch(function () {
        status.textContent = os.t('calendar is hiding', '行事曆躲起來了');
      });
    },

    mount: function (el, os) {
      el.appendChild(os.el('h3', { class: 'os-title', text: os.t('Book a call with me', '跟我約時間聊聊') }));
      el.appendChild(os.el('p', { class: 'bk-intro', text: os.t('I am in Taichung, so my clock is Taiwan time. Pick a meeting style below. They all end up as the same call.', '我在台中，所以我的時間是台灣時間。在下面選一種會議風格吧，反正最後都是同一通電話。') }));

      var picked = os.el('span', { class: 'bk-picked', role: 'status', 'aria-live': 'polite', text: os.t('Nothing picked yet. No pressure. Some pressure.', '還沒選。沒有壓力。好啦，有一點。') });
      var buttons = [];
      var list = os.el('ul', { class: 'os-list bk-menu' });
      MENU.forEach(function (item) {
        var btn = os.el('button', {
          class: 'os-card bk-item', type: 'button', 'aria-pressed': 'false',
          onclick: function () {
            buttons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
            picked.textContent = os.t('You picked "' + item.name + '". Excellent choice. It changes nothing.', '你選了「' + os.pick(item, 'name') + '」。好選擇。什麼都不會改變。');
          }
        }, [
          os.el('span', { class: 'bk-head' }, [
            os.el('strong', { text: os.pick(item, 'name') }),
            os.el('span', { class: 'os-tag os-tag--blue', text: os.pick(item, 'time') })
          ]),
          os.el('span', { class: 'os-muted', text: os.pick(item, 'blurb') })
        ]);
        buttons.push(btn);
        list.appendChild(os.el('li', null, btn));
      });
      el.appendChild(list);
      el.appendChild(picked);

      var cta = os.el('div', { class: 'bk-cta' }, os.el('span', { class: 'os-muted', text: os.t('Checking if my calendar is awake…', '看看我的行事曆醒了沒…') }));
      el.appendChild(cta);

      function soon(note) {
        cta.textContent = '';
        cta.appendChild(os.soonButton({ class: 'os-btn os-btn--primary bk-go' }, os.t('Booking opens soon', '即將開放預約'), os.t('Booking is not open yet. Soon.', '還沒開放預約，快了。')));
        cta.appendChild(os.el('span', { class: 'os-muted', text: note }));
      }

      os.data('config').then(function (cfg) {
        var url = cfg && cfg.bookingUrl;
        if (!isReal(os, url)) {
          soon(os.t('The calendar is not plugged in yet. For now, catch me on whichever social works.', '行事曆還沒接上。現在先到任何一個社群找我吧。'));
          cta.appendChild(os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: os.t('Open my links', '打開我的連結'), onclick: function () { os.open('links'); } }));
          return;
        }
        cta.textContent = '';
        cta.appendChild(os.el('a', {
          class: 'os-btn os-btn--primary bk-go', href: String(url).trim(), target: '_blank', rel: 'noopener noreferrer',
          text: os.t('Pick a time →', '選個時間 →')
        }));
        cta.appendChild(os.el('span', { class: 'os-muted', text: os.t('Opens my real calendar in a new tab. The menu above is a joke, the meeting is not.', '會在新分頁打開我真正的行事曆。上面的選單是開玩笑的，會議不是。') }));
      }).catch(function () {
        soon(os.t('Could not reach the calendar settings. Try again in a bit.', '讀不到行事曆設定。等一下再試試。'));
      });
    }
  });
})();
