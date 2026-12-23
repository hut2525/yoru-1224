(function () {
  "use strict";

  var C = window.CONFIG;
  var stage = document.getElementById("stage");
  if (!C) {
    stage.textContent = "config.js に書き間違いがあります。引用符「\"」やカンマ「,」が消えていないか確認してください。";
    return;
  }

  // ---------- 小さな道具 ----------
  var KEY = "seiya-progress";
  var CIRCLED = ["", "①", "②", "③", "④", "⑤"];
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  function fill(text) {
    return text
      .replace(/\{R\}/g, C.names.R)
      .replace(/\{Y\}/g, C.names.Y)
      .replace(/\{写真\}/g, C.photo.base.toLocaleString("en-US"));
  }
  // **強調** を <em> にする
  function rich(text) {
    var frag = document.createDocumentFragment();
    fill(text).split("**").forEach(function (part, i) {
      frag.append(i % 2 ? el("em", "", part) : part);
    });
    return frag;
  }
  function el(tag, cls) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    for (var i = 2; i < arguments.length; i++) if (arguments[i] != null) node.append(arguments[i]);
    return node;
  }
  function p(text, cls) { return el("p", cls, rich(text)); }
  function button(label, cls, action) {
    var b = el("button", cls, label);
    b.type = "button";
    b.addEventListener("click", function (e) {
      e.stopPropagation();
      if (!isLocked()) action();
    });
    return b;
  }

  // 連続タップで飛ばないよう、画面が変わった直後は操作を受け付けない
  var lockedUntil = 0;
  function isLocked() { return Date.now() < lockedUntil; }
  function lock(ms) { lockedUntil = Math.max(lockedUntil, Date.now() + ms); }

  // ---------- 進行状況 ----------
  var ORDER = ["cover", "prologue"]
    .concat(C.cases.map(function (_, i) { return "case" + (i + 1); }))
    .concat(["truth", "message", "gift"]);

  // 現場の中の段階
  var SCENE = 0, QUESTION = 1, RESULT = 2, LETTER = 3, MEMO = 4;   // 5以降は、次の現場へ向かう場面

  // 導入の画面を、表示する順に並べたもの
  var PROLOGUE = [].concat(
    C.opening,
    { paper: C.request, seal: true },
    { paper: C.challenge, seal: true, dark: true },
    C.briefing.pages.map(function (lines, i) {
      return { paper: { heading: C.briefing.heading, lines: lines, figure: C.briefing.figures[i] } };
    }),
    C.departure
  );

  function caseIndex(scene) { return scene.indexOf("case") === 0 ? Number(scene.slice(4)) - 1 : -1; }
  function stepCount(scene) {
    if (scene === "prologue") return PROLOGUE.length;
    if (scene === "truth") return C.truth.lines.length + 1;
    if (scene === "gift") return 2;
    var i = caseIndex(scene);
    return i < 0 ? 1 : (C.cases[i].memo ? 5 + (C.cases[i].next || []).length : 4);
  }
  function fresh() { return { scene: "cover", step: 0, found: [], memos: [], misses: 0, picked: [] }; }
  function numbers(list, max) {
    return Array.isArray(list) ? list.filter(function (n, i) {
      return Number.isInteger(n) && n >= 0 && n <= max && list.indexOf(n) === i;
    }) : [];
  }
  function load() {
    var s = fresh();
    try {
      if (new URLSearchParams(location.search).get("reset") === "1") {
        localStorage.removeItem(KEY);
        history.replaceState(null, "", location.pathname);
        return s;
      }
      var saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && ORDER.indexOf(saved.scene) >= 0 && saved.step >= 0 && saved.step < stepCount(saved.scene)) {
        s.scene = saved.scene;
        s.step = Math.floor(saved.step);
        s.found = numbers(saved.found, 5);
        s.memos = numbers(saved.memos, C.cases.length - 1);
        s.misses = Number.isInteger(saved.misses) ? saved.misses : 0;
        s.picked = numbers(saved.picked, 9);
      }
    } catch (e) { /* 保存できない環境では、最初から遊ぶ */ }
    return s;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 保存できなくても続ける */ }
  }

  var state = load();

  function go(scene, step) {
    state.scene = scene;
    state.step = step;
    var i = caseIndex(scene);
    if (i >= 0 && step === LETTER && state.found.indexOf(C.cases[i].slot) < 0) state.found.push(C.cases[i].slot);
    if (i >= 0 && step === MEMO && state.memos.indexOf(i) < 0) state.memos.push(i);
    save();
    var fade = reduced.matches ? 120 : 350;
    lock(fade * 2 + 350);
    stage.classList.add("out");
    setTimeout(function () { render(); stage.classList.remove("out"); }, fade);
  }
  function advance() {
    if (state.step + 1 < stepCount(state.scene)) go(state.scene, state.step + 1);
    else go(ORDER[ORDER.indexOf(state.scene) + 1], 0);
  }
  function back() { go(state.scene, state.step - 1); }

  // ---------- 画面の部品 ----------
  function foot(canBack, canNext) {
    var f = el("div", "foot");
    if (canBack) f.append(button("前に戻る", "", back));
    if (canNext) f.append(button("タップして次へ", "next", advance));
    return f;
  }
  function grow() { return el("div", "grow"); }

  // index.html に描いてある挿絵を取り出す
  function art(name) {
    var t = name && document.getElementById("art-" + name);
    return t ? t.content.firstElementChild.cloneNode(true) : null;
  }

  function letterPaper(data, dark) {
    var paper = el("section", "paper appear" + (dark ? " dark" : ""), el("h2", "", data.heading));
    if (data.figure) paper.append(art(data.figure) || "");
    if (data.to) paper.append(p(data.to, "to"));
    data.lines.forEach(function (line) { paper.append(p(line)); });
    if (data.from) paper.append(p(data.from, "from"));
    return paper;
  }
  function seal() {
    var box = el("div");
    box.innerHTML = '<svg class="seal" viewBox="0 0 50 50" aria-hidden="true"><path d="M25 2 Q33 1 37 7 Q46 10 46 20 Q50 28 44 35 Q41 45 31 46 Q22 51 14 44 Q4 41 4 31 Q0 22 7 14 Q11 3 25 2Z" fill="#a32c2c"/><circle cx="25" cy="25" r="15" fill="none" stroke="#7a1d1d" stroke-width="2"/><path d="M25 14 L28 22 L36 25 L28 28 L25 36 L22 28 L14 25 L22 22Z" fill="#7a1d1d"/></svg>';
    return box.firstChild;
  }

  var MAP_POS = [[80, 92], [250, 104], [168, 44], [104, 176], [252, 190]];
  function mapView(options, lit) {
    var box = el("div");
    box.innerHTML = '<svg class="map" viewBox="0 0 340 230"><path d="M4 8 L86 2 L170 9 L254 2 L336 8 V222 L254 228 L170 221 L86 228 L4 222Z" fill="#e6dabd"/><path d="M86 2V228M170 9V221M254 2V228" stroke="#cbbd9b" stroke-width="2"/><path d="M4 150 Q60 120 120 142 T210 150 Q214 120 200 100 M210 150 Q220 214 300 212 M20 60 Q90 30 130 70 T336 60" fill="none" stroke="#b3a582" stroke-width="2"/><path d="M80 92 L168 44 L250 104 L252 190 L104 176Z" fill="none" stroke="#a99a76" stroke-dasharray="3 5"/></svg>';
    var svg = box.firstChild;
    function s(tag, attrs, text) {
      var n = document.createElementNS("http://www.w3.org/2000/svg", tag);
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      if (text) n.textContent = text;
      svg.append(n);
      return n;
    }
    options.forEach(function (name, i) {
      var at = MAP_POS[i % MAP_POS.length];
      var delay = (0.7 + i * 0.6) + "s";
      s("circle", { "class": "halo", cx: at[0], cy: at[1], r: 19 }).style.setProperty("--d", delay);
      s("circle", { "class": "mark", cx: at[0], cy: at[1], r: 7 }).style.setProperty("--d", delay);
      s("text", { x: at[0], y: at[1] + 27 }, name);
    });
    if (lit) svg.classList.add("lit");
    return svg;
  }

  // 犯人が残した言葉
  function saidBox() {
    var box = el("div", "said");
    box.hidden = true;
    return {
      node: box,
      show: function (texts, shake) {
        box.replaceChildren.apply(box, texts.map(function (t) { return p(t); }));
        box.hidden = !texts.length;
        box.classList.remove("shake");
        if (shake) {
          void box.offsetWidth;
          box.classList.add("shake");
          box.scrollIntoView({ block: "nearest" });
        }
      }
    };
  }

  // ---------- 問題 ----------
  function choiceQuestion(c) {
    var all = !!c.wrongByCount;             // すべて選ぶ問題かどうか
    var picked = all ? state.picked : [];
    var said = saidBox();
    var list = el("div", "options");
    var decide = button(c.button, "btn", function () {
      var ok = all ? picked.length === c.options.length : picked[0] === c.answer - 1;
      if (ok) return advance();
      lock(500);
      said.show([all ? c.wrongByCount[picked.length] : c.wrong], true);
    });
    function update() {
      Array.from(list.children).forEach(function (b, i) {
        b.setAttribute("aria-pressed", String(picked.indexOf(i) >= 0));
      });
      decide.disabled = !picked.length;
    }
    c.options.forEach(function (name, i) {
      list.append(button(name, "option", function () {
        var at = picked.indexOf(i);
        if (!all) picked = [i];
        else if (at >= 0) picked.splice(at, 1);
        else picked.push(i);
        if (all) save();
        update();
      }));
    });
    update();
    return [list, said.node, decide];
  }

  function numberQuestion(c) {
    var entry = "";
    var said = saidBox();
    var dials = el("div", "dials");
    var pad = el("div", "keypad");
    function hints() {
      return c.hints.filter(function (h) { return state.misses >= h.after; }).map(function (h) { return h.text; });
    }
    var decide = button(c.button, "btn", function () {
      var n = Number(entry);
      if (Math.abs(n - C.photo.base) <= C.photo.range) return advance();
      state.misses++;
      save();
      lock(500);
      said.show([n < C.photo.base ? c.tooFew : c.tooMany].concat(hints()), true);
      entry = "";
      update();
    });
    function update() {
      dials.replaceChildren.apply(dials, [0, 1, 2, 3].map(function (i) { return el("span", "dial", entry[i] || ""); }));
      dials.setAttribute("role", "img");
      dials.setAttribute("aria-label", "入力した番号 " + (entry || "なし"));
      decide.disabled = entry.length !== 4;
    }
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "全消去", "0", "一字消す"].forEach(function (k) {
      pad.append(button(k, "key" + (k.length > 1 ? " word" : ""), function () {
        if (k === "全消去") entry = "";
        else if (k === "一字消す") entry = entry.slice(0, -1);
        else if (entry.length < 4) entry += k;
        update();
      }));
    });
    update();
    said.show(hints(), false);
    return [dials, said.node, pad, decide];
  }

  // ---------- 各画面 ----------
  // 戻り値の tap: 画面のどこをタップしても次へ進むか、wait: タップを受け付けるまでの時間
  function viewCover() {
    var draft = [1, 2, 3, 4, 5].map(function (n) { return C.letters[n].char; }).join("") === "ABCDE";
    return {
      nodes: [el("div", "cover grow", el("h1", "", C.title), el("p", "", "十二月二十四日、夜")),
        el("div", "cover",
          draft ? el("p", "draft", "【準備中】5つの文字が、まだ仮のA〜Eです") : null,
          button("捜査を始める", "btn", advance))],
      bg: "town", lights: "few", snow: true
    };
  }
  function viewPrologue(step) {
    var page = PROLOGUE[step];
    if (page.text) return viewStreet(page.text, step > 0, page.art);
    var paper = letterPaper(page.paper, page.dark);
    if (page.seal) paper.append(seal());
    return { nodes: [paper, foot(step > 0, true)], tap: true, bg: "town", lights: "few", snow: true, dim: true };
  }
  // 雪の街を背景に、文章だけを見せる場面（導入と、現場から現場への移動）
  function viewStreet(text, canBack, artName) {
    return {
      nodes: [art(artName) || grow(), p(text, "narration street appear"), foot(canBack, true)],
      tap: true, bg: "town", lights: "few", snow: true, dim: !!artName
    };
  }
  function viewCase(i, step) {
    var c = C.cases[i];
    if (step > MEMO) {
      var move = c.next[step - MEMO - 1];
      return viewStreet(move.text, true, move.art);
    }
    var heading = el("h2", "place", "現場" + (i + 1) + "　", el("b", "", c.place));
    var v = { bg: "case" + (i + 1), snow: false, dim: step !== SCENE && step !== RESULT };
    var isMap = !!c.wrongByCount;
    if (step === SCENE) {
      v.nodes = [heading, isMap ? mapView(c.options, false) : grow(), p(c.scene, "narration appear"), foot(false, true)];
      v.tap = true;
    } else if (step === QUESTION) {
      v.nodes = [heading, p(c.question, "question")]
        .concat(c.options ? choiceQuestion(c) : numberQuestion(c), foot(true, false));
    } else if (step === RESULT) {
      var text = p(c.correct, "narration appear");
      v.nodes = [heading, isMap ? mapView(c.options, true) : grow(), text, foot(false, true)];
      v.tap = true;
      if (isMap && !reduced.matches) {      // 印がすべて灯ってから文章を出す
        text.style.animationDelay = "4s";
        v.wait = 4600;
      }
    } else if (step === LETTER) {
      var l = C.letters[c.slot];
      v.nodes = [heading,
        el("div", "letter", el("div", "card",
          el("p", "lead", CIRCLED[c.slot] + "の文字は"),
          el("p", "char", l.char),
          el("p", "type", l.type))),
        button("カードに書き込んだ", "btn", advance), foot(true, false)];
      v.wait = reduced.matches ? 0 : 1500;
    } else {
      v.nodes = [heading, el("section", "memo appear", el("h2", "", "推理メモ"), p(c.memo)), foot(true, true)];
      v.tap = true;
    }
    return v;
  }
  function viewTruth(step) {
    var finale = step === C.truth.lines.length;
    return {
      nodes: [finale ? p(C.truth.confession, "confession") : p(C.truth.lines[step], "truth appear"), foot(step > 0, true)],
      tap: true, bg: "town", snow: finale, lights: finale ? "all" : "none", bell: finale, dim: !finale,
      wait: finale && !reduced.matches ? 3600 : 0
    };
  }
  function viewMessage() {
    return {
      nodes: [el("section", "message", p(C.message[0]), p(C.message[1])), foot(false, true)],
      tap: true, bg: "town", snow: true, lights: "all", wait: 3000
    };
  }
  function viewGift(step) {
    function link(label, url, cls) {
      var a = el("a", cls, label);
      a.href = url; a.target = "_blank"; a.rel = "noopener";
      return a;
    }
    var box = el("section", "gift", el("p", "label", "贈り物"), el("h2", "", C.gift.name, el("br"), C.gift.detail), p(C.gift.intro, "intro"));
    if (step === 1) {
      box.append(p(C.gift.guide, "guide appear"),
        link(C.gift.mainLabel, C.gift.mainUrl, "btn"), link(C.gift.subLabel, C.gift.subUrl, "sub"));
    }
    return { nodes: [box, foot(false, step === 0)], tap: step === 0, bg: "town", snow: true, lights: "all", dim: true };
  }

  var view = {};
  function render() {
    var i = caseIndex(state.scene);
    if (i >= 0) view = viewCase(i, state.step);
    else view = { cover: viewCover, prologue: viewPrologue, truth: viewTruth, message: viewMessage, gift: viewGift }[state.scene](state.step);

    stage.replaceChildren.apply(stage, view.nodes);
    stage.classList.toggle("tappable", !!view.tap);
    var b = document.body.dataset;
    b.bg = view.bg;
    b.lights = view.lights || "none";
    b.snow = view.snow ? "1" : "0";
    b.dim = view.dim ? "1" : "0";
    b.bell = view.bell ? "1" : "0";
    openBtn.hidden = state.scene === "cover";
    window.scrollTo(0, 0);
    runSnow(!!view.snow);

    if (view.wait) {
      lock(view.wait);
      var next = stage.querySelector(".next");
      if (next) {
        next.style.visibility = "hidden";
        setTimeout(function () { next.style.visibility = ""; }, view.wait);
      }
    }
  }
  stage.addEventListener("click", function () { if (view.tap && !isLocked()) advance(); });

  // ---------- 捜査手帳 ----------
  var openBtn = document.getElementById("notebook-open");
  var closeBtn = document.getElementById("notebook-close");
  var book = document.getElementById("notebook");
  openBtn.addEventListener("click", function () {
    if (isLocked()) return;
    var slots = el("ol", "slots");
    [1, 2, 3, 4, 5].forEach(function (n) {
      var l = state.found.indexOf(n) >= 0 ? C.letters[n] : null;
      slots.append(el("li", "", CIRCLED[n], el("b", "", l ? l.char : ""), el("span", "", l ? l.type : "")));
    });
    var memos = el("ul", "memos");
    state.memos.forEach(function (i) {
      memos.append(el("li", "", el("small", "", "現場" + (i + 1) + "　" + C.cases[i].place), rich(C.cases[i].memo)));
    });
    if (!state.memos.length) memos.append(el("li", "", "まだ何も書かれていない。"));
    document.getElementById("notebook-body").replaceChildren(
      el("h3", "", "見つけた文字"), slots, el("h3", "", "推理メモ"), memos);
    book.hidden = false;
    book.scrollTop = 0;
    stage.inert = true;
    document.body.style.overflow = "hidden";
    closeBtn.focus({ preventScroll: true });
  });
  function closeBook() {
    if (book.hidden) return;
    book.hidden = true;
    stage.inert = false;
    document.body.style.overflow = "";
    lock(350);
    openBtn.focus({ preventScroll: true });
  }
  closeBtn.addEventListener("click", closeBook);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeBook(); });

  // ---------- 雪 ----------
  var canvas = document.getElementById("snow");
  var ctx = canvas.getContext("2d");
  var flakes = [], snowing = false, frame = 0, last = 0, W = 0, H = 0;
  function sizeSnow() {
    var r = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * r; canvas.height = H * r;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    if (snowing) drawSnow(0);
  }
  for (var n = 0; n < 70; n++) {
    flakes.push({ x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 2, v: 0.03 + Math.random() * 0.05, w: Math.random() * 6 });
  }
  function drawSnow(dt) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(239,236,228,.75)";
    flakes.forEach(function (f) {
      f.y += f.v * dt; f.w += dt * 0.7;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      ctx.beginPath();
      ctx.arc(f.x * W + Math.sin(f.w) * 12, f.y * H, f.r, 0, 6.3);
      ctx.fill();
    });
  }
  function tick(t) {
    drawSnow(Math.min((t - last) / 1000, 0.05));
    last = t;
    frame = snowing && !reduced.matches ? requestAnimationFrame(tick) : 0;
  }
  function runSnow(on) {
    snowing = on;
    if (!on) return;
    if (reduced.matches) drawSnow(0);
    else if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }
  window.addEventListener("resize", sizeSnow);

  // ---------- 背景の細部 ----------
  function drawScenery() {
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function buildings(id, top, spread, wMin) {
      var out = "", x = -10;
      while (x < 390) {
        var w = wMin + rnd() * 34, h = top + rnd() * spread, y = 844 - h;
        out += '<path d="M' + x + " 844V" + y + "l" + w / 2 + " " + -(10 + rnd() * 22) + "l" + w / 2 + " " + (10 + rnd() * 6) + 'V844Z"/>';
        for (var wy = y + 18; wy < 806; wy += 25) {
          for (var wx = x + 9; wx < x + w - 13; wx += 16) {
            if (rnd() < 0.6) out += '<rect class="win' + (rnd() < 0.14 ? " few" : "") + '" style="--d:' + (rnd() * 3.2).toFixed(2) + 's" x="' + wx + '" y="' + wy + '" width="7" height="11"/>';
          }
        }
        x += w + 1;
      }
      document.getElementById(id).innerHTML = out;
    }
    buildings("town-far", 150, 100, 44);
    buildings("town-near", 60, 75, 52);

    var seats = "";
    for (var r = 0; r < 6; r++) {
      var size = 44 + r * 9, y = 440 + r * 66;
      for (var x = -size / 2 * (r % 2) - 8; x < 390; x += size + 6) {
        seats += '<path d="M' + x + " " + (y + 70) + "V" + (y + 14) + "q0 -14 14 -14h" + (size - 28) + 'q14 0 14 14v56Z" fill="hsl(350 42% ' + (17 - r * 1.8) + '%)"/>';
      }
    }
    document.getElementById("seats").innerHTML = seats;

    var recs = "", tones = ["#33406a", "#5b3540", "#4d4a5e", "#2b4a55", "#6a5a42"];
    for (var row = 0; row < 2; row++) {
      recs += '<rect x="0" y="' + (150 + row * 105) + '" width="390" height="6" fill="#4a3546"/>';
      for (var k = 0; k < 24; k++) {
        var bh = 74 + rnd() * 10;
        recs += '<rect x="' + (6 + k * 16) + '" y="' + (150 + row * 105 - bh) + '" width="14" height="' + bh + '" fill="' + tones[Math.floor(rnd() * 5)] + '" opacity=".7"/>';
      }
    }
    document.getElementById("records").innerHTML = recs;

    var lock = "";
    for (var a = 0; a < 5; a++) {
      for (var c = 0; c < 4; c++) {
        var lx = 11 + c * 93, ly = 70 + a * 108, target = a === 2 && c === 2;
        lock += '<rect x="' + lx + '" y="' + ly + '" width="88" height="102" rx="3" fill="' + (target ? "#465878" : "#26344f") + '" stroke="#0d1524" stroke-width="2"/>' +
          '<path d="M' + (lx + 14) + " " + (ly + 14) + "h30m-30 7h30m-30 7h30" + '" stroke="#16213a" stroke-width="2"/>' +
          '<rect x="' + (lx + 66) + '" y="' + (ly + 44) + '" width="12" height="18" rx="2" fill="' + (target ? "#a32c2c" : "#7c8ba8") + '"/>';
        if (target) lock += '<path d="M' + (lx + 12) + " " + (ly + 38) + 'h44v42h-44Z" fill="#efe6d2"/><path d="M' + (lx + 18) + " " + (ly + 50) + 'h32m-32 9h32m-32 9h20" stroke="#8d8268" stroke-width="2"/>';
      }
    }
    document.getElementById("lockers").innerHTML = lock;
  }

  document.title = C.title;
  drawScenery();
  sizeSnow();
  render();
})();
