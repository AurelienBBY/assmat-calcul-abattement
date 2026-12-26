/* app/ctrl/setup.js — Initialisation (A.setup) : première ouverture du logiciel.
   Accueil (0), assistante maternelle (1), enfants (2), RTT (3), mois de départ (4),
   vérification (5), c'est prêt (6) ; ou reprise de données existantes ("import").
   Rien n'est écrit avant la vérification finale ; les réponses restent modifiables. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const S = window.ABMAT.storage;
  const U = window.ABMAT.utils;
  const Compute = window.ABMAT.compute;
  const h = R.h;
  const F = R.fmt;
  const DAYS = ["1", "2", "3", "4", "5"];
  const TITLES = ["Assistante maternelle", "Enfants accueillis", "Jours de RTT", "Mois de départ", "Vérification"];
  const btn = (text, on, cls, id) => h("button", { type: "button", class: "btn " + (cls || ""), id, text, on: { click: on } });
  const thisYear = () => U.isoToDate(A.todayIso()).getFullYear();
  const ymOf = (iso) => iso.slice(0, 7);
  const monthText = (ym) => `${F.monthName(Number(ym.slice(5)) - 1)} ${ym.slice(0, 4)}`;

  let d = null, step = 0, kid = null, err = "", back = null, from = "tool";
  const newKid = () => ({ name: "", from: "", to: "", days: { 1: true, 2: true, 3: true, 4: true, 5: true }, in: "08:00", out: "17:00", each: false, week: S.blankWeek(), meals: false, majo: false, more: false });
  const blank = () => ({ firstName: "", lastName: "", employer: "", kids: [], rtt: null, days: "", rfrom: `${thisYear()}-01-01`, rto: `${thisYear()}-12-31`, start: null });

  /** Semaine type d'un enfant, quel que soit le mode de saisie. */
  const weekOf = (k) => { const w = S.blankWeek(); DAYS.forEach((n) => { if (k.each) w[n] = Object.assign({}, k.week[n]); else if (k.days[n]) w[n] = { in: k.in, out: k.out }; }); return w; };
  function kidError(k) {
    if (!k.name.trim()) return ["Indiquer le prénom.", "su-name"];
    if (d.kids.some((x) => x !== k.ref && x.name.trim().toLowerCase() === k.name.trim().toLowerCase())) return ["Ce prénom est déjà dans la liste. Ajouter une initiale pour les distinguer.", "su-name"];
    if (!k.from) return ["Indiquer le premier jour d'accueil.", "su-from"];
    if (k.to && k.to < k.from) return ["Le dernier jour doit être après le premier.", "su-to"];
    const w = weekOf(k);
    let some = false;
    for (const n of DAYS) {
      if (Boolean(w[n].in) !== Boolean(w[n].out)) return [`Indiquer l'arrivée et le départ du ${F.DAYS[n]}, ou laisser les deux vides.`, `su-${n}-in`];
      if (w[n].in) { some = true; if (w[n].out <= w[n].in) return [k.each ? `Le départ du ${F.DAYS[n]} doit être après l'arrivée.` : "Le départ doit être après l'arrivée.", k.each ? `su-${n}-out` : "su-out"]; }
    }
    return some ? null : ["Choisir au moins un jour d'accueil.", null];
  }
  const fail = (e) => { err = e[0]; A.render(); const el = e[1] && document.getElementById(e[1]); if (el) el.focus(); return false; };
  const touched = (k) => k && (k.name.trim() || k.from);
  function saveKid() {
    const e = kidError(kid); if (e) return fail(e);
    const x = Object.assign({}, kid, { name: kid.name.trim() }), ref = x.ref; delete x.ref;
    if (ref) d.kids[d.kids.indexOf(ref)] = x; else d.kids.push(x);
    kid = null; err = "";
    return true;
  }

  function go(n) { err = ""; back = step === 5 && n < 5 && n > 0 ? 5 : (n === 5 ? null : back); step = n; if (n === 2 && !d.kids.length && !kid) kid = newKid(); A.render(); window.scrollTo(0, 0); const t = document.querySelector(".onb h1"); if (t) t.focus({ preventScroll: true }); }
  function next() {
    if (step === 1 && !d.firstName.trim() && !d.lastName.trim()) return fail(["Indiquer au moins le prénom ou le nom.", "su-first"]);
    if (step === 2) {
      if (kid && (touched(kid) || kid.ref || !d.kids.length) && !saveKid()) return false;
      kid = null;
    }
    if (step === 3) {
      if (d.rtt === null) return fail(["Choisir Oui ou Non.", null]);
      const n = Number(String(d.days).replace(",", "."));
      if (d.rtt && !(n > 0 && n <= 60)) return fail(["Indiquer le nombre de jours, par exemple 10.", "su-days"]);
      if (d.rtt && (!d.rfrom || !d.rto || d.rto < d.rfrom)) return fail(["La fin doit être après le début.", "su-rto"]);
    }
    if (step === 4 && !d.start) return fail(["Choisir un mois de départ.", null]);
    go(back || step + 1);
    return true;
  }

  // --- Champs -------------------------------------------------------------------
  const input = (id, label, type, value, set, help) => h("div", { class: "field" }, [h("label", { htmlFor: id, text: label }), help ? h("span", { class: "help", text: help }) : null,
    h("input", { type, id, value, autocomplete: "off", on: { input: (e) => { set(e.target.value); } } })]);
  const check = (id, text, on, set, sub) => h("label", { class: "chk su-chk" }, [h("input", { type: "checkbox", id, checked: on, on: { change: (e) => { set(e.target.checked); A.render(); } } }), h("span", null, [h("span", { text }), sub ? h("span", { class: "small muted", text: sub }) : null])]);
  const choice = (name, on, title, text, set, more) => h("label", { class: "choice" }, [h("input", { type: "radio", name, checked: on, on: { change: () => { set(); err = ""; A.render(); } } }), h("span", null, [h("b", { text: title }), h("span", { class: "small muted", text }), more])]);
  const weekText = (k) => { const w = weekOf(k), l = DAYS.filter((n) => w[n].in), same = l.every((n) => w[n].in === w[l[0]].in && w[n].out === w[l[0]].out); return same ? `${l.length === 5 ? "Du lundi au vendredi" : F.cap(l.map((n) => F.DAYS[n]).join(", "))}, ${F.time(w[l[0]].in)} – ${F.time(w[l[0]].out)}` : l.map((n) => `${F.DAYS[n].slice(0, 3)} ${F.time(w[n].in)}–${F.time(w[n].out)}`).join(", "); };

  // --- Écrans -------------------------------------------------------------------
  function kidForm() {
    const k = kid;
    return h("div", { class: "card su-kid" }, [
      h("h3", { text: k.ref ? k.ref.name : (d.kids.length ? "Autre enfant" : "Premier enfant") }),
      input("su-name", "Prénom", "text", k.name, (v) => { k.name = v; }),
      h("div", { class: "fields two-f" }, [input("su-from", "Premier jour d'accueil", "date", k.from, (v) => { k.from = v; }), input("su-to", "Dernier jour (si déjà parti)", "date", k.to, (v) => { k.to = v; })]),
      h("div", { class: "field" }, [h("span", { class: "lbl", text: "Horaires habituels" }),
        k.each ? h("div", { class: "onb-perday" }, DAYS.map((n) => [h("span", { text: F.cap(F.DAYS[n]) }), h("div", { class: "onb-times" }, ["in", "out"].map((x, i) => [i ? h("span", { text: "→" }) : null, h("input", { type: "time", id: `su-${n}-${x}`, value: k.week[n][x], "aria-label": `${F.DAYS[n]}, ${i ? "départ" : "arrivée"}`, on: { input: (e) => { k.week[n][x] = e.target.value; } } })]))]))
          : [h("div", { class: "daypick", role: "group", "aria-label": "Jours d'accueil" }, DAYS.map((n) => h("button", { type: "button", id: `su-day-${n}`, "aria-pressed": String(Boolean(k.days[n])), "aria-label": F.DAYS[n], text: F.cap(F.DAYS[n].slice(0, 3)), on: { click: () => { k.days[n] = !k.days[n]; A.render(); } } }))),
            h("div", { class: "onb-times" }, [input("su-in", "Arrivée", "time", k.in, (v) => { k.in = v; }), h("span", { text: "→" }), input("su-out", "Départ", "time", k.out, (v) => { k.out = v; })])]]),
      check("su-each", "Horaires différents selon les jours", k.each, (v) => { if (v) k.week = weekOf(k); k.each = v; }),
      check("su-meals", "Les parents fournissent les repas", k.meals, (v) => { k.meals = v; }, "Leur valeur s'ajoute alors au revenu à déclarer."),
      check("su-majo", "Salaire majoré pour cet enfant", k.majo, (v) => { k.majo = v; }, "Enfant en situation de handicap, malade ou inadapté. L'abattement est plus élevé."),
      h("div", { class: "row" }, [btn(k.ref ? "Enregistrer" : "Ajouter cet enfant", () => { if (saveKid()) A.render(); }, "", "su-kid-ok"), d.kids.length ? btn("Annuler", () => { kid = null; err = ""; A.render(); }, "btn-quiet") : null])
    ]);
  }
  const kidLine = (k) => h("div", { class: "onb-kid" }, [h("span", { class: "onb-av", "aria-hidden": "true", text: k.name[0].toUpperCase() }), h("div", { class: "onb-kid-txt" }, [h("b", { text: k.name }), h("span", { class: "small", text: weekText(k) }),
    h("span", { class: "small muted", text: [`depuis le ${F.dateFr(k.from)}`, k.to ? `jusqu'au ${F.dateFr(k.to)}` : "", k.meals ? "repas des parents" : "", k.majo ? "majoré" : ""].filter(Boolean).join(" · ") })]),
    btn("Modifier", () => { kid = Object.assign({}, k, { ref: k, days: Object.assign({}, k.days), week: JSON.parse(JSON.stringify(k.week)) }); err = ""; A.render(); }, "btn-quiet"), btn("Retirer", () => { d.kids.splice(d.kids.indexOf(k), 1); if (!d.kids.length) kid = newKid(); A.render(); }, "btn-quiet")]);

  function months() { const out = [], n = U.isoToDate(A.todayIso()); for (let i = 0; i < 24; i++) { out.push(`${n.getFullYear()}-${U.pad2(n.getMonth() + 1)}`); n.setDate(1); n.setMonth(n.getMonth() - 1); } return out; }

  const BODY = {
    1: () => ["Ces informations apparaissent sur les documents imprimés.", [input("su-first", "Prénom", "text", d.firstName, (v) => { d.firstName = v; }), input("su-last", "Nom", "text", d.lastName, (v) => { d.lastName = v; }), input("su-emp", "Employeur (facultatif)", "text", d.employer, (v) => { d.employer = v; }, "Crèche familiale, CCAS, commune…")]],
    2: () => ["Les horaires habituels servent à préremplir chaque mois. Tout pourra être modifié ensuite.", [d.kids.filter((k) => !kid || k !== kid.ref).map(kidLine), kid ? kidForm() : h("div", null, btn("+ Ajouter un autre enfant", () => { kid = newKid(); A.render(); document.getElementById("su-name").focus(); }, "", "su-more"))]],
    3: () => ["Certains employeurs accordent des RTT. Le logiciel compte alors les jours posés et restants.", [choice("rtt", d.rtt === false, "Non", "Peut être ajouté plus tard dans les paramètres.", () => { d.rtt = false; }), choice("rtt", d.rtt === true, "Oui", `Nombre de jours et période d'utilisation en ${thisYear()}. Les années passées se règlent dans les paramètres.`, () => { d.rtt = true; }),
      d.rtt ? h("div", { class: "fields rttf" }, [input("su-days", "Nombre de jours", "text", d.days, (v) => { d.days = v; }), input("su-rfrom", "Début", "date", d.rfrom, (v) => { d.rfrom = v; }), input("su-rto", "Fin", "date", d.rto, (v) => { d.rto = v; })]) : null]],
    4: () => {
      const now = ymOf(A.todayIso()), last = `${thisYear() - 1}-01`, other = d.start && d.start !== now && d.start !== last;
      const sel = h("select", { id: "su-month", class: "onb-sel", "aria-label": "Mois de départ", on: { change: (e) => { d.start = e.target.value; } } }, months().filter((x) => x !== now && x !== last).map((x) => h("option", { value: x, text: F.cap(monthText(x)) })));
      if (other) sel.value = d.start;
      return ["Les mois choisis sont préremplis avec les horaires habituels. Il reste à les vérifier avec les fiches papier.", [
        choice("start", d.start === last, F.cap(monthText(last)), `Pour préparer la déclaration ${thisYear()} : elle porte sur les 12 mois de ${thisYear() - 1}.`, () => { d.start = last; }),
        choice("start", d.start === now, F.cap(monthText(now)), "Pour commencer maintenant, sans reprendre les mois passés.", () => { d.start = now; }),
        choice("start", other, "Un autre mois", "Une année incomplète ne permet pas de calculer la déclaration.", () => { d.start = months()[1] === last ? months()[2] : months()[1]; }, other ? sel : null)]];
    },
    5: () => {
      const y0 = Number(d.start.slice(0, 4)), n = (thisYear() - y0) * 12 + U.isoToDate(A.todayIso()).getMonth() + 1 - Number(d.start.slice(5)) + 1;
      const row = (k, v, to) => h("div", { class: "su-row" }, [h("div", null, [h("span", { class: "small muted", text: k }), [].concat(v).map((t) => h("b", { text: t }))]), to ? btn("Modifier", () => go(to), "btn-quiet") : null]);
      const early = d.kids.every((k) => ymOf(k.from) > d.start);
      return ["Rien n'est encore enregistré.", [h("div", { class: "card" }, [
        row("Assistante maternelle", [`${d.firstName.trim()} ${d.lastName.trim()}`.trim(), d.employer.trim()].filter(Boolean).join(", "), 1), row("Enfants", d.kids.map((k) => `${k.name} : ${weekText(k).replace(/^./, (c) => c.toLowerCase())}`), 2),
        row("RTT", d.rtt ? `${d.days} jours, du ${F.dateFr(d.rfrom)} au ${F.dateFr(d.rto)}` : "Aucun", 3), row("Mois préremplis", n > 1 ? `De ${monthText(d.start)} à ${monthText(ymOf(A.todayIso()))} (${n} mois)` : F.cap(monthText(d.start)), 4),
        row("SMIC horaire brut", `${F.euro(Compute.smicForYear(thisYear(), U.isoToDate(A.todayIso()).getMonth()))}, connu du logiciel`), row("Données", "Enregistrées sur cet ordinateur")]),
        early ? h("p", { class: "note warn", text: `Aucun enfant n'était accueilli en ${monthText(d.start)}. Les premiers mois resteront vides.` }) : null]];
    }
  };

  function frame() {
    const [lead, body] = BODY[step]();
    return h("div", { class: "onb", on: { input: () => { err = ""; const n = document.getElementById("su-err"); if (n) n.textContent = ""; }, keydown: (e) => { if (e.key === "Enter" && e.target.matches("input:not([type=checkbox])")) { e.preventDefault(); if (step === 2 && kid) { if (saveKid()) A.render(); } else next(); } } } }, [
      h("div", { class: "onb-top" }, [h("span", { class: "small muted", text: `Étape ${step} sur ${TITLES.length}` }), h("div", { class: "onb-progress", "aria-hidden": "true" }, TITLES.map((t, i) => h("span", { class: i < step ? "on" : "" })))]),
      h("h1", { class: "onb-title", tabindex: "-1", text: TITLES[step - 1] }), h("p", { class: "lead muted", text: lead }), body,
      h("p", { class: "warn-txt", id: "su-err", role: "alert", text: err }),
      h("div", { class: "onb-foot su-foot" }, [btn("Retour", () => { kid = null; go(step - 1); }, "", "su-back"), btn(step === 5 ? "Terminer l'initialisation" : (back ? "Revenir à la vérification" : "Continuer"), step === 5 ? finish : next, "btn-primary", "su-next")])]);
  }
  const big = (icon, title, text, on, id) => h("button", { type: "button", class: "su-big", id, on: { click: on } }, [R.icon(icon), h("span", null, [h("b", { text: title }), h("span", { class: "small muted", text })]), R.icon("next")]);
  function welcome() {
    return h("div", { class: "onb" }, [h("img", { class: "onb-logo", src: document.querySelector("link[rel=icon]").href, alt: "" }), h("h1", { class: "onb-title", tabindex: "-1", text: "Bienvenue dans AB'assmat" }),
      h("p", { class: "lead", text: "Suivi des présences, calcul de l'abattement et préparation de la déclaration d'impôts. Les données restent sur cet ordinateur." }),
      big("plusSquare", "Première utilisation", "Cinq étapes, environ 5 minutes.", () => go(1), "su-new"),
      big("inbox", "Reprendre les données de l'ancien outil", "Avec son fichier de copie.", () => { from = "tool"; go("import"); }, "su-tool"),
      big("disk", "Ouvrir une copie", "Depuis un autre ordinateur ou une clé USB.", () => { from = "abb"; go("import"); }, "su-abb"),
      h("div", { class: "row su-size" }, [h("span", { text: "Taille du texte" }), h("div", { class: "seg", role: "group", "aria-label": "Taille du texte" }, [["1", "Normale"], ["1.12", "Grande"], ["1.25", "Très grande"]].map(([v, t]) => h("button", { type: "button", "aria-pressed": String(A.zoom() === Number(v)), text: t, on: { click: () => A.quickZoom(v) } })))])]);
  }
  let found = false;
  function importView() {
    const kv = (l) => h("dl", { class: "kv num" }, l.map(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })]));
    return h("div", { class: "onb" }, [h("h1", { class: "onb-title", tabindex: "-1", text: from === "tool" ? "Reprendre l'ancien outil" : "Ouvrir une copie" }),
      h("p", { class: "lead muted", text: from === "tool" ? "Dans l'ancien outil, enregistrer d'abord une copie. Choisir ensuite ce fichier ici. L'ancien outil et son contenu ne sont pas modifiés." : "Choisir le fichier .abbmat, par exemple sur une clé USB. Le fichier n'est pas modifié." }),
      found ? h("div", { class: "card" }, [h("p", { class: "saved" }, [R.icon("check"), h("b", { text: "Fichier vérifié" })]), kv([["Assistante maternelle", "Sylvie Martin, CCAS"], ["Enfants", "Léa, Tom, et Inès (archivée)"], ["Mois", "24, de janvier 2025 à décembre 2026"], ["Fiches de présence", "43 photos"], ["Abattement 2025", "16 667 €"]]),
        h("p", { class: "small muted", text: "Comparer l'abattement avec l'ancien outil avant de continuer." })]) : h("button", { type: "button", class: "drop", id: "su-file", on: { click: () => { found = true; A.render(); } } }, [R.icon("plusSquare"), h("b", { text: "Choisir le fichier" }), h("span", { class: "small", text: "Maquette : un fichier d'exemple est utilisé" })]),
      h("div", { class: "onb-foot su-foot" }, [btn("Retour", () => { found = false; go(0); }, "", "su-back"), found ? btn("Importer ces données", () => { A.tour.enter(A.tour.exercise()); A.backup.fresh(false); leave(); R.toast("Données importées. Simulation : exemple de Sylvie Martin."); }, "btn-primary", "su-import") : null])]);
  }
  function done() {
    const n = A.toFinish().length;
    return h("div", { class: "onb" }, [h("span", { class: "mk ok su-ok", "aria-hidden": "true", text: "✓" }), h("h1", { class: "onb-title", tabindex: "-1", text: "Le logiciel est prêt" }),
      h("p", { class: "lead", text: n ? `${F.plural(n, "mois", "mois")} à vérifier avec les fiches papier, en commençant par ${F.monthName(A.toFinish()[0].monthIndex)}.` : `${F.cap(monthText(ymOf(A.todayIso())))} est prérempli. La vérification se fait en fin de mois.` }),
      h("p", { class: "note", text: "Conseil : de temps en temps, cliquer sur la disquette pour faire une copie." }),
      h("div", { class: "row" }, [window.innerWidth < 700 ? null : btn("Commencer la visite guidée", () => { leave(); A.tour.start(); }, "btn-primary", "su-tour"), btn("Ouvrir l'accueil", leave, window.innerWidth < 700 ? "btn-primary" : "", "su-home")])]);
  }

  /** Écrit le profil, les RTT et les mois préremplis. */
  function finish() {
    const p = { version: 2, firstName: d.firstName.trim(), lastName: d.lastName.trim(), employer: d.employer.trim(), children: d.kids.map((k, i) => ({ id: `c${i + 1}`, name: k.name, from: k.from, to: k.to || null, mealsFrom: k.meals ? k.from : null, majoFrom: k.majo ? k.from : null, periods: [{ from: null, week: weekOf(k) }] })) };
    A.saveProfile(p);
    const y0 = Number(d.start.slice(0, 4)), end = ymOf(A.todayIso());
    for (let y = y0; y <= thisYear(); y++) S.saveYearSettings({ year: y, smic: null, relais: true });
    if (d.rtt) A.absences.setRtt(thisYear(), { on: true, days: Number(String(d.days).replace(",", ".")), from: d.rfrom, to: d.rto });
    for (let y = y0, m = Number(d.start.slice(5)) - 1; `${y}-${U.pad2(m + 1)}` <= end; m === 11 ? (y++, m = 0) : m++) { const x = S.blankMonthData(y, m); x.days = Compute.buildMonthDaysFromProfile(y, m, A.profile()); A.saveMonth(x); }
    go(6);
  }
  function leave() { A.state.onboarding = false; step = 0; A.go("home"); }

  A.renderOnboarding = (main) => { main.appendChild(step === 0 ? welcome() : (step === "import" ? importView() : (step === 6 ? done() : frame()))); };
  A.setup = {
    /** Première ouverture : logiciel vide. (Maquette : bouton de la barre noire.) */
    start() {
      R.closeSheet(); R.hideToast();
      A.tour.enter(A.tour.empty()); A.backup.fresh(true);
      A.state.tourSeen = false; A.state.selYear = null;
      d = blank(); kid = null; err = ""; back = null; found = false; step = 0;
      A.state.onboarding = true; A.state.tab = "home"; A.render(); window.scrollTo(0, 0);
    }
  };
})();
