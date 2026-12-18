// readme.txt: the plain-text version of this site, in a window.
// The words are NOT in this file. They live in index.html, in the .os-static block (#os-readme-en and
// #os-readme-zh). That block is the page for visitors and crawlers without JavaScript; this app shows the same
// text, so there is one place to edit. Styles: css/os.css (".os-readme").
(function () {
  'use strict';
  var OS = window.SufalOS;
  if (!OS) return;

  function source(os) {
    return document.getElementById(os.lang() === 'zh' ? 'os-readme-zh' : 'os-readme-en') || document.getElementById('os-readme-en');
  }

  // <h2> -> <h3> and so on: inside a window the title bar is already the <h2>
  function retag(root, from, to) {
    Array.prototype.slice.call(root.querySelectorAll(from)).forEach(function (old) {
      var fresh = document.createElement(to);
      fresh.className = old.className;
      while (old.firstChild) fresh.appendChild(old.firstChild);
      old.parentNode.replaceChild(fresh, old);
    });
  }

  OS.registerApp({
    id: 'readme',
    title: 'readme.txt',
    label: 'readme.txt',
    title_zh: '讀我.txt',
    label_zh: '讀我.txt',
    icon: '讀',
    tint: 'white',
    width: 480,
    height: 560,
    order: 120,
    keywords: 'readme help faq',

    peek: function (el, os) {
      el.appendChild(os.el('strong', { text: os.t('The whole site as plain text.', '整個網站的純文字版。') }));
      el.appendChild(os.el('span', { text: os.t('Who I am, every page, every app, and how to link straight to a window.', '我是誰、每一頁、每個 app，還有怎麼直接連到某個視窗。') }));
      el.appendChild(os.el('span', { class: 'os-muted', text: os.t('Also what you get with JavaScript off.', '關掉 JavaScript 時看到的也是這一份。') }));
    },

    mount: function (el, os) {
      var T = os.t, src = source(os), h1 = document.querySelector('.os-static h1');
      el.appendChild(os.el('h3', { class: 'os-title', text: (h1 && h1.textContent) || T('Read me', '讀我') }));
      if (!src) {
        el.appendChild(os.el('p', { class: 'os-muted', text: T('The readme went missing. It was right here.', '讀我檔不見了。剛剛明明還在這裡。') }));
        return;
      }
      var copy = src.cloneNode(true);
      copy.removeAttribute('id');
      Array.prototype.slice.call(copy.querySelectorAll('noscript')).forEach(function (n) { n.parentNode.removeChild(n); });
      retag(copy, 'h3', 'h4');
      retag(copy, 'h2', 'h3');
      // the name of an app becomes a button that opens it
      Array.prototype.slice.call(copy.querySelectorAll('[data-app]')).forEach(function (b) {
        var id = b.getAttribute('data-app'), app = os.app(id);
        if (!app) return;   // not installed: the name stays plain text
        b.parentNode.replaceChild(os.el('button', {
          type: 'button', class: 'os-btn os-btn--small os-readme__name', text: b.textContent,
          'aria-label': T('Open ', '開啟 ') + app.title, onclick: function () { os.open(id); }
        }), b);
      });
      Array.prototype.slice.call(copy.querySelectorAll('[data-find]')).forEach(function (b) {
        if (typeof os.find !== 'function') return;
        b.parentNode.replaceChild(os.el('button', {
          type: 'button', class: 'os-btn os-btn--small os-readme__name', text: b.textContent, onclick: function () { os.find(); }
        }), b);
      });
      el.appendChild(copy);
    }
  });
})();
