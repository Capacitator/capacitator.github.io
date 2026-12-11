// poems.txt: Sufal's poems, from data/poems.json. How to add one: see the _readme in that file.
(function () {
  'use strict';
  if (!window.SufalOS) return;

  function load(os) {
    return os.data('poems').then(function (d) {
      var list = (d && Array.isArray(d.poems)) ? d.poems.slice() : [];
      list.sort(function (a, b) { return (b.date || '') < (a.date || '') ? -1 : 1; });
      return list;
    });
  }
  function lines(os, p) {
    var t = os.pick(p, 'text');
    if (typeof t === 'string') t = t.split('\n');
    return Array.isArray(t) ? t : [];
  }

  window.SufalOS.registerApp({
    id: 'poems',
    title: 'poems.txt',
    title_zh: '詩.txt',
    label: 'poems.txt',
    label_zh: '詩.txt',
    icon: '詩',
    tint: 'white',
    width: 440,
    height: 520,
    order: 27,
    // page: the plain page with the same content. The desktop icon becomes a real link to it (see docs/ARCHITECTURE.md).
    page: 'poems/',

    peek: function (el, os) {
      var T = os.t;
      el.appendChild(os.el('strong', { text: T('Poems. Mine. Brace yourself.', '詩。我寫的。請做好心理準備。') }));
      var body = os.el('p', { class: 'os-muted', text: T('Finding the notebook…', '在找筆記本…') });
      el.appendChild(body);
      load(os).then(function (list) {
        if (!list.length) { body.textContent = T('No poems yet. The feelings are still loading.', '還沒有詩。情緒還在載入中。'); return; }
        var p = list[0], l = lines(os, p).filter(Boolean).slice(0, 2);
        body.textContent = list.length + T(list.length === 1 ? ' poem. Latest: ' : ' poems. Latest: ', ' 首。最新：') + os.pick(p, 'title');
        if (l.length) el.appendChild(os.el('p', { class: 'po-text', text: l.join('\n') }));
      }).catch(function () { body.textContent = T('The notebook did not open.', '筆記本打不開。'); });
    },

    mount: function (el, os) {
      var T = os.t;
      el.appendChild(os.el('h3', { class: 'os-title', text: T('Poems', '詩') }));
      el.appendChild(os.el('p', { class: 'po-intro', text: T('Things I wrote when nobody asked. Newest first.', '沒人要求、我還是寫了的東西。最新的在最上面。') }));
      var list = os.el('div', { class: 'po-list' }, os.el('p', { class: 'os-muted', text: T('Finding the notebook…', '在找筆記本…') }));
      el.appendChild(list);
      load(os).then(function (poems) {
        list.textContent = '';
        if (!poems.length) { list.appendChild(os.el('p', { class: 'os-muted', text: T('No poems yet. The feelings are still loading.', '還沒有詩。情緒還在載入中。') })); return; }
        poems.forEach(function (p) {
          var l = lines(os, p), note = os.pick(p, 'note');
          // data-key lets a link open this one poem: #poems/<poem id> (os.reveal)
          list.appendChild(os.el('article', { class: 'os-card po-poem', 'data-key': /^[\w.-]{1,120}$/.test(String(p.id)) ? p.id : null }, [
            os.el('div', { class: 'po-head' }, [
              os.el('h4', { class: 'po-title', text: os.pick(p, 'title') || T('Untitled', '無題') }),
              p.date ? os.el('span', { class: 'os-muted po-date', text: p.date }) : null
            ]),
            l.length
              ? os.el('p', { class: 'po-text', text: l.join('\n') })
              : os.el('p', { class: 'po-text po-missing os-muted', text: T('The words are still to be typed up.', '文字版還沒打上來。') }),
            (note && !os.isPlaceholder(note)) ? os.el('p', { class: 'os-muted po-note', text: note }) : null,
            (p.url && !os.isPlaceholder(p.url)) ? os.el('div', { class: 'os-row' }, os.link(p.url, T('Hear me read it', '聽我唸'), { class: 'os-btn--small' })) : null
          ]));
        });
      }).catch(function () {
        list.textContent = '';
        list.appendChild(os.el('p', { class: 'os-muted', text: T('The notebook did not open. Try again in a bit.', '筆記本打不開，等一下再試。') }));
      });
    }
  });
})();
