// terminal.exe: a small pretend terminal for people who would rather type than click.
// Commands: help, ls, cat <file>, open <name>, whoami, date, fortune, sasta <trip>, saman <thing>, flights <trip>,
// sudo <anything>, clear, plus a few extras (find, lang, history, neofetch, echo, pwd, exit, and bad maths).
// Everything it prints comes from the same data/*.json files the other apps read. Nothing is stored and nothing
// you type leaves the browser, except that "sasta", "saman" and "flights" open that tool's page with your words
// in the address (those tools open other sites with the search filled in; they do not fetch prices themselves).
// Up / Down = history, Tab = finish the word, Ctrl L = clear, Esc = empty the line (Esc on an empty line closes the window).
(function () {
  'use strict';
  var os = window.SufalOS;
  if (!os) return;

  var PROMPT = 'guest@sufalos:~$';
  var past = [];   // what was typed this visit, oldest first. Kept in memory only.
  var COMMANDS = ['help', 'ls', 'cat', 'open', 'whoami', 'date', 'fortune', 'sasta', 'saman', 'flights', 'sudo', 'clear',
    'find', 'lang', 'history', 'neofetch', 'echo', 'pwd', 'exit'];
  var FILES = ['about', 'now', 'poems', 'writing', 'life', 'links', 'readme'];   // what cat can read

  function T(en, zh) { return os.t(en, zh); }
  function P(obj, key) { var v = os.pick(obj, key); return (typeof v === 'string' && !os.isPlaceholder(v)) ? v : ''; }
  function fold(s) { return String(s || '').toLowerCase().trim(); }
  function bare(s) { return fold(s).replace(/\.(txt|exe|log|url|cal|gumroad)$/, ''); }

  // "about", "about.txt", "關於我.txt", "serious cv", "sasti flight" -> what it is
  function resolve(name) {
    var want = bare(name), hit = null;
    if (!want) return null;
    os.apps().some(function (id) {
      var a = os.app(id);
      if (!a || a.hidden) return false;
      var names = [id].concat(String(a.keywords || '').split(/\s+/)).concat([a.title, a.label]);
      if (names.some(function (n) { return bare(n) === want; })) { hit = { app: a }; return true; }
      return false;
    });
    if (hit) return hit;
    os.sites().some(function (s) {
      var names = [s.id, s.name, s.label, s.id.replace(/-/g, ' ')];
      if (s.id === 'pro') names.push('cv', 'resume');
      if (names.some(function (n) { return fold(n) === want; })) { hit = { site: s }; return true; }
      return false;
    });
    return hit;
  }

  // HTML from data/writing.json -> the short lines in it (the lines of a poem; long prose paragraphs are left out)
  function poemLines(html) {
    // Parsed into a separate, inert document: nothing in it loads or runs, only the words are read.
    var box;
    try { box = new DOMParser().parseFromString(String(html || '').replace(/<br\s*\/?>/gi, '</p><p>'), 'text/html').body; } catch (e) { box = null; }
    if (!box) return [];
    var out = [];
    Array.prototype.forEach.call(box.querySelectorAll('p, blockquote, pre'), function (n) {
      String(n.textContent || '').split('\n').forEach(function (line) {
        line = line.replace(/\s+/g, ' ').trim();
        out.push(line.length >= 12 && line.length <= 90 && line.indexOf('*') < 0 ? line : '');
      });
    });
    return out;   // '' marks a gap, so two lines that follow each other really are neighbours
  }

  function taipeiNow() {
    var now = new Date();
    try {
      return new Intl.DateTimeFormat(os.lang() === 'zh' ? 'zh-TW' : 'en-GB', {
        timeZone: 'Asia/Taipei', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
      }).format(now);
    } catch (e) {
      var t = new Date(now.getTime() + 8 * 3600000);   // Taiwan is UTC+8 all year
      return t.toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  os.registerApp({
    id: 'terminal',
    title: 'terminal.exe',
    label: 'terminal.exe',
    title_zh: '終端機.exe',
    label_zh: '終端機.exe',
    icon: '終',
    tint: 'blue',
    width: 520,
    height: 430,
    order: 110,
    keywords: 'terminal shell console',

    peek: function (el) {
      el.appendChild(os.el('strong', { text: T('For people who type faster than they click.', '給打字比點滑鼠快的人。') }));
      el.appendChild(os.el('span', { class: 'tm-peek', text: PROMPT + ' help' }));
      el.appendChild(os.el('span', { class: 'os-muted', text: T('ls, cat about, fortune, sasta dilli se mumbai… and sudo, if you dare.', 'ls、cat about、fortune、sasta dilli se mumbai…還有 sudo，敢的話。') }));
    },

    mount: function (el) {
      var alive = true, at = past.length, draft = '', timers = [];
      this._kill = function () { alive = false; timers.forEach(clearTimeout); };

      var log = os.el('div', { class: 'tm-log', role: 'log', 'aria-live': 'polite', 'aria-label': T('Terminal output', '終端機輸出'), tabindex: '0' });
      var input = os.el('input', {
        class: 'tm-input', type: 'text', id: 'tm-input', 'aria-label': T('Type a command. Try help.', '輸入指令，可以先試試 help。'),
        autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', maxlength: '200'
      });
      var form = os.el('form', { class: 'tm-form', onsubmit: function (ev) { ev.preventDefault(); var v = input.value; input.value = ''; run(v); } },
        [os.el('label', { class: 'tm-prompt', 'for': 'tm-input', text: PROMPT }), input]);
      var chips = os.el('div', { class: 'tm-chips', role: 'group', 'aria-label': T('Commands you can tap', '可以直接點的指令') },
        ['help', 'ls', 'whoami', 'fortune', 'date', 'sudo', 'clear'].map(function (c) {
          return os.el('button', { type: 'button', class: 'os-btn os-btn--small', text: c, onclick: function () { run(c); } });
        }));
      el.appendChild(log); el.appendChild(form); el.appendChild(chips);

      /* ---------- printing ---------- */
      function line(content, cls) {
        var n = os.el('div', { class: 'tm-line' + (cls ? ' ' + cls : '') }, content);
        log.appendChild(n);
        log.scrollTop = log.scrollHeight;
        return n;
      }
      function say(text, cls) { String(text).split('\n').forEach(function (t) { line(t, cls); }); }
      function err(text) { say(text, 'tm-err'); }
      function dim(text) { say(text, 'tm-dim'); }
      function cmdLink(label, command) { // a word in the output that runs a command when tapped
        return os.el('button', { type: 'button', class: 'tm-link', text: label, onclick: function () { run(command); } });
      }
      function later(fn, ms) { timers.push(setTimeout(function () { if (alive) fn(); }, ms)); }
      function need(name, then) { // a data file, with the same sad message every time it fails
        return os.data(name).then(function (d) { if (alive) then(d); }).catch(function () {
          if (alive) err(T('Could not read data/' + name + '.json. Blame the wifi.', '讀不到 data/' + name + '.json。怪 wifi 吧。'));
        });
      }
      function leave(url, what) { // a real page: say so, then go
        dim(T('Opening ' + what + '. It is a real page, so you leave the desktop.', '正在開啟 ' + what + '。那是一個網頁，所以會離開桌面。'));
        later(function () { window.location.href = url; }, 700);
      }

      /* ---------- commands ---------- */
      function help() {
        var rows = [
          ['help', T('this list', '這份清單')],
          ['ls', T('what is on this desktop', '桌面上有什麼')],
          ['cat <file>', T('read a file: ', '讀檔案：') + FILES.join(', ')],
          ['open <name>', T('open an app or a page: open life, open sasta', '開 app 或網頁：open life、open sasta')],
          ['whoami', T('who you are (and who I am)', '你是誰（還有我是誰）')],
          ['date', T('the time in Taichung', '台中現在幾點')],
          ['fortune', T('a line from my poems', '我的詩裡的一句')],
          ['sasta <trip>', T('look for a flight: sasta dilli se mumbai 25 dec 2 log', '找機票：sasta dilli se mumbai 25 dec 2 log')],
          ['saman <thing>', T('look for a price: saman 1 kg atta', '找價格：saman 1 kg atta')],
          ['sudo <anything>', T('try it', '試試看')],
          ['clear', T('wipe the screen', '清空畫面')]
        ];
        rows.forEach(function (r) { line([os.el('span', { class: 'tm-key', text: r[0] }), r[1]]); });
        dim(T('Also: find <words>, flights <trip>, lang, history, neofetch, exit. Maths works too. Badly.', '還有：find <關鍵字>、flights <行程>、lang、history、neofetch、exit。也能算數學，算得很爛。'));
      }

      function ls() {
        var names = [];
        os.apps().forEach(function (id) {
          var a = os.app(id);
          if (a && !a.hidden) { names.push(cmdLink(a.label, 'open ' + id)); names.push(' '); }
        });
        line(names, 'tm-files');
        var pages = [os.el('span', { class: 'tm-dim', text: T('pages: ', '網頁：') })];
        os.sites().forEach(function (s) { pages.push(cmdLink(s.label + ' ↗︎', 'open ' + s.id)); pages.push(' '); });
        line(pages, 'tm-files');
        dim(T('Tap a name, or type open <name>. cat <file> reads one here.', '點名字，或輸入 open <名字>。cat <檔案> 可以直接在這裡讀。'));
      }

      function cat(arg) {
        var name = bare(arg);
        if (!name) { err(T('cat what? Try: cat about', 'cat 什麼？試試：cat about')); return; }
        var hit = resolve(name), id = hit && hit.app ? hit.app.id : name;
        if (id === 'about') {
          return need('about', function (a) {
            say(P(a, 'oneLiner'), 'tm-hi');
            (os.pick(a, 'bio') || []).forEach(function (p) { if (!os.isPlaceholder(p)) say(p); });
          });
        }
        if (id === 'now') {
          return need('now', function (n) {
            dim(T('where: ', '地點：') + (P(n, 'where') || '?') + (n.updated ? T(' · updated ', ' · 更新於 ') + n.updated : ''));
            (n.items || []).forEach(function (it) { if (P(it, 'title')) say('- ' + P(it, 'title') + (P(it, 'text') ? ': ' + P(it, 'text') : '')); });
          });
        }
        if (id === 'poems') {
          return need('poems', function (d) {
            var list = (d && d.poems) || [];
            if (!list.length) { say(T('No poems yet. The feelings are still loading.', '還沒有詩。情緒還在載入中。')); return; }
            list.forEach(function (p) {
              var text = os.pick(p, 'text'), has = Array.isArray(text) && text.filter(Boolean).length;
              say((p.date ? p.date + '  ' : '') + (P(p, 'title') || T('Untitled', '無題')), 'tm-hi');
              if (has) text.forEach(function (l) { say(l || ' '); }); else dim(T('  (the words are still to be typed up)', '  （文字版還沒打上來）'));
            });
            line([T('More poems live in ', '更多詩在 '), cmdLink('writing.txt', 'open writing'), '.']);
          });
        }
        if (id === 'writing') {
          return need('writing', function (d) {
            var posts = (d && d.posts) || [];
            if (!posts.length) { say(T('Nothing posted yet.', '還沒有貼文。')); return; }
            posts.forEach(function (p) { line([os.el('span', { class: 'tm-dim', text: (p.date || '          ') + '  ' }), os.el('button', { type: 'button', class: 'tm-link', text: p.title, onclick: function () { os.open('writing', p.id); } })]); });
            dim(T('Tap a title to read it in writing.txt.', '點標題就會在 寫作.txt 打開。'));
          });
        }
        if (id === 'life') {
          return need('life', function (d) {
            var all = ((d && d.entries) || []).filter(function (e) { return e && e.status !== 'todo' && P(e, 'title'); });
            var dated = all.filter(function (e) { return /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') && e.status !== 'planned'; });
            dated.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
            say(T(all.length + ' entries. The newest five:', '共 ' + all.length + ' 筆。最新的五筆：'), 'tm-hi');
            dated.slice(0, 5).forEach(function (e) { line([os.el('span', { class: 'tm-dim', text: e.date + '  ' }), os.el('button', { type: 'button', class: 'tm-link', text: P(e, 'title'), onclick: function () { os.open('life', e.id); } })]); });
            line([T('All of it: ', '全部都在：'), cmdLink('open life', 'open life')]);
          });
        }
        if (id === 'links') {
          return need('links', function (list) {
            (Array.isArray(list) ? list : []).forEach(function (l) {
              if (!l || os.isPlaceholder(l.url) || !/^https?:\/\//i.test(l.url)) return;
              line([os.el('span', { class: 'tm-key', text: l.name }), os.el('a', { class: 'tm-link', href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.url.replace(/^https?:\/\/(www\.)?/, '') })]);
            });
          });
        }
        if (id === 'readme') {
          var src = document.getElementById(os.lang() === 'zh' ? 'os-readme-zh' : 'os-readme-en');
          var first = src && src.querySelector('p');
          if (first) say(first.textContent);
          line([T('The rest is in ', '其餘的在 '), cmdLink(T('readme.txt', '讀我.txt'), 'open readme'), '.']);
          return;
        }
        if (hit && hit.app) { err(T('cat: ' + hit.app.title + ' is a program, not a text file. Try: open ' + hit.app.id, 'cat：' + hit.app.title + ' 是程式，不是文字檔。試試：open ' + hit.app.id)); return; }
        if (hit && hit.site) { err(T('cat: ' + hit.site.name + ' is a whole page. Try: open ' + hit.site.id, 'cat：' + hit.site.name + ' 是一整個網頁。試試：open ' + hit.site.id)); return; }
        err(T('cat: ' + arg + ': no such file. ls shows what exists.', 'cat：' + arg + '：沒有這個檔案。ls 可以看有什麼。'));
      }

      function openIt(arg) {
        if (!bare(arg)) { err(T('open what? Try: open life', 'open 什麼？試試：open life')); return; }
        var hit = resolve(arg);
        if (!hit) { err(T('open: ' + arg + ': not found. ls shows what exists.', 'open：' + arg + '：找不到。ls 可以看有什麼。')); return; }
        if (hit.site) { leave(hit.site.url, hit.site.name); return; }
        say(T('Opened ' + hit.app.title + '.', '已開啟 ' + hit.app.title + '。'));
        later(function () { os.open(hit.app.id); }, 0);
      }

      function tool(id, words) { // sasta / saman / flights: hand the words to that page
        var s = os.sites().filter(function (x) { return x.id === id; })[0];
        if (!s || !s.search) { err(T(id + ' is not installed here.', id + ' 沒有裝在這裡。')); return; }
        if (!words) {
          say(s.name + ': ' + s.blurb + ' ' + s.note);
          line([T('Try: ', '試試：'), cmdLink(id + ' ' + s.example, id + ' ' + s.example)]);
          return;
        }
        dim(T(s.name + ' opens other sites with your search filled in. It does not fetch prices itself.', s.name + ' 會幫你在其他網站填好搜尋，本身不抓價格。'));
        leave(s.search + encodeURIComponent(words.slice(0, 200)), s.name);
      }

      function whoami() {
        say(T('guest. No password, no homework, no judgement.', 'guest。沒有密碼，沒有作業，也不會被打分數。'));
        need('about', function (a) { if (P(a, 'oneLiner')) say(T('If you meant me: ', '如果你問的是我：') + P(a, 'oneLiner')); });
      }

      function sudo(rest) {
        if (/chai|tea|coffee|奶茶/i.test(rest)) {
          if (os.open('coffee')) say(T('Fine. Opening chai.exe. You are paying.', '好吧。打開 請我喝奶茶.exe，你請客。'));
          else say(T('The chai is still brewing.', '奶茶還在煮。'));
          return;
        }
        err(T('guest is not in the sudoers file. This incident will be reported.', 'guest 不在 sudoers 檔案裡。這件事會被回報。'));
        dim(T('(To nobody. This is a static site.)', '（回報給誰？沒有人。這是靜態網站。）'));
      }

      function fortune() {
        Promise.all([os.data('poems').catch(function () { return null; }), os.data('writing').catch(function () { return null; })]).then(function (r) {
          if (!alive) return;
          var pool = [];   // { a, b, title, open }
          ((r[0] && r[0].poems) || []).forEach(function (p) {
            var text = os.pick(p, 'text');
            if (typeof text === 'string') text = text.split('\n');
            if (!Array.isArray(text)) return;
            text.forEach(function (l, i) {
              l = String(l || '').trim();
              if (l) pool.push({ a: l, b: String(text[i + 1] || '').trim(), title: P(p, 'title'), open: function () { os.open('poems', p.id); } });
            });
          });
          ((r[1] && r[1].posts) || []).forEach(function (p) {
            if (p.section !== 'poems' || !p.html) return;
            var lines = poemLines(p.html);
            lines.forEach(function (l, i) {
              if (l) pool.push({ a: l, b: lines[i + 1] || '', title: p.title, open: function () { os.open('writing', p.id); } });
            });
          });
          if (!pool.length) { say(T('No fortune today. The poems are still being typed up.', '今天沒有籤詩。詩還在打字中。')); return; }
          var f = pool[Math.floor(Math.random() * pool.length)];
          say(f.a + (f.b ? '\n' + f.b : ''), 'tm-hi');
          line([os.el('span', { class: 'tm-dim', text: T('from ', '出自 ') }), os.el('button', { type: 'button', class: 'tm-link', text: f.title, onclick: f.open })]);
        });
      }

      function neofetch() {
        [['OS', 'SufalOS'], [T('Host', '主機'), T('a static page on GitHub Pages', 'GitHub Pages 上的一個靜態網頁')], [T('Shell', '殼層'), 'terminal.exe'],
         [T('Frameworks', '框架'), '0'], [T('Build steps', '建置步驟'), '0'], [T('Bugs', 'Bug'), T('several (all features)', '有幾個（全部都是功能）')],
         [T('Apps', 'App'), String(os.apps().filter(function (id) { var a = os.app(id); return a && !a.hidden; }).length)],
         [T('Clock', '時鐘'), taipeiNow() + T(' in Taichung', '（台中）')]
        ].forEach(function (r) { line([os.el('span', { class: 'tm-key', text: r[0] }), r[1]]); });
      }

      function run(raw) {
        if (!alive) return;
        var text = String(raw || '').replace(/\s+/g, ' ').trim();
        line([os.el('span', { class: 'tm-prompt', text: PROMPT + ' ' }), text], 'tm-cmd');
        if (!text) return;
        if (past[past.length - 1] !== text) past.push(text);
        if (past.length > 100) past.shift();
        at = past.length; draft = '';
        var sp = text.indexOf(' '), cmd = fold(sp < 0 ? text : text.slice(0, sp)), rest = sp < 0 ? '' : text.slice(sp + 1).trim();

        if (cmd === 'help' || cmd === '?' || cmd === 'man') help();
        else if (cmd === 'ls' || cmd === 'dir' || cmd === 'll') ls();
        else if (cmd === 'cat' || cmd === 'less' || cmd === 'more') cat(rest);
        else if (cmd === 'open' || cmd === 'cd' || cmd === 'start') openIt(rest);
        else if (cmd === 'whoami') whoami();
        else if (cmd === 'date' || cmd === 'time') say(taipeiNow() + T(' in Taichung (Asia/Taipei)', '，台中時間 (Asia/Taipei)'));
        else if (cmd === 'fortune') fortune();
        else if (cmd === 'sasta') tool('sasta', rest);
        else if (cmd === 'saman') tool('saman', rest);
        else if (cmd === 'flights' || cmd === 'flight') tool('flights', rest);
        else if (cmd === 'sudo') sudo(rest);
        else if (cmd === 'clear' || cmd === 'cls') log.textContent = '';
        else if (cmd === 'find' || cmd === 'search') { if (typeof os.find === 'function') os.find(rest); else err(T('find.exe is not installed.', '找東西.exe 沒有安裝。')); }
        else if (cmd === 'lang' || cmd === 'language') {
          var to = /^(zh|中文|chinese)$/i.test(rest) ? 'zh' : /^(en|english|英文)$/i.test(rest) ? 'en' : (os.lang() === 'zh' ? 'en' : 'zh');
          later(function () { os.setLang(to); }, 0);   // the window is drawn again in the new language
        }
        else if (cmd === 'history') { if (past.length) past.forEach(function (h, i) { say((i + 1) + '  ' + h); }); }
        else if (cmd === 'neofetch') neofetch();
        else if (cmd === 'echo') say(rest);
        else if (cmd === 'pwd') say('/home/guest/desktop');
        else if (cmd === 'exit' || cmd === 'quit' || cmd === 'logout') { say(T('Bye.', '掰。')); later(function () { os.close('terminal'); }, 350); }
        else if (cmd === 'rm') say(T('Deleted: nothing. It is a static site. Your confidence took a small hit, though.', '已刪除：什麼都沒有。這是靜態網站。不過你的自信心受了點小傷。'));
        else if (/^(hi|hello|hey|namaste|你好|嗨)$/.test(cmd)) say(T('Namaste. Type help.', '你好。輸入 help。'));
        else if (/^[\d\s.+\-*/x×÷()]+$/.test(text) && /\d/.test(text) && typeof window.miscalc === 'function') {
          say(window.miscalc(text, null, os.lang()).text);   // the wrong-answer engine from miscalc.exe
        }
        else {
          var hit = resolve(text);
          if (hit && hit.app) { openIt(text); return; }
          err(T('command not found: ' + cmd + '. Type help.', '找不到指令：' + cmd + '。輸入 help。'));
        }
      }

      /* ---------- keys ---------- */
      function complete() {
        var v = input.value, sp = v.lastIndexOf(' '), head = sp < 0 ? '' : v.slice(0, sp + 1), word = fold(sp < 0 ? v : v.slice(sp + 1));
        if (!word) return false;
        var pool = head ? FILES.concat(os.apps(), os.sites().map(function (s) { return s.id; })) : COMMANDS;
        var hits = pool.filter(function (c, i) { return c.indexOf(word) === 0 && pool.indexOf(c) === i; });
        if (!hits.length) return false;
        if (hits.length === 1) input.value = head + hits[0] + ' ';
        else dim(hits.join('  '));
        return true;
      }
      input.addEventListener('keydown', function (ev) {
        var k = ev.key;
        if (k === 'ArrowUp') {
          if (!past.length) return;
          ev.preventDefault();
          if (at === past.length) draft = input.value;
          at = Math.max(0, at - 1); input.value = past[at];
        } else if (k === 'ArrowDown') {
          if (at >= past.length) return;
          ev.preventDefault();
          at++; input.value = at === past.length ? draft : past[at];
        } else if (k === 'Tab' && !ev.shiftKey && input.value.trim()) {
          if (complete()) ev.preventDefault();   // nothing to finish: Tab moves on as usual
        } else if ((k === 'l' || k === 'L') && ev.ctrlKey && !ev.metaKey && !ev.altKey) {
          ev.preventDefault(); log.textContent = '';
        } else if ((k === 'Escape' || k === 'Esc') && input.value) {
          ev.preventDefault(); input.value = '';   // the shell only closes the window when the line was already empty
        }
      });
      // a click on the screen puts the cursor on the prompt (unless you are selecting text or pressing something)
      log.addEventListener('click', function (ev) {
        if (ev.target.closest && ev.target.closest('button, a')) return;
        var s = window.getSelection ? String(window.getSelection()) : '';
        if (!s) input.focus();
      });

      say(T('SufalOS terminal. Type help, or tap a word below.', 'SufalOS 終端機。輸入 help，或點下面的指令。'), 'tm-hi');
      dim(T('Last login: never. You are the first. (I say that to everyone.)', '上次登入：從來沒有，你是第一個。（我對每個人都這樣說。）'));

      // typing can start right away when the window was opened on purpose (the shell has just focused the window);
      // a re-draw after a language switch leaves the focus where it was
      later(function () { if (document.activeElement === el.parentNode) { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } } }, 30);
    },

    unmount: function () {
      if (this._kill) this._kill();
      this._kill = null;
    }
  });
})();
