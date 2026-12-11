/* links.url: every social in one place. This is the page to put in an Instagram bio (/#links or /links.html).
   Content: site/data/links.json  ->  [{ "name": "Instagram", "url": "https://...", "note": "optional one-liner" }]
   A url of "PLACEHOLDER" renders as a dashed "soon" button (os.soonButton), never as a broken link. */
(function () {
  'use strict';
  if (!window.SufalOS) return;

  // First letter of the name in a little tile. No brand logos, no emoji.
  function badge(os, name) {
    return os.el('span', { class: 'lk-badge', 'aria-hidden': 'true', text: String(name || '?').charAt(0).toUpperCase() });
  }

  function isReal(os, url) {
    return !os.isPlaceholder(url) && /^(https?:\/\/|mailto:)/i.test(String(url).trim());
  }

  function row(os, item) {
    var name = item && item.name ? String(item.name) : os.t('Mystery link', '神秘連結');
    var note = item && !os.isPlaceholder(item.note) ? String(os.pick(item, 'note')) : '';
    var text = os.el('span', { class: 'lk-text' }, [
      os.el('strong', { text: name }),
      note ? os.el('span', { class: 'os-muted', text: note }) : null
    ]);
    if (isReal(os, item && item.url)) {
      return os.el('a', {
        class: 'os-btn lk-btn', href: String(item.url).trim(), target: '_blank', rel: 'noopener noreferrer'
      }, [badge(os, name), text, os.el('span', { class: 'lk-go', 'aria-hidden': 'true', text: '→' })]);
    }
    // focusable on purpose (aria-disabled, not disabled): keyboard users can still read the row
    return os.soonButton({
      class: 'os-btn lk-btn', 'aria-label': name + os.t(', coming soon', '，敬請期待')
    }, [badge(os, name), text, os.el('span', { class: 'os-tag os-tag--soon', text: os.t('soon', '快了') })],
    name + os.t(' is not connected yet. Soon.', ' 還沒接上，快了。'));
  }

  function shareUrl() {
    return window.location.origin + '/#links';
  }

  // Clipboard API first, old execCommand trick second, and if both fail just show the link.
  function copy(text) {
    function legacy() {
      return new Promise(function (resolve, reject) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        var ok = false;
        try { ta.select(); ta.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        if (ok) resolve(); else reject(new Error('copy failed'));
      });
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(legacy);
    }
    return legacy();
  }

  window.SufalOS.registerApp({
    id: 'links',
    title: 'links.url',
    label: 'links.url',
    title_zh: '連結.url',
    label_zh: '連結.url',
    icon: '連',
    tint: 'blue',
    width: 400,
    order: 40,
    // page: the plain page with the same content. The desktop icon becomes a real link to it (see docs/ARCHITECTURE.md).
    page: 'links.html',

    peek: function (el, os) {
      el.appendChild(os.el('strong', { text: os.t('Every place I exist online.', '我在網路上出沒的所有地方。') }));
      var chips = os.el('div', { class: 'os-row lk-chips' });
      el.appendChild(chips);
      var foot = os.el('span', { class: 'os-muted', text: os.t('Counting my accounts…', '正在數我的帳號…') });
      el.appendChild(foot);
      os.data('links').then(function (links) {
        if (!Array.isArray(links)) links = [];
        var live = 0;
        links.forEach(function (item) {
          var real = isReal(os, item.url);
          if (real) live++;
          chips.appendChild(os.el('span', { class: 'os-tag ' + (real ? 'os-tag--blue' : 'os-tag--soon'), text: item.name }));
        });
        foot.textContent = live
          ? os.t(live + ' of ' + links.length + ' live. One link for your whole stalking session.', links.length + ' 個裡面有 ' + live + ' 個上線了。一個連結，滿足你所有的偷看需求。')
          : os.t('Handles are still being picked. I am an organising freak with an unorganised life.', '帳號名稱還在想。我是整理控，人生卻亂七八糟。');
      }).catch(function () {
        foot.textContent = os.t('The list did not load. I still exist, promise.', '清單載不出來。但我真的存在，我保證。');
      });
    },

    mount: function (el, os) {
      el.appendChild(os.el('h3', { class: 'os-title', text: os.t('All of me, one link', '全部的我，一個連結') }));
      el.appendChild(os.el('p', { class: 'lk-intro', text: os.t('Follow whichever one you like. Follow all of them if you have that kind of time.', '喜歡哪個就追蹤哪個。時間很多的話，全部追蹤也可以。') }));

      var list = os.el('ul', { class: 'os-list lk-list' }, os.el('li', { class: 'os-muted', text: os.t('Fetching my entire online presence…', '正在抓我在網路上的所有足跡…') }));
      el.appendChild(list);

      os.data('links').then(function (links) {
        list.textContent = '';
        if (!Array.isArray(links) || !links.length) {
          list.appendChild(os.el('li', { class: 'os-muted', text: os.t('No links yet. I am very mysterious.', '還沒有連結。我很神秘。') }));
          return;
        }
        var pending = 0;
        links.forEach(function (item) {
          if (!isReal(os, item && item.url)) pending++;
          list.appendChild(os.el('li', null, row(os, item)));
        });
        if (pending) {
          list.appendChild(os.el('li', { class: 'os-muted', text: os.t('Dashed ones are not connected yet. They are coming, I just have to remember my passwords.', '虛線的還沒接上。快了，我只是得先想起密碼。') }));
        }
      }).catch(function () {
        list.textContent = '';
        list.appendChild(os.el('li', { class: 'os-muted', text: os.t('Could not load the list. Blame the wifi, not me.', '清單載不出來。要怪就怪 wifi，別怪我。') }));
      });

      var here = os.el('div', { class: 'os-row lk-here' }, [
        os.el('span', { class: 'os-tag os-tag--pink', text: os.t('also here', '這裡也有') }),
        os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: os.t('Book me', '約我'), onclick: function () { os.open('book'); } }),
        os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: os.t('Buy me chai', '請我喝奶茶'), onclick: function () { os.open('coffee'); } }),
        os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: os.t('Shop', '小店'), onclick: function () { os.open('shop'); } })
      ]);
      el.appendChild(here);

      // Business email from data/config.json. Shown as text so it can be copied even where mailto: does nothing.
      var biz = os.el('div', { class: 'os-card lk-share', hidden: true });
      el.appendChild(biz);
      os.data('config').then(function (cfg) {
        var mail = cfg && cfg.email;
        if (os.isPlaceholder(mail)) return;
        biz.hidden = false;
        biz.appendChild(os.el('span', { class: 'os-muted', text: os.t('Business queries (the serious kind, with budgets):', '合作洽談（認真的那種，有預算的那種）：') }));
        biz.appendChild(os.el('code', { class: 'lk-url', text: mail }));
        biz.appendChild(os.el('div', { class: 'os-row' }, [
          os.el('a', { class: 'os-btn os-btn--primary', href: 'mailto:' + mail, text: os.t('Email me', '寄信給我') }),
          os.el('button', { class: 'os-btn', type: 'button', text: os.t('Copy address', '複製信箱'), onclick: function () {
            copy(mail).then(function () { os.toast(os.t('Email copied. Make it a good one.', '信箱複製好了。信要寫得精彩一點。')); },
              function () { os.toast(os.t('Could not copy. It is ', '複製失敗。信箱是 ') + mail); });
          } })
        ]));
      }).catch(function () {});

      var url = shareUrl();
      el.appendChild(os.el('div', { class: 'os-card lk-share' }, [
        os.el('span', { class: 'os-muted', text: os.t('This page has its own link. Put it in a bio, a group chat, a tattoo.', '這一頁有自己的連結。放在個人簡介、貼到群組，或刺在身上都行。') }),
        os.el('code', { class: 'lk-url', text: url }),
        os.el('button', {
          class: 'os-btn os-btn--primary', type: 'button', text: os.t('Copy my link', '複製我的連結'),
          onclick: function () {
            copy(url).then(function () {
              os.toast(os.t('Copied. Now paste it somewhere people will see it.', '複製好了。現在把它貼到大家看得到的地方。'));
            }, function () {
              os.toast(os.t('Your browser would not let me copy. The link is ', '你的瀏覽器不讓我複製。連結是 ') + url);
            });
          }
        })
      ]));
    }
  });
})();
