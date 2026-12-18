/* miscalc.exe: the wrong-answer calculator, and the REFERENCE APP for the Sufal OS contract.
   Copy this file's shape for new apps (see docs/ARCHITECTURE.md). Its styles are in apps/miscalc.css.
   The wrong-answer rules live in js/miscalc.js (window.miscalc). Do not re-implement them here. */
(function () {
  'use strict';
  if (!window.SufalOS) return;

  var OPS = ['+', '-', '×', '÷'];
  var CHIPS = ['1+1', '7×8', '10×10+10', '9÷0'];
  var KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '-', '0', '.', '⌫', '+'];
  var KEY_NAMES = { '÷': ['divide', '除以'], '×': ['times', '乘以'], '-': ['minus', '減'], '+': ['plus', '加'], '⌫': ['backspace', '倒退'], '.': ['point', '小數點'] };

  // Bilingual rule: never keep a translated string in a variable up here. Call os.t('English', '中文')
  // inside peek() / mount(), which the shell runs again whenever the language changes.
  function solve(expr) {
    var os = window.SufalOS;
    if (typeof window.miscalc !== 'function') return { text: os.t('The maths engine did not load. Somehow this is still my most accurate answer.', '數學引擎沒載入。但這居然還是我最準確的答案。'), kind: 'error' };
    return window.miscalc(expr, undefined, os.lang());
  }

  function randomSum() {
    var a = 1 + Math.floor(Math.random() * 12), b = 1 + Math.floor(Math.random() * 12);
    return a + OPS[Math.floor(Math.random() * OPS.length)] + b;
  }

  window.SufalOS.registerApp({
    id: 'miscalc',
    title: 'miscalc.exe',
    label: 'miscalc.exe',
    title_zh: '亂算機.exe',   // optional: used for the title bar / icon when the language is Chinese
    label_zh: '亂算機.exe',
    icon: '算',
    tint: 'white',
    width: 360,
    order: 10,

    // Hover preview: a fresh wrong sum on every hover.
    peek: function (el, os) {
      var r = solve(randomSum());
      el.appendChild(os.el('div', { class: 'os-screen mc-screen', 'data-kind': r.kind, text: r.text }));
      el.appendChild(os.el('span', { class: 'os-muted', text: os.t('Wrong answers only. Hard sums get judged.', '只提供錯誤答案。太難的題目會被我唸。') }));
    },

    mount: function (el, os) {
      var ruined = 0;
      var out = os.el('div', { class: 'mc-out', text: '2+2 = 5' });
      function tallyText() { return os.t('sums ruined: ', '已毀掉的算式：') + ruined; }
      var tally = os.el('small', { text: tallyText() });
      var screen = os.el('div', { class: 'os-screen mc-screen', 'data-kind': 'answer', role: 'status', 'aria-live': 'polite' }, [tally, out]);
      var input = os.el('input', {
        class: 'os-input', type: 'text', value: '2+2', inputmode: 'text', autocomplete: 'off',
        autocapitalize: 'off', spellcheck: 'false', 'aria-label': os.t('Sum to get wrong', '要算錯的算式')
      });

      function run(expr) {
        if (typeof expr === 'string') input.value = expr;
        var r = solve(input.value);
        out.textContent = r.text;
        screen.setAttribute('data-kind', r.kind);
        if (r.kind !== 'error') { ruined++; tally.textContent = tallyText(); }
      }

      var form = os.el('form', { class: 'os-row', onsubmit: function (ev) { ev.preventDefault(); run(); } }, [
        input,
        os.el('button', { class: 'os-btn os-btn--primary', type: 'submit', 'aria-label': os.t('Equals (wrongly)', '等於（算錯的）'), text: '=' })
      ]);

      var chips = os.el('div', { class: 'os-row', role: 'group', 'aria-label': os.t('Try one of these', '試試這幾題') }, CHIPS.map(function (c) {
        return os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: c, onclick: function () { run(c); } });
      }));

      var keys = os.el('div', { class: 'mc-keys', role: 'group', 'aria-label': os.t('Keypad', '數字鍵盤') }, KEYS.map(function (k) {
        var isOp = OPS.indexOf(k) >= 0;
        return os.el('button', {
          class: 'os-btn' + (isOp ? ' mc-op' : ''), type: 'button', text: k, 'aria-label': KEY_NAMES[k] ? os.t(KEY_NAMES[k][0], KEY_NAMES[k][1]) : k,
          onclick: function () {
            if (k === '⌫') input.value = input.value.slice(0, -1);
            else input.value += k;
          }
        });
      }));

      var bottom = os.el('div', { class: 'os-row' }, [
        os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: 'C', 'aria-label': os.t('Clear', '清除'), onclick: function () { input.value = ''; out.textContent = os.t('Cleared. Like my schedule.', '清空了。跟我的行事曆一樣。'); screen.setAttribute('data-kind', 'answer'); } }),
        os.el('button', { class: 'os-btn os-btn--small', type: 'button', text: os.t('surprise me', '隨便來一題'), onclick: function () { run(randomSum()); } }),
        os.el('span', { class: 'os-muted', text: os.t('Wrong answers only.', '只提供錯誤答案。') })
      ]);

      el.appendChild(screen);
      el.appendChild(form);
      el.appendChild(chips);
      el.appendChild(keys);
      el.appendChild(bottom);
    }
    // no unmount needed: no timers, and the DOM is thrown away on close
  });
})();
