/* extras: the small personality bits of Sufal OS, all through the app contract (docs/ARCHITECTURE.md).
   Apps registered here:
     now        now.txt, reads data/now.json
     trash      垃圾桶, a window of obviously fictional "deleted" things
     guestbook  HIDDEN placeholder (no icon). Needs a backend before it can be real. Reachable at #guestbook.
   Desktop touches:
     - a second sticky note (opens now.txt)
     - easter egg: click the SufalOS logo 5 times, or type the Konami code (up up down down left right left right b a)
     - a first-visit boot splash: under 2 seconds, skippable, once per browser, never under reduced motion
   Styles: apps/extras.css. App styles are scoped under .app-now / .app-trash / .app-guestbook.
   Things that live outside a window (sticky note, splash, chai rain) use the "xtra-" class prefix. */
(function () {
  'use strict';
  var os = window.SufalOS;
  if (!os) return;

  var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ------------------------------------------------------------------ now.txt */

  // "2026-11-29" -> { text: "29 Nov 2026", days: <days since then> }, or null if it is not a real date
  function readDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '').trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var days = Math.floor((Date.now() - Date.UTC(y, mo - 1, d)) / 86400000);
    return { text: os.t(d + ' ' + MONTHS[mo - 1] + ' ' + y, y + ' 年 ' + mo + ' 月 ' + d + ' 日'), days: days };
  }

  function updatedLine(now) {
    if (!now || os.isPlaceholder(now.updated)) return os.t('updated: no idea, honestly', '更新時間：老實說，不知道');
    var d = readDate(now.updated);
    if (!d) return os.t('updated: ', '更新時間：') + now.updated;
    var ago = d.days <= 0 ? os.t('today', '今天') : d.days === 1 ? os.t('yesterday', '昨天') : os.t(d.days + ' days ago', d.days + ' 天前');
    return os.t('updated ' + d.text + ' (' + ago + ')', '更新於 ' + d.text + '（' + ago + '）');
  }

  function nowItems(now) {
    return now && Array.isArray(now.items) ? now.items.filter(function (it) { return it && !os.isPlaceholder(it.title); }) : [];
  }

  os.registerApp({
    id: 'now',
    title: 'now.txt',
    label: 'now.txt',
    title_zh: '近況.txt',
    label_zh: '近況.txt',
    icon: '今',
    tint: 'yellow',
    width: 400,
    order: 90,
    // page: the plain page with the same content. The desktop icon becomes a real link to it (see docs/ARCHITECTURE.md).
    page: 'now/',

    peek: function (el) {
      el.appendChild(os.el('strong', { text: os.t('What I\'m up to right now', '我現在在忙什麼') }));
      var list = os.el('ul', { class: 'nw-peek' });
      var foot = os.el('span', { class: 'os-muted', text: os.t('reading the file…', '讀取檔案中…') });
      el.appendChild(list);
      el.appendChild(foot);
      os.data('now').then(function (now) {
        nowItems(now).slice(0, 4).forEach(function (it) { list.appendChild(os.el('li', { text: os.pick(it, 'title') })); });
        foot.textContent = updatedLine(now);
      }).catch(function () { foot.textContent = os.t('Could not read now.txt. Probably busy.', '讀不到近況.txt。大概在忙。'); });
    },

    mount: function (el) {
      var head = os.el('div', { class: 'nw-head' }, [
        os.el('h3', { class: 'os-title', text: os.t('What I\'m doing now', '我現在在做什麼') }),
        os.el('span', { class: 'os-muted nw-updated', text: os.t('opening now.txt…', '正在打開近況.txt…') })
      ]);
      var list = os.el('ul', { class: 'os-list' });
      var foot = os.el('p', { class: 'os-muted nw-foot', text: os.t('A "now" page is a status update that does not need an algorithm. If the date up there looks old, I got busy. Or lazy. Both count as living.', '「近況」頁就是一種不需要演算法的動態更新。如果上面的日期看起來很舊，那就是我太忙了。或太懶。兩種都算有在生活。') });
      el.appendChild(head);
      el.appendChild(list);
      el.appendChild(foot);

      os.data('now').then(function (now) {
        if (!list.isConnected) return;
        var stamp = head.querySelector('.nw-updated');
        var d = now && readDate(now.updated);
        stamp.textContent = updatedLine(now) + (os.isPlaceholder(now && now.where) ? '' : ' · ' + os.pick(now, 'where'));
        if (d && d.days > 90) head.appendChild(os.el('span', { class: 'os-tag os-tag--pink', text: os.t('stale. nag me.', '過期了，快來催我') }));

        var items = nowItems(now);
        if (!items.length) {
          list.appendChild(os.el('li', { class: 'os-muted', text: os.t('Nothing listed. Either I am on holiday or I forgot to update this. Bet on the second.', '什麼都沒列。不是我在放假，就是我忘了更新。賭後者。') }));
          return;
        }
        items.forEach(function (it) {
          var hasWhen = it.when !== undefined && it.when !== null;
          var when = !hasWhen ? null
            : os.isPlaceholder(it.when) ? os.el('span', { class: 'os-tag os-tag--soon', text: os.t('date: to be decided', '日期：未定') })
            : os.el('span', { class: 'os-tag', text: os.pick(it, 'when') });
          list.appendChild(os.el('li', { class: 'os-card nw-item' }, [
            os.el('span', { class: 'nw-glyph os-cjk', lang: 'zh-Hant', 'aria-hidden': 'true', text: os.isPlaceholder(it.icon) ? '今' : it.icon }),
            os.el('div', { class: 'nw-text' }, [
              os.el('strong', { text: os.pick(it, 'title') }),
              os.isPlaceholder(it.text) ? null : os.el('span', { text: os.pick(it, 'text') }),
              when ? os.el('div', null, when) : null
            ])
          ]));
        });
      }).catch(function () {
        if (!list.isConnected) return;
        head.querySelector('.nw-updated').textContent = os.t('now.txt would not open', '近況.txt 打不開');
        list.appendChild(os.el('li', { class: 'os-muted', text: os.t('Could not load what I am doing now. Safe guess: thesis.', '載不出我現在在做什麼。合理猜測：論文。') }));
      });
    }
  });

  /* ------------------------------------------------------------------ trash */

  // All invented, all jokes. None of these are real projects or facts about anyone.
  // File names stay as they are in both languages (they are file names). size_zh / why_zh are read with os.pick().
  var TRASH = [
    { name: 'miscalc_correct_answers.dll', size: '0 KB', why: 'Deleted for being accurate. We do not do that here.',
      why_zh: '因為太準確而被刪除。我們這裡不搞這套。' },
    { name: 'organised_life.zip', size: '0 KB', why: 'Archive is empty. It was always empty.',
      why_zh: '壓縮檔是空的。一直都是空的。' },
    { name: 'wake_up_at_5am.app', size: '5 KB', why: 'Ran once. Crashed at 5:01.',
      why_zh: '只執行過一次。5:01 就當機了。' },
    { name: 'todo_list_of_todo_lists.txt', size: '∞ KB', why: 'Contained a to-do to delete itself. Respect.',
      why_zh: '裡面有一項待辦是「刪掉這份清單」。佩服。' },
    { name: 'perfect_tones_v1.mp3', size: '4 tones', why: 'All four tones came out as the third one.',
      size_zh: '4 個聲調', why_zh: '四個聲調，念出來全都是第三聲。' },
    { name: 'budget_2026_final.xlsx', size: '1 row', why: 'The row said "chai". The total said "no".',
      size_zh: '1 列', why_zh: '那一列寫著「奶茶」。總計寫著「不行」。' },
    { name: 'app_idea_uber_but_for_naps.pitch', size: '12 slides', why: 'Fell asleep during slide 3 of my own pitch.',
      size_zh: '12 頁簡報', why_zh: '報告到第 3 頁，我自己先睡著了。' },
    { name: 'serious_corporate_portfolio.html', size: '404 KB', why: 'Had the word "synergy" in it. Deleted on sight.',
      why_zh: '裡面出現了「綜效」兩個字。看到就刪。' },
    { name: 'thesis_final_FINAL_v9_use_this_one.docx', size: 'classified', why: 'It was not the one to use.',
      size_zh: '機密', why_zh: '結果它不是該用的那一份。' },
    { name: 'inbox_zero.exe', size: '1 KB', why: 'Achieved inbox zero by deleting the inbox.',
      why_zh: '把收件匣整個刪掉，達成收件匣歸零。' }
  ];
  var RESTORE = [
    ['Cannot restore. Some things are deleted for a reason.', '無法還原。有些東西被刪是有原因的。'],
    ['Restore failed: file is too embarrassed to come back.', '還原失敗：檔案覺得太丟臉，不想回來。'],
    ['Nice try. It stays in the bin.', '想得美。它就待在垃圾桶裡。'],
    ['Restored! (No. It was not. I lied.)', '還原成功！（並沒有。我騙你的。）'],
    ['Error 垃: the bin has feelings and it is keeping this one.', '錯誤代碼「垃」：垃圾桶也有感情，這個它要留著。']
  ];

  os.registerApp({
    id: 'trash',
    title: '垃圾桶 (trash)',
    label: 'trash',
    title_zh: '垃圾桶',
    label_zh: '垃圾桶',
    icon: '垃',
    tint: 'white',
    width: 420,
    height: 460,
    order: 95,

    peek: function (el) {
      var t = TRASH[Math.floor(Math.random() * TRASH.length)];
      el.appendChild(os.el('strong', { text: os.t(TRASH.length + ' items. 0 regrets.', TRASH.length + ' 個項目。0 個後悔。') }));
      el.appendChild(os.el('span', { class: 'tr-name', text: t.name }));
      el.appendChild(os.el('span', { class: 'os-muted', text: os.pick(t, 'why') }));
    },

    mount: function (el) {
      var n = 0;
      el.appendChild(os.el('div', { class: 'os-row tr-head' }, [
        os.el('h3', { class: 'os-title', text: os.t('Recently deleted', '最近刪除') }),
        os.el('span', { class: 'os-tag os-tag--pink', text: os.t(TRASH.length + ' items', TRASH.length + ' 個項目') })
      ]));
      el.appendChild(os.el('p', { class: 'os-muted tr-note', text: os.t('Abandoned side projects and other bad ideas. Everything in here is made up. The real ones are worse.', '半途而廢的小計畫，還有其他爛點子。這裡的東西全是編的。真的那些更慘。') }));

      el.appendChild(os.el('ul', { class: 'os-list' }, TRASH.map(function (t) {
        return os.el('li', { class: 'os-card tr-item' }, [
          os.el('div', { class: 'tr-text' }, [
            os.el('span', { class: 'tr-name', text: t.name }),
            os.el('span', { class: 'os-muted', text: os.pick(t, 'size') + ' · ' + os.pick(t, 'why') })
          ]),
          os.el('button', {
            class: 'os-btn os-btn--small', type: 'button', text: os.t('restore', '還原'), 'aria-label': os.t('Restore ', '還原 ') + t.name,
            onclick: function () { var r = RESTORE[n++ % RESTORE.length]; os.toast(os.t(r[0], r[1])); }
          })
        ]);
      })));

      el.appendChild(os.el('div', { class: 'os-row' }, [
        os.el('button', {
          class: 'os-btn os-btn--primary', type: 'button', text: os.t('Empty trash', '清空垃圾桶'),
          onclick: function () { os.toast(os.t('Cannot empty the trash. I might need these someday. (I will not.)', '不能清空。我哪天可能會用到。（不會。）')); }
        }),
        os.el('span', { class: 'os-muted', text: os.t('Taiwan tip: 垃圾 is said lèsè here.', '外國人的小發現：在台灣「垃圾」念 lèsè，不是 lājī。') })
      ]));
    }
  });

  /* ------------------------------------------------------------------ guestbook (hidden placeholder) */

  os.registerApp({
    id: 'guestbook',
    title: 'guestbook.txt',
    label: 'guestbook',
    title_zh: '留言本.txt',
    label_zh: '留言本',
    icon: '客',
    tint: 'pink',
    width: 380,
    order: 99,
    hidden: true, // no desktop icon until it works. Set to false once there is a backend.

    peek: function (el) {
      el.appendChild(os.el('strong', { text: os.t('Guestbook', '留言本') }));
      el.appendChild(os.el('span', { class: 'os-muted', text: os.t('Not open yet. It needs a backend, and this site does not have one.', '還沒開放。它需要後端，而這個網站沒有。') }));
    },

    mount: function (el) {
      el.appendChild(os.el('div', { class: 'os-row' }, [
        os.el('h3', { class: 'os-title', text: os.t('Guestbook', '留言本') }),
        os.el('span', { class: 'os-tag os-tag--soon', text: os.t('coming soon', '敬請期待') })
      ]));
      el.appendChild(os.el('p', { class: 'gb-text', text: os.t(
        'You found the hidden guestbook. Sadly it is a book with no pages yet: this whole site is static files, and a guestbook needs a backend, somewhere to actually store what you write.',
        '你找到隱藏的留言本了。可惜這本目前一頁都沒有：整個網站都是靜態檔案，而留言本需要後端，也就是一個能把你寫的東西真的存起來的地方。') }));
      el.appendChild(os.el('p', { class: 'os-muted gb-text', text: os.t(
        'Until that exists, nothing you type here would go anywhere, so I am not going to pretend with a fake form.',
        '在那之前，你在這裡打的字哪裡都去不了，所以我不打算放一個假表單裝模作樣。') }));
      el.appendChild(os.el('div', { class: 'os-row' }, [
        os.el('button', { class: 'os-btn is-disabled', type: 'button', disabled: true, text: os.t('Sign the guestbook · coming soon', '在留言本上簽名 · 敬請期待') })
      ]));
      el.appendChild(os.el('p', { class: 'os-muted gb-dev', text: os.t(
        'Note for whoever builds this: see apps/extras.js. It needs a small API to save and list messages, plus spam protection and moderation, before hidden can be set to false.',
        '給之後來做這個的人：請看 apps/extras.js。需要一個小 API 來儲存和列出留言，再加上防垃圾留言和審核機制，才能把 hidden 改成 false。') }));
    }
  });

  /* ------------------------------------------------------------------ second sticky note */

  var noteText = os.el('span');
  function drawNote() {
    noteText.textContent = os.t('To do: graduate. Also to do: everything except graduating. Open now.txt.', '待辦：畢業。也是待辦：畢業以外的所有事。打開近況.txt。');
  }
  drawNote();
  os.onLang(drawNote);   // the note lives outside any window, so it redraws itself when the language changes
  os.addDesktopItem(os.el('button', {
    type: 'button', class: 'os-sticky xtra-note',
    onclick: function () { os.open('now'); }
  }, [
    os.el('span', { class: 'xtra-note__zh', lang: 'zh-Hant', 'aria-hidden': 'true', text: '今' }),
    noteText
  ]));

  /* ------------------------------------------------------------------ easter egg: chai mode */

  var CHAI_LINES = [
    ['CHAI MODE. You found the secret. There is no prize, only chai.', '奶茶模式。你發現秘密了。沒有獎品，只有奶茶。'],
    ['More chai. Hydration is important. This does not count as hydration.', '再來一杯。補充水分很重要。但這個不算補充水分。'],
    ['Third cup. The thesis can wait. (It cannot. But still.)', '第三杯了。論文可以等。（其實不行。但還是先喝。）'],
    ['You are still doing this? Honestly, same energy as me. 加油.', '你還在玩？老實說，跟我一個樣。加油。']
  ];
  var chaiCount = 0, chaiBusy = false;

  function chaiMode() {
    var cl = CHAI_LINES[chaiCount++ % CHAI_LINES.length];
    os.toast(os.t(cl[0], cl[1]));
    if (REDUCED || chaiBusy || !document.body) return; // reduced motion: the toast is the whole show
    chaiBusy = true;
    var layer = os.el('div', { class: 'xtra-rain', 'aria-hidden': 'true' });
    var glyphs = ['茶', '茶', '奶', '茶', '糖'];
    for (var i = 0; i < 26; i++) {
      layer.appendChild(os.el('span', {
        lang: 'zh-Hant', text: glyphs[i % glyphs.length],
        style: {
          left: (2 + Math.random() * 92).toFixed(1) + '%',
          fontSize: (1.1 + Math.random() * 1.6).toFixed(2) + 'rem',
          animationDelay: (Math.random() * 1.1).toFixed(2) + 's',
          animationDuration: (1.6 + Math.random() * 1.2).toFixed(2) + 's'
        }
      }));
    }
    document.body.appendChild(layer);
    setTimeout(function () {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
      chaiBusy = false;
    }, 4200);
  }

  // Konami code. Only listens, never blocks a key.
  var KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  var kAt = 0;
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = ev.key && ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (k === KONAMI[kAt]) kAt++;
    else kAt = k === KONAMI[0] ? 1 : 0;
    if (kAt === KONAMI.length) { kAt = 0; chaiMode(); }
  });

  // Five quick clicks on the logo.
  function bindLogo() {
    var logo = document.querySelector('.os-logo');
    if (!logo) return;
    var clicks = 0, timer = null;
    logo.addEventListener('click', function () {
      clicks++;
      clearTimeout(timer);
      timer = setTimeout(function () { clicks = 0; }, 1600);
      if (clicks >= 5) { clicks = 0; chaiMode(); }
    });
  }

  /* ------------------------------------------------------------------ first-visit boot splash */

  var SPLASH_KEY = 'sufalos.booted';
  var SPLASH_MS = 1500;   // visible time; plus a 200ms fade = 1.7s in total

  function bootSplash() {
    if (REDUCED || !document.body) return;
    if (!document.querySelector('.os-desktop')) return;          // not the desktop page
    if (String(window.location.hash || '').length > 1) return;   // deep link: get out of the way
    try {
      if (window.localStorage.getItem(SPLASH_KEY)) return;
      window.localStorage.setItem(SPLASH_KEY, '1');
    } catch (e) { return; } // no storage = cannot promise "only once", so never show it

    var splash = os.el('div', { class: 'xtra-boot', role: 'presentation' }, [
      os.el('div', { class: 'xtra-boot__box' }, [
        os.el('div', { class: 'xtra-boot__logo', text: 'SufalOS' }),
        os.el('div', { class: 'xtra-boot__line', text: os.t('> SufalOS booting...', '> SufalOS 開機中...') }),
        os.el('div', { class: 'xtra-boot__line', text: os.t('> loading chai... ok', '> 載入奶茶... ok') }),
        os.el('div', { class: 'xtra-boot__line', text: os.t('> loading wrong answers... ok', '> 載入錯誤答案... ok') }),
        os.el('div', { class: 'xtra-boot__line', text: os.t('> organising life... failed (as expected)', '> 整理人生... 失敗（意料之中）') }),
        os.el('div', { class: 'xtra-boot__bar' }, os.el('span')),
        os.el('div', { class: 'xtra-boot__skip', text: os.t('click or press any key to skip', '點一下或按任意鍵跳過') })
      ])
    ]);
    var done = false, timer = null;

    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey, true);
      splash.classList.add('is-leaving');
      setTimeout(function () { if (splash.parentNode) splash.parentNode.removeChild(splash); }, 200);
    }
    function onKey(ev) {
      if (ev.key === 'Shift' || ev.key === 'Control' || ev.key === 'Alt' || ev.key === 'Meta') return;
      // Escape here means "skip the splash", not "close the window behind it"
      if (ev.key === 'Escape' || ev.key === 'Esc') { ev.preventDefault(); ev.stopPropagation(); }
      finish();
    }

    splash.addEventListener('pointerdown', finish);
    splash.addEventListener('click', finish);
    window.addEventListener('keydown', onKey, true);
    document.body.appendChild(splash);
    timer = setTimeout(finish, SPLASH_MS);
  }

  /* ------------------------------------------------------------------ start */

  function start() {
    try { bindLogo(); } catch (e) { if (window.console) console.error('[extras]', e); }
  }

  try { bootSplash(); } catch (e) { if (window.console) console.error('[extras]', e); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
