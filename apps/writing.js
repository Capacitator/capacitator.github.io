// writing.txt: everything Sufal posts on Substack, in one place, sorted into his sections.
// Data: data/writing.json, written by tools/sync_substack.py (runs on every publish). To post: write on Substack, then publish.
// The post body is HTML that the sync script has already reduced to a small safe set of tags.
(function () {
  'use strict';
  if (!window.SufalOS) return;

  function load(os) {
    return os.data('writing').then(function (d) {
      return { sections: (d && d.sections) || [], posts: (d && d.posts) || [] };
    });
  }
  function nice(date) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
    if (!m) return date || '';
    return (+m[3]) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + m[1];
  }

  window.SufalOS.registerApp({
    id: 'writing',
    title: 'writing.txt',
    title_zh: '寫作.txt',
    label: 'writing.txt',
    label_zh: '寫作.txt',
    icon: '寫',
    tint: 'pink',
    width: 560,
    height: 600,
    order: 26,
    // page: the plain page with the same content. The desktop icon becomes a real link to it (see docs/ARCHITECTURE.md).
    page: 'writing/',

    peek: function (el, os) {
      var T = os.t;
      el.appendChild(os.el('strong', { text: T('Things I write. Poems, rants, diary.', '我寫的東西。詩、碎念、日記。') }));
      var body = os.el('p', { class: 'os-muted', text: T('Opening the drawer…', '正在開抽屜…') });
      el.appendChild(body);
      load(os).then(function (d) {
        if (!d.posts.length) { body.textContent = T('Nothing posted yet.', '還沒有貼文。'); return; }
        body.textContent = d.posts.length + T(' posts. Latest: ', ' 篇。最新：') + d.posts[0].title + ' (' + nice(d.posts[0].date) + ')';
      }).catch(function () { body.textContent = T('The drawer is stuck.', '抽屜卡住了。'); });
    },

    mount: function (el, os) {
      var T = os.t;
      el.appendChild(os.el('h3', { class: 'os-title', text: T('What I write', '我寫的東西') }));
      el.appendChild(os.el('p', { class: 'wr-intro', text: T('Poems, loose thoughts, diary pages and Mandarin notes. I post them on Substack and they land here by themselves. Newest first.', '詩、隨想、日記和中文筆記。我貼在 Substack，這裡會自己更新。最新的在最上面。') }));
      var chips = os.el('div', { class: 'wr-chips', role: 'group', 'aria-label': T('Sections', '分類') });
      var list = os.el('div', { class: 'wr-list' }, os.el('p', { class: 'os-muted', text: T('Opening the drawer…', '正在開抽屜…') }));
      el.appendChild(chips); el.appendChild(list);

      load(os).then(function (d) {
        var names = {}, homes = {}, current = 'all';
        d.sections.forEach(function (s) { names[s.id] = os.pick(s, 'name'); homes[s.id] = s.home; });

        function draw() {
          list.textContent = '';
          var shown = d.posts.filter(function (p) { return current === 'all' || p.section === current; });
          if (!shown.length) { list.appendChild(os.el('p', { class: 'os-muted', text: T('Nothing in this section yet.', '這個分類還沒有東西。') })); return; }
          shown.forEach(function (p) {
            var body = os.el('div', { class: 'wr-body' });
            if (p.html) body.innerHTML = p.html; else body.appendChild(os.el('p', { text: p.excerpt }));
            var long = p.html && p.html.length > 900;
            if (long) body.classList.add('is-clipped');
            var more = long ? os.el('button', {
              class: 'os-btn os-btn--small', type: 'button', 'aria-expanded': 'false', text: T('read all of it', '看全文'),
              onclick: function () {
                var open = body.classList.toggle('is-clipped') === false;
                more.textContent = open ? T('fold it back', '收起來') : T('read all of it', '看全文');
                more.setAttribute('aria-expanded', open ? 'true' : 'false');
              }
            }) : null;
            // data-key lets a link open this one post: #writing/<post id> (os.reveal)
            list.appendChild(os.el('article', { class: 'os-card wr-post', 'data-key': /^[\w.-]{1,120}$/.test(String(p.id)) ? p.id : null }, [
              os.el('div', { class: 'wr-meta' }, [
                os.el('span', { class: 'os-tag', text: names[p.section] || p.section }),
                os.el('span', { class: 'os-muted wr-date', text: nice(p.date) })
              ]),
              os.el('h4', { class: 'wr-title', text: p.title }),
              body,
              os.el('div', { class: 'os-row' }, [more, os.link(p.url, p.html ? T('open on Substack', '到 Substack 看') : T('read it on Substack', '到 Substack 看全文'), { class: 'os-btn--small' })])
            ]));
          });
        }
        function chip(id, label, n) {
          var b = os.el('button', { class: 'os-btn os-btn--small wr-chip', type: 'button', 'aria-pressed': id === current ? 'true' : 'false', text: label + ' ' + n,
            onclick: function () {
              current = id;
              Array.prototype.forEach.call(chips.children, function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
              draw();
            } });
          return b;
        }
        chips.appendChild(chip('all', T('All', '全部'), d.posts.length));
        d.sections.forEach(function (s) {
          var n = d.posts.filter(function (p) { return p.section === s.id; }).length;
          if (n) chips.appendChild(chip(s.id, os.pick(s, 'name'), n));
        });
        draw();
      }).catch(function () {
        list.textContent = '';
        list.appendChild(os.el('p', { class: 'os-muted', text: T('The drawer is stuck. Try again in a bit.', '抽屜卡住了，等一下再試。') }));
      });
    }
  });
})();
