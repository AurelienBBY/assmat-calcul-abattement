/* app/ctrl/skins.js — Essai de styles : choix dans la barre noire, repères de couleur par enfant, dessins. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const root = document.documentElement;
  const SKINS = [["chapitres", "Chapitres"]];

  const ART = {"chapitres": "<svg viewBox=\"0 0 760 440\" aria-hidden=\"true\"><g class=\"sun\"><circle cx=\"560\" cy=\"440\" r=\"300\" fill=\"#ffc93c\"/><circle cx=\"560\" cy=\"440\" r=\"205\" fill=\"#ff9d2e\"/></g><path d=\"M380-10v40M200 60q180-60 380 0\" stroke=\"#201b2e\" stroke-width=\"7\" fill=\"none\" stroke-linecap=\"round\"/><g class=\"sw\" style=\"transform-origin:212px 58px\"><path d=\"M212 58v92\" stroke=\"#201b2e\" stroke-width=\"4\"/><path d=\"M250 206a52 52 0 1 1-46-74 42 42 0 0 0 46 74z\" fill=\"#fff4d1\"/></g><g class=\"sw\" style=\"transform-origin:330px 36px\"><path d=\"M330 36v150\" stroke=\"#201b2e\" stroke-width=\"4\"/><path d=\"m330 184 17 36 39 5-29 27 8 39-35-20-35 20 8-39-29-27 39-5z\" fill=\"#ffd45e\"/></g><g class=\"sw\" style=\"transform-origin:456px 34px\"><path d=\"M456 34v66\" stroke=\"#201b2e\" stroke-width=\"4\"/><path d=\"M400 160q-4-34 32-36 14-30 48-14 38-6 38 28 22 6 16 32H404q-12-2-4-10z\" fill=\"#fff\"/></g><g class=\"sw\" style=\"transform-origin:576px 58px\"><path d=\"M576 58v128\" stroke=\"#201b2e\" stroke-width=\"4\"/><g transform=\"translate(576 240)\"><path d=\"M-66 6q0-34 40-34h30q-14-50 24-54t40 34l22 8-22 14q6 72-58 78-72 4-76-46z\" fill=\"#5aa9ff\"/><circle cx=\"36\" cy=\"-50\" r=\"6\" fill=\"#201b2e\"/><path d=\"m66-46 26 8-24 14z\" fill=\"#ff7a5c\"/><path d=\"M-40 4q20 32 52 6-4 34-30 30t-22-36z\" fill=\"#2f7fe0\"/></g></g></svg>"};
  const BANDS = {"years": "<svg viewBox=\"0 0 420 150\" aria-hidden=\"true\"><circle cx=\"178\" cy=\"146\" r=\"13\" fill=\"#ff7a5c\"/><circle cx=\"182\" cy=\"120\" r=\"13\" fill=\"#201b2e\"/><circle cx=\"193\" cy=\"96\" r=\"13\" fill=\"#fff\"/><circle cx=\"210\" cy=\"76\" r=\"13\" fill=\"#5aa9ff\"/><circle cx=\"232\" cy=\"62\" r=\"13\" fill=\"#ff7a5c\"/><circle cx=\"257\" cy=\"55\" r=\"13\" fill=\"#201b2e\"/><circle cx=\"283\" cy=\"55\" r=\"13\" fill=\"#fff\"/><circle cx=\"308\" cy=\"62\" r=\"13\" fill=\"#5aa9ff\"/><circle cx=\"330\" cy=\"76\" r=\"13\" fill=\"#ff7a5c\"/><circle cx=\"347\" cy=\"96\" r=\"13\" fill=\"#201b2e\"/><circle cx=\"358\" cy=\"120\" r=\"13\" fill=\"#fff\"/><circle cx=\"362\" cy=\"146\" r=\"13\" fill=\"#5aa9ff\"/><path d=\"M206 150a64 64 0 0 1 128 0z\" fill=\"#ff9d2e\"/><path d=\"M270 146l24-34\" stroke=\"#201b2e\" stroke-width=\"8\" stroke-linecap=\"round\"/></svg>", "settings": "<svg viewBox=\"0 0 420 150\" aria-hidden=\"true\"><path d=\"M150 74h76v76h-76z\" fill=\"#ff7a5c\"/><path d=\"M226 150V74h62v76z\" fill=\"#ffd45e\"/><circle cx=\"257\" cy=\"112\" r=\"17\" fill=\"#201b2e\"/><path d=\"M288 150a48 48 0 0 1 96 0z\" fill=\"#5aa9ff\"/><path d=\"m150 74 38-46 38 46z\" fill=\"#201b2e\"/><path d=\"M236 24h42v50h-42z\" fill=\"#fff\" transform=\"rotate(8 257 50)\"/></svg>"};

  function mark() {
    const s = root.dataset.skin || "";
    const kids = A.profile().children.map((c) => c.name);
    const nth = (name) => { const i = kids.indexOf(name); return i < 0 ? 4 : i % 4; };
    document.querySelectorAll("#main .grid tbody .g-name[rowspan]").forEach((th) => { const k = String(nth(th.firstChild.textContent.trim())); const a = th.parentElement, b = a.nextElementSibling; if (a.dataset.k !== k) { a.dataset.k = k; if (b) b.dataset.k = k; } });
    document.querySelectorAll("#main .dayed .kid").forEach((el) => { const b = el.querySelector(".kid-top b"), n = b && b.firstChild ? b.firstChild.textContent.trim() : ""; if (n && n !== "Réunion" && !el.dataset.k) el.dataset.k = String(nth(n)); });
    document.querySelectorAll("#main .bars12 span:not([data-m])").forEach((x) => { x.dataset.m = "JFMAMJJASOND"[Array.from(x.parentElement.children).indexOf(x)]; });
    const cur = document.querySelector(".tabs [aria-current]"), page = cur ? cur.dataset.tab : "home";
    if (root.dataset.page !== page) root.dataset.page = page;
    const band = document.querySelector("#main .entry-top, #main .ptitle");
    if (band && s === "chapitres" && BANDS[page] && !band.querySelector(".bandart")) { const d = document.createElement("div"); d.className = "bandart"; d.setAttribute("aria-hidden", "true"); d.innerHTML = (A.bandArt && A.bandArt(page)) || BANDS[page]; band.appendChild(d); }
    const t = document.querySelector("#main .task");
    if (t && t.dataset.art !== s) { t.dataset.art = s; const old = t.querySelector(".art"); if (old) old.remove(); if (ART[s]) { const d = document.createElement("div"); d.className = "art"; d.innerHTML = ART[s]; t.appendChild(d); } }
  }
  function set(s) {
    if (s) root.dataset.skin = s; else delete root.dataset.skin;
    bar.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.s === s)));
    mark();
  }
  const bar = document.createElement("div");
  bar.className = "skinbar"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Style");
  SKINS.forEach(([s, t]) => { const b = document.createElement("button"); b.type = "button"; b.dataset.s = s; b.textContent = t; b.addEventListener("click", () => set(s)); bar.appendChild(b); });
  new MutationObserver(mark).observe(document.getElementById("main"), { childList: true, subtree: true });
  const scrolled = () => root.classList.toggle("is-scrolled", window.scrollY > 40);
  window.addEventListener("scroll", scrolled, { passive: true });
  set("chapitres"); A.render();
})();
