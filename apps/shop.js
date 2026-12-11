/* shop.gumroad: silly products. Checkout happens on Gumroad, this window only lists things.
   Content: site/data/products.json  ->  [{ "name", "blurb", "price", "gumroad" }]
     price    e.g. "NT$300" (shown exactly as written), or "PLACEHOLDER"  -> "price TBD"
     gumroad  the product's Gumroad URL, or "PLACEHOLDER"                -> dashed "not listed yet"
     draft    true = an idea Sufal has not approved yet: hidden from the shop until the flag is removed
   Optional: "gumroadProfile" in site/data/config.json adds a "whole shop on Gumroad" button. */
(function () {
  'use strict';
  if (!window.SufalOS) return;

  function isReal(os, url) {
    return !os.isPlaceholder(url) && /^https?:\/\//i.test(String(url).trim());
  }

  // "draft": true = an idea Sufal has not approved yet. Drafts are never shown.
  function live(items) {
    return Array.isArray(items) ? items.filter(function (p) { return p && p.draft !== true; }) : [];
  }

  function card(os, p, n) {
    var name = p && !os.isPlaceholder(p.name) ? String(os.pick(p, 'name')) : os.t('Unnamed thing', '沒名字的東西');
    var priced = p && !os.isPlaceholder(p.price);
    var buy = isReal(os, p && p.gumroad)
      ? os.el('a', {
        class: 'os-btn os-btn--primary sh-buy', href: String(p.gumroad).trim(), target: '_blank', rel: 'noopener noreferrer',
        'aria-label': os.t('Buy ' + name + ' on Gumroad', '在 Gumroad 購買「' + name + '」'), text: os.t('Buy →', '購買 →')
      })
      : os.soonButton({ class: 'os-btn sh-buy', 'aria-label': name + os.t(', not listed yet', '，尚未上架') }, os.t('Not listed yet', '尚未上架'), os.t(name + ' is not for sale yet. Soon.', '「' + name + '」還沒開賣，快了。'));

    return os.el('li', { class: 'os-card sh-card' }, [
      os.el('span', { class: 'sh-no', 'aria-hidden': 'true', text: 'No. ' + (n < 10 ? '0' : '') + n }),
      os.el('strong', { class: 'sh-name', text: name }),
      p && !os.isPlaceholder(p.blurb) ? os.el('span', { class: 'sh-blurb', text: String(os.pick(p, 'blurb')) }) : null,
      os.el('div', { class: 'sh-foot' }, [
        os.el('span', { class: 'os-tag ' + (priced ? '' : 'os-tag--soon'), text: priced ? String(p.price) : os.t('price TBD', '價格未定') }),
        buy
      ])
    ]);
  }

  window.SufalOS.registerApp({
    id: 'shop',
    title: 'shop.gumroad',
    label: 'shop.gumroad',
    title_zh: '小店.gumroad',
    label_zh: '小店.gumroad',
    icon: '店',
    tint: 'white',
    width: 560,
    height: 560,
    order: 70,

    peek: function (el, os) {
      el.appendChild(os.el('strong', { text: os.t('Things you do not need. By me.', '你不需要的東西。我出品。') }));
      var pick = os.el('div', { class: 'os-card sh-peek', text: os.t('Opening the shutters…', '正在拉開鐵門…') });
      var foot = os.el('span', { class: 'os-muted', text: '' });
      el.appendChild(pick);
      el.appendChild(foot);
      os.data('products').then(function (items) {
        items = live(items);
        if (!items.length) { pick.textContent = os.t('Shelves are empty. Very exclusive.', '架上是空的。非常限量。'); return; }
        var p = items[Math.floor(Math.random() * items.length)];
        pick.textContent = '';
        pick.appendChild(os.el('span', { class: 'os-tag os-tag--blue', text: os.t('on the shelf', '架上商品') }));
        pick.appendChild(os.el('strong', { text: os.pick(p, 'name') }));
        pick.appendChild(os.el('span', { class: 'os-muted', text: os.isPlaceholder(p.price) ? os.t('price TBD', '價格未定') : String(p.price) }));
        var listed = items.filter(function (x) { return isReal(os, x.gumroad); }).length;
        foot.textContent = os.t(items.length + ' products, ' + (listed ? listed + ' buyable.' : 'none buyable yet. A bold retail strategy.'), items.length + ' 件商品，' + (listed ? listed + ' 件買得到。' : '目前一件都買不到。很大膽的零售策略。'));
      }).catch(function () {
        pick.textContent = os.t('The shop did not load. Your wallet is safe for now.', '小店載不出來。你的錢包暫時安全。');
      });
    },

    mount: function (el, os) {
      el.appendChild(os.el('h3', { class: 'os-title', text: os.t('The shop of questionable value', '價值可疑的小店') }));
      el.appendChild(os.el('p', { class: 'sh-intro', text: os.t('Small, silly things. Checkout is on Gumroad, so I never see your card. I only see that you bought a cup.', '小小的、沒什麼用的東西。結帳在 Gumroad，所以我看不到你的卡號，只看得到你買了一個杯子。') }));

      var grid = os.el('ul', { class: 'sh-grid' }, os.el('li', { class: 'os-muted', text: os.t('Stocking the shelves…', '正在補貨…') }));
      el.appendChild(grid);
      var foot = os.el('div', { class: 'sh-end' });
      el.appendChild(foot);

      os.data('products').then(function (items) {
        grid.textContent = '';
        items = live(items);
        if (!items.length) {
          grid.appendChild(os.el('li', { class: 'os-muted', text: os.t('Nothing for sale yet. Come back when I have had an idea.', '還沒有東西賣。等我有點子了再來。') }));
          return;
        }
        var unlisted = 0;
        items.forEach(function (p, i) {
          if (!isReal(os, p && p.gumroad)) unlisted++;
          grid.appendChild(card(os, p, i + 1));
        });
        if (unlisted) {
          foot.appendChild(os.el('span', { class: 'os-muted', text: unlisted === items.length
            ? os.t('Nothing is listed yet. I am still deciding what a signed cup is worth. Current estimate: the cup.', '還沒有東西上架。我還在想簽名杯值多少錢。目前估價：一個杯子的錢。')
            : os.t('Dashed buttons are not listed yet. Prices appear when I work up the courage.', '虛線按鈕代表還沒上架。等我鼓起勇氣，價格就會出現。') }));
        }
      }).catch(function () {
        grid.textContent = '';
        grid.appendChild(os.el('li', { class: 'os-muted', text: os.t('Could not load the products. The shop is closed for technical reasons, which is the best kind of closed.', '商品載不出來。本店因技術問題暫停營業，這是最體面的一種暫停營業。') }));
      });

      os.data('config').then(function (cfg) {
        if (isReal(os, cfg && cfg.gumroadProfile)) {
          foot.appendChild(os.el('a', {
            class: 'os-btn os-btn--small', href: String(cfg.gumroadProfile).trim(), target: '_blank', rel: 'noopener noreferrer',
            text: os.t('See the whole shop on Gumroad →', '到 Gumroad 看整間店 →')
          }));
        }
      }).catch(function () { /* no profile link, nothing to show */ });
    }
  });
})();
