// Miscalculator: never returns the right answer. Rules are documented in docs/PAGES.md.
(function (root) {
  var ROASTS = {
    en: [
      "Two operations? Can't you even do this yourself?",
      "That's a lot of maths. Have you tried a real calculator?",
      "I counted the symbols and got tired. No.",
      "Bro. Break it into steps. I have feelings.",
      "This is a miscalculator, not your accountant."
    ],
    zh: [
      "兩個運算符號？這種你自己不會算嗎？",
      "數學太多了。你要不要試試真的計算機？",
      "我光數符號就累了。不要。",
      "欸，拆開來一步一步算好嗎？我也是有感情的。",
      "我是亂算機，不是你的會計師。"
    ]
  };
  // Everything else the engine can say. Keys are the same in both languages.
  var TEXT = {
    en: { empty: "Type something. Anything. I'll get it wrong.", notMaths: "That's not even maths.", infinity: "Infinity. Finally one I can't get wrong.", trust: "  (trust me)", bit: "a little bit" },
    zh: { empty: "隨便打個算式吧，反正我都會算錯。", notMaths: "這根本不是數學吧。", infinity: "無限大。終於有一題我想錯也錯不了。", trust: "（相信我）", bit: "一點點" }
  };
  var SPECIAL = { "1+1": "11", "2+2": "5", "0+0": "1", "1*1": "2", "10-10": null }; // null = TEXT.bit ("a little bit")

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }

  // Returns { text, kind } where kind is "answer", "roast" or "error".
  // lang is optional: "zh" answers in Traditional Chinese, anything else (or nothing) in English.
  function miscalc(raw, rnd, lang) {
    rnd = rnd || Math.random;
    lang = lang === "zh" ? "zh" : "en";
    var T = TEXT[lang];
    var shown = String(raw).trim();
    var e = shown.replace(/\s+/g, "").replace(/[x×]/gi, "*").replace(/÷/g, "/");
    if (!e) return { text: T.empty, kind: "error" };
    if (!/^[\d.+\-*/()]+$/.test(e)) return { text: T.notMaths, kind: "error" };
    if (Object.prototype.hasOwnProperty.call(SPECIAL, e)) return { text: shown + " = " + (SPECIAL[e] || T.bit), kind: "answer" };
    var m = e.match(/^(\d+(?:\.\d+)?)([+\-*/])(\d+(?:\.\d+)?)$/);
    if (!m) return { text: pick(ROASTS[lang], rnd), kind: "roast" };
    var a = +m[1], b = +m[3], op = m[2];
    if (op === "/" && b === 0) return { text: T.infinity, kind: "answer" };
    var whole = m[1].indexOf(".") < 0 && m[3].indexOf(".") < 0;
    if (op === "+" && whole && a < 10 && b < 10) return { text: shown + " = " + m[1] + m[3], kind: "answer" };
    var real = op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : a / b;
    var off = (1 + Math.floor(rnd() * 3)) * (rnd() < 0.5 ? -1 : 1);
    return { text: shown + " = " + (Math.round(real) + off) + T.trust, kind: "answer" };
  }

  root.miscalc = miscalc;
  if (typeof module !== "undefined") module.exports = miscalc;
})(typeof window !== "undefined" ? window : globalThis);
