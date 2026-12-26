/* app/ctrl/tour.js — Visite guidée (A.tour). On fait les vrais gestes, dans les vrais écrans,
   sur un mois d'exercice : les données réelles sont mises de côté, puis rendues à la sortie. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const S = window.ABMAT.storage;
  const CFG = window.ABMAT_CONFIG;
  const h = R.h;
  const st = A.state;
  const Y = 2026, M = 11;
  const month = () => A.loadMonth(Y, M);
  const slot = (iso, id) => { const d = month().days[iso]; const p = d && d.children[id]; return p && p.slots[0]; };
  const btn = (text, on, cls, id) => h("button", { type: "button", class: "btn " + (cls || ""), id, text, on: { click: on } });
  const byText = (sel, re) => Array.from(document.querySelectorAll(sel)).find((b) => re.test(b.textContent));
  const type = (el, v) => { if (!el) return; el.focus(); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };

  // Ne pas avancer au milieu d'une frappe (« 1850,4 » vaut déjà 1850,40).
  const typed = (id) => { const el = document.getElementById(id); return !el || document.activeElement !== el || /[,.]\d\d$/.test(el.value.trim()); };

  /* target : élément à utiliser ; done : le geste est fait ; auto : « Montrer » ; sans done : simple lecture. */
  const go = () => document.querySelector(".wkv-end .btn-primary"), dp = (sel) => document.querySelector(`.dp ${sel}`);
  const STEPS = [
    { title: "L'accueil dit quoi faire", text: "Il reste deux jours à compléter en décembre.", act: "Cliquer sur « Saisir décembre ».",
      target: () => document.querySelector(".task .big-btn"), done: () => st.tab === "month", auto: (el) => el.click() },
    { title: "Trois étapes par mois", text: "Présences, salaire, puis bilan. Les présences donnent l'abattement, le salaire vient de la fiche de paie.",
      target: () => document.querySelector(".mstep") },
    { title: "Une semaine à la fois", text: "Chaque colonne est un jour, chaque barre un enfant. À comparer avec la fiche papier. Cette semaine est juste.", act: "Cliquer sur « Conforme, semaine suivante ».",
      target: go, done: () => st.week === 1, auto: (el) => el.click() },
    { title: "Une heure manque", text: "Mercredi 9, le départ de Tom n'est pas noté : un « ? » le signale. Il est parti à l'heure habituelle.", act: "Cliquer sur « Départ habituel : 16h30 ».",
      target: () => dp(".dp-fill"), done: () => (slot("2026-12-09", "c2") || {}).out === "16:30", auto: (el) => el.click() },
    { title: "Changer une heure", text: "Jeudi 10, Léa est partie plus tard. L'heure peut aussi se taper dans la fiche du jour.", act: "Attraper le bas de la barre rose et tirer vers le bas.",
      target: () => document.querySelector('[data-edge="2026-12-10|kid|c1|0|out"]'), done: () => (slot("2026-12-10", "c1") || {}).out !== "18:00",
      auto: () => A.setTime("2026-12-10", "c1", "out", "18:15") },
    { title: "Semaine terminée", text: "Elle sera cochée en haut. Il est possible d'arrêter ici et de reprendre plus tard, au même endroit.", act: "Cliquer sur « Conforme, semaine suivante ».",
      target: go, done: () => st.week === 2, auto: (el) => el.click() },
    { title: "Une journée oubliée", text: "Rien n'est noté vendredi 18. C'était une journée normale : inutile de taper les heures.", act: "Cliquer sur « Journée habituelle ».",
      target: () => dp(".dp-empty .btn"), done: () => Boolean(month().days["2026-12-18"]), auto: (el) => el.click() },
    { title: "En cas d'erreur", text: "Ce bouton annule la dernière saisie, puis la précédente.",
      target: () => document.getElementById("undo-btn") },
    { title: "Semaine suivante", text: "Tout est complet.", act: "Cliquer sur « Conforme, semaine suivante ».",
      target: go, done: () => st.week === 3, auto: (el) => el.click() },
    { title: "Un jour d'arrêt maladie", text: "Lundi 21, l'assistante maternelle était malade. Les boutons sont en bas de la fiche du jour.", act: "Cliquer sur « Arrêt maladie ».",
      target: () => Array.from(document.querySelectorAll(".dp-add .btn")).find((b) => /Arrêt/.test(b.textContent)), done: () => { const d = month().days["2026-12-21"]; return Boolean(d && d.off); }, auto: (el) => el.click() },
    { title: "La fiche de présence", text: "La photo de la fiche papier s'ajoute ici, recto et verso. Elle peut être ajoutée plus tard.",
      target: () => document.getElementById("fiche-btn") },
    { title: "Finir les présences", text: "Les deux dernières semaines sont justes.", act: "Cliquer deux fois sur « Conforme ».",
      target: go, done: () => st.step === "pay", auto: () => { const a = go(); if (a) a.click(); setTimeout(() => { const b = go(); if (b && st.step === "days") b.click(); }, 350); } },
    { title: "Le net imposable", text: "À côté, l'exemple montre où le trouver sur la fiche de paie. Ce n'est pas le net payé.", act: "Taper 1850,40.",
      target: () => document.getElementById("f-net"), box: true, focus: true, done: () => month().netImposable === 1850.4 && typed("f-net"), auto: (el) => type(el, "1850,40") },
    { title: "Les indemnités", text: "Entretien et repas additionnés. S'il n'y en a pas, saisir 0.", act: "Taper 199,50.",
      target: () => document.getElementById("f-irf"), box: true, focus: true, done: () => month().irf === 199.5 && typed("f-irf"), auto: (el) => type(el, "199,50") },
    { title: "Passer au bilan", text: "Les deux premières étapes sont terminées.", act: "Cliquer sur « Étape 3 : voir le bilan ».",
      target: () => byText(".sumbar .btn", /bilan/), done: () => st.step === "sum", auto: (el) => el.click() },
    { title: "Le bilan du mois", text: "Reçu, moins l'abattement : ce que le mois apporte à la déclaration. Rien n'est à déclarer chaque mois.",
      target: () => document.querySelector(".msum .eq") },
    { title: "Clôturer le mois", text: "Le mois est alors verrouillé. Il peut être rouvert à tout moment.", act: "Cliquer sur « Clôturer décembre ».",
      target: () => byText(".sumbar .btn", /Clôturer/), done: () => month().done, auto: (el) => el.click() },
    { title: "L'année est complète", text: "Les 12 mois sont clôturés : les montants à déclarer sont prêts.", act: "Cliquer sur « Préparer la déclaration ».",
      target: () => document.querySelector(".task .big-btn"), done: () => st.tab === "years" && st.yearView === "declare", auto: (el) => el.click() },
    { title: "Le montant à déclarer", text: "Un seul montant est à saisir sur impots.gouv.fr : l'abattement, dans la case indiquée.",
      target: () => document.querySelector(".todo-declare") }
  ];

  let first = null;  // données de démonstration au départ
  let base = null;   // données de l'exercice
  let saved = null;  // données réelles, mises de côté
  let i = 0, timer = null, ui = null, focused = false, tries = 0, okAt = 0, snap = null;

  let prev = null;
  /** Écran inattendu : on remet l'exercice comme au début de l'étape précédente. */
  function rewind() {
    const s = prev || snap; if (!s) return;
    enter(s.w); i = s.i; snap = null; prev = null;
    if (s.tab === "month") { A.openMonth(Y, M, "edit", "entry"); Object.assign(st, s.w.st); st.step = s.step; } else if (s.tab === "years") A.openYear(Y, s.yv); else A.go("home");
    A.render(); draw(); place(true);
  }
  const dumpLS = () => { const o = {}; for (let k = 0; k < localStorage.length; k++) o[localStorage.key(k)] = localStorage.getItem(localStorage.key(k)); return o; };
  const loadLS = (o) => { Object.keys(dumpLS()).forEach((k) => localStorage.removeItem(k)); Object.keys(o).forEach((k) => localStorage.setItem(k, o[k])); };
  const world = () => ({ ls: dumpLS(), smic: JSON.stringify(CFG.smic_periodes), miss: Array.from(window.DEMO.missing), files: S.fiches.dump(), truth: window.DEMO.truth, dirty: A.backup.dirty(), undo: A.undo.dump(), st: { entry: st.entry, entryView: st.entryView, half: st.half, week: st.week, weekOf: st.weekOf, weekDay: st.weekDay } });
  function enter(w) {
    loadLS(w.ls);
    CFG.smic_periodes.splice(0, CFG.smic_periodes.length, ...JSON.parse(w.smic));
    window.DEMO.missing = new Set(w.miss); window.DEMO.truth = w.truth;
    S.fiches.load(w.files);
    A.backup.dirty(w.dirty);
    A.storedYears().forEach((y) => A.photos.forget(y));
    A.undo.load(w.undo);
    Object.assign(st, w.st);
  }

  function build() {
    const shade = h("div", { class: "tour-hole", "aria-hidden": "true" });
    const card = h("div", { class: "tour-card", role: "dialog", "aria-label": "Visite guidée", "aria-live": "polite" });
    const bar = h("div", { class: "tour-bar", role: "status" }, [h("span", null, [h("b", { text: "Exercice. " }), "Les données réelles ne sont pas modifiées."]), btn("Quitter la visite", () => stop(false), "", "tour-quit")]);
    [shade, card, bar].forEach((n) => document.documentElement.appendChild(n));
    document.documentElement.classList.add("has-tour");
    return { shade, card, bar };
  }

  function draw() {
    const s = STEPS[i];
    focused = false; tries = 0; okAt = 0;
    ui.shade.classList.remove("ok");
    const w = world(); if (snap && snap.i !== i - 1) snap = null; prev = snap; snap = { i, w, tab: st.tab, step: st.step, yv: st.yearView };
    R.clear(ui.card);
    R.append(ui.card, [
      h("div", { class: "tour-top" }, [h("span", { class: "small muted", text: `Étape ${i + 1} sur ${STEPS.length}` }), h("span", { class: "tour-prog", "aria-hidden": "true" }, STEPS.map((x, k) => h("i", { class: k < i ? "on" : (k === i ? "now" : "") })))]),
      h("h3", { text: s.title }), h("p", { text: s.text }), s.act ? h("p", { class: "tour-act" }, h("b", { text: s.act })) : null,
      h("p", { class: "tour-hint", role: "alert" }),
      h("div", { class: "row" }, s.done ? [btn("Faire à ma place", () => { const el = s.target(); if (el) s.auto(el); }, "btn-quiet", "tour-auto")] : [btn(i === STEPS.length - 1 ? "Terminer" : "Continuer", next, "btn-primary", "tour-next")])
    ]);
  }
  function next() { i++; if (i >= STEPS.length) { stop(true); return; } R.hideToast(); draw(); place(true); }

  /** Place le cadre et la bulle ; l'écran peut s'être redessiné entre-temps. */
  function place(scroll) {
    const s = STEPS[i], el = s.target();
    if (!el) { ui.shade.style.opacity = 0; tries++; if (tries === 10) { const n = ui.card.querySelector(".tour-hint"); n.textContent = "L'exercice n'est plus dans l'état attendu. "; n.appendChild(btn("Remettre l'exercice en ordre", rewind, "btn-primary", "tour-rewind")); } return; }
    tries = 0;
    const zone = s.box ? el.closest(".field") : el;
    let r = zone.getBoundingClientRect();
    const H = window.innerHeight, W = window.innerWidth;
    if (scroll || r.top < 60 || r.bottom > H - 10 || r.left < 0 || r.right > W) { el.scrollIntoView({ block: "center", inline: "center" }); r = zone.getBoundingClientRect(); }
    if (s.focus && !focused) { focused = true; el.focus({ preventScroll: true }); if (el.select) el.select(); }
    const p = 6;
    Object.assign(ui.shade.style, { opacity: 1, left: `${r.left - p}px`, top: `${r.top - p}px`, width: `${r.width + 2 * p}px`, height: `${r.height + 2 * p}px` });
    const c = ui.card.getBoundingClientRect(), g = 16;
    const x = Math.max(12, Math.min(W - c.width - 12, r.left + r.width / 2 - c.width / 2));
    let y = r.bottom + g + p;
    if (y + c.height > H - 12) y = r.top - g - p - c.height;
    if (y < 12) y = r.top > H / 2 ? 12 : H - c.height - 12;
    let left = x;
    if (y < r.bottom && y + c.height > r.top) { if (r.right + g + c.width < W) left = r.right + g + p; else if (r.left - g - c.width > 0) left = r.left - g - p - c.width; }
    Object.assign(ui.card.style, { left: `${left}px`, top: `${y}px` });
  }
  function tick() {
    const s = STEPS[i];
    if (okAt) { if (Date.now() - okAt > 900) next(); else place(false); return; } // le résultat reste visible un instant
    if (s.done && s.done()) { okAt = Date.now(); ui.shade.classList.add("ok"); ui.card.querySelector(".tour-hint").textContent = ""; const act = ui.card.querySelector(".tour-act"); if (act) { act.classList.add("ok"); act.textContent = "✓ C'est fait."; } return; }
    if (s.hint) { const t = s.hint(), n = ui.card.querySelector(".tour-hint"); if (n.textContent !== t) { n.textContent = t; if (t) focused = false; } } // mauvaise valeur : retour dans la case
    place(false);
  }
  // Seule la zone indiquée répond : impossible de se perdre pendant l'exercice.
  function guard(e) {
    if (!ui || e.target.closest(".tour-card, .tour-bar, .dlg, .toast")) return;
    const s = STEPS[i], el = s.target();
    if (el && s.done && (el === e.target || el.contains(e.target))) return;
    e.preventDefault(); e.stopPropagation();
    if (e.type === "click") { const n = ui.card.querySelector(".tour-hint"); if (!n.textContent) n.textContent = s.done ? "Utiliser la zone encadrée." : "Lire, puis « Continuer »."; }
    ui.shade.classList.remove("nudge"); void ui.shade.offsetWidth; ui.shade.classList.add("nudge");
  }
  const EVENTS = ["pointerdown", "mousedown", "click"];
  const onKey = (e) => {
    { const s = STEPS[i], el = s.target(), a = document.activeElement; if (okAt && document.getElementById("main").contains(a)) { e.preventDefault(); e.stopPropagation(); return; } if (el && s.focus && a !== el && document.getElementById("main").contains(a)) { el.focus(); el.select(); } }
    if (e.key === "Escape" && !R.isSheetOpen()) { const s = STEPS[i], el = s.target(); if (!(el && el === document.activeElement)) { e.preventDefault(); stop(false); } }
    if (e.key === "Tab" && ui) { // le clavier reste entre la zone indiquée et la visite
      const s = STEPS[i], el = s.target(), l = [s.done && el && el.focus ? el : null].concat(Array.from(ui.card.querySelectorAll("button")), document.getElementById("tour-quit")).filter(Boolean);
      e.preventDefault(); e.stopPropagation();
      const k = l.indexOf(document.activeElement); l[(k + (e.shiftKey ? l.length - 1 : 1)) % l.length].focus();
    }
  };

  function start() {
    if (ui) return;
    R.closeSheet();
    saved = world();
    enter(base);
    st.entryView = "week"; st.weekOf = null; st.half = 1; st.entry = null;
    i = 0; ui = build();
    EVENTS.forEach((t) => document.addEventListener(t, guard, true));
    document.addEventListener("keydown", onKey, true);
    A.go("home"); draw(); place(true);
    timer = setInterval(tick, 150);
  }
  function stop(finished) {
    if (!ui) return;
    clearInterval(timer);
    EVENTS.forEach((t) => document.removeEventListener(t, guard, true));
    document.removeEventListener("keydown", onKey, true);
    Object.values(ui).forEach((n) => n.remove());
    document.documentElement.classList.remove("has-tour");
    ui = null;
    R.closeSheet();
    enter(saved); saved = null;
    A.go("home");
    if (finished) st.tourSeen = true;
    A.render();
    if (!finished) { R.toast("Visite arrêtée. Elle peut être relancée depuis le bouton « ? »."); return; }
    R.openSheet({ title: "Visite terminée", body: [
      h("p", { text: "Chaque mois suit le même ordre : les présences, le salaire, le bilan." }),
      h("p", { class: "small muted", text: "Les données de l'exercice sont effacées. La visite et les questions fréquentes restent accessibles depuis le bouton « ? »." }),
      h("div", { class: "row" }, [btn("Fermer", R.closeSheet, "btn-primary", "tour-end"), btn("Refaire la visite", start), btn("Questions fréquentes", () => A.openHelp())])] });
  }

  A.tour = {
    running: () => Boolean(ui),
    enter, exercise: () => Object.assign({}, first, { st: { entry: null, entryView: st.entryView, half: null } }),
    /** Logiciel sans aucune donnée. */
    empty: () => ({ ls: {}, smic: first.smic, miss: [], files: [], truth: {}, dirty: false, undo: [[], []], st: { entry: null, entryView: st.entryView, half: null } }),
    start, get on() { return Boolean(ui); },
    /** Mémorise le mois d'exercice (documents déjà présents). */
    init() { first = world(); base = world(); base.miss = base.miss.filter((k) => !k.startsWith("2026-")); base.files = []; base.undo = [[], []]; },
    /** Invitation sur l'accueil, à la première ouverture. */
    invite: () => (window.innerWidth < 700 || st.tourSeen || ui || st.viewing ? null : h("section", { class: "card invite" }, [h("div", null, [h("b", { text: "Première utilisation ?" }), h("span", { class: "muted", text: "Visite guidée de 5 minutes, sur un mois d'exercice." })]),
      h("div", { class: "row" }, [btn("Commencer la visite", start, "btn-primary", "tour-start"), btn("Masquer", () => { st.tourSeen = true; A.render(); }, "btn-quiet")])]))
  };
})();
