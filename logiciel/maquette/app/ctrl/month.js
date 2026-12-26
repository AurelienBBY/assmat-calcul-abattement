/* app/ctrl/month.js — Le mois : page « Saisie », ou lecture depuis « Mes années ».
   1. les jours, en tableau ou jour par jour (mêmes données) ; 2. les deux montants
   de la fiche de paie. Les heures sup. sont calculées pour information. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const S = window.ABMAT.storage;
  const U = window.ABMAT.utils;
  const C = window.ABMAT.calc;
  const O = window.ABMAT.overtime;
  const Compute = window.ABMAT.compute;
  const h = R.h;
  const F = R.fmt;
  const st = A.state;
  const current = () => A.loadMonth(st.year, st.monthIndex);
  const btn = (text, onClick, cls) => h("button", { type: "button", class: "btn " + (cls || ""), text, on: { click: onClick } });

  A.readOnly = (year) => A.locked(year) || (st.tab === "month" && st.mode === "read");
  A.openMonth = (year, monthIndex, mode, from) => A.go("month", { year, monthIndex, mode, from, half: null, dayIso: null, photo: false, askFiche: false, step: "days" });
  /** Page « Saisie » : le dernier mois ouvert en saisie, sinon le mois à finir, sinon le mois en cours. */
  A.openEntry = () => {
    const now = new Date();
    const e = (st.entry && !A.locked(st.entry.year) && !A.loadMonth(st.entry.year, st.entry.monthIndex).done && st.entry) || A.toFinish()[0] || { year: now.getFullYear(), monthIndex: now.getMonth() };
    A.openMonth(e.year, e.monthIndex, "edit", "entry");
  };

  function goMonth(delta) {
    const d = new Date(st.year, st.monthIndex + delta, 1);
    Object.assign(st, { year: d.getFullYear(), monthIndex: d.getMonth(), half: null, dayIso: null, askFiche: false, photo: false, step: "days" });
    if (st.from === "years") st.selYear = st.year; else st.mode = "edit";
    A.render();
  }
  function change(mutate, later) {
    const data = current();
    mutate(data);
    A.saveMonth(data);
    if (later) A.renderSoon(); else A.render();
  }
  /** Retouche d'un jour vérifié : les jours sont à confirmer de nouveau. */
  const changeDay = (iso, f, what) => { A.undo.push(iso, what); change((data) => {
    if (!data.days[iso]) data.days[iso] = { off: false, children: {}, meetings: [] };
    f(data.days[iso], data);
    data.verified = false;
  }, true); };

  const crumbs = () => h("nav", { class: "crumbs", "aria-label": "Chemin" }, [btn("Années", () => A.go("years"), "btn-quiet"), "›", btn(String(st.year), () => A.go("years"), "btn-quiet"), "›", h("span", { text: F.cap(F.monthName(st.monthIndex)) })]);
  const monthHead = (progress) => R.buildMonthHead({ year: st.year, monthIndex: st.monthIndex, status: ahead() && progress.status !== "done" ? "running" : progress.status }, { onGo: goMonth });

  const STEPS = [["days", "Présences"], ["pay", "Salaire"]];
  function stepsOk(data, progress, issues, photos) {
    return { days: data.verified && !issues.length, pay: progress.payDone };
  }
  function stepper(ok) {
    return h("div", { class: "steps", role: "group", "aria-label": "Étapes de la saisie" }, STEPS.map(([k, t], i) => h("button", { type: "button", "aria-pressed": String(st.step === k), on: { click: () => { st.step = k; A.render(); } } }, [h("span", { class: "mk" + (ok[k] ? " ok" : ""), text: ok[k] ? "✓" : String(i + 1) }), t])));
  }

  // Un relais n'a pas de fiche enfant : dans le tableau, sa ligne est son prénom.
  const rowKey = (id, p) => (S.isRelaisId(id) ? `rel:${(p.name || "Relais").trim()}` : id);

  function gridModel(data, profile, issues, from, to) {
    const { year, monthIndex } = data;
    const holidays = U.getFrenchHolidays(year);
    const today = A.todayIso();
    const ids = new Set();
    const days = [];
    for (let n = from; n <= to; n++) {
      const date = new Date(year, monthIndex, n);
      const iso = U.toIsoDate(date);
      const day = data.days[iso];
      const weekend = date.getDay() === 0 || date.getDay() === 6;
      const issue = issues.find((x) => x.iso === iso);
      const cells = {};
      if (!weekend) Compute.childrenActiveOn(profile, iso).forEach((c) => ids.add(c.id));
      if (day && !day.off) Object.keys(day.children).forEach((id) => {
        const p = day.children[id];
        const key = rowKey(id, p);
        ids.add(key);
        const child = profile.children.find((c) => c.id === id);
        const usual = child ? Compute.usualSlots(child, iso)[0] : null;
        const s = p.slots[0] || { in: "", out: "" };
        const a = U.parseTimeToMinutes(s.in), b = U.parseTimeToMinutes(s.out);
        cells[key] = { id, absent: p.absent, motif: p.motif, multi: p.slots.length > 1, in: s.in, out: s.out,
          miss: iso >= today ? null : (a === null ? "in" : (b === null || b <= a ? "out" : null)),
          diff: { in: Boolean(child) && (!usual || usual.in !== s.in), out: Boolean(child) && (!usual || usual.out !== s.out) } };
      });
      const r = day && !day.off ? O.computeDay(day) : null;
      days.push({ n, iso, dow: date.getDay(), weekend, open: Boolean(day && !day.off), issue, cells,
        forgot: Boolean(issue && issue.kind === "empty"),
        offText: day && day.off ? A.absences.short(A.absences.typeOf(iso)) : "",
        closed: day && day.off ? "off" : (!day && holidays[iso] ? "ferie" : null),
        title: day && day.off ? A.absences.label(A.absences.typeOf(iso)) : (holidays[iso] || null),
        meeting: day && !day.off && day.meetings.length ? F.slots(day.meetings) : null,
        due: r ? r.dueMin : 0 });
    }
    if (from <= 1 || to > 15) A.relais.rows(year, monthIndex).forEach((n) => ids.add(`rel:${n}`));
    const kids = Array.from(ids).sort((a, b) => a.startsWith("rel:") - b.startsWith("rel:") || (a.startsWith("rel:") ? a.localeCompare(b) : Compute.compareChildIds(a, b)))
      .map((id) => (id.startsWith("rel:") ? { id, name: id.slice(4), relais: true } : { id, name: Compute.childLabel(profile, id, null), relais: false }));
    return { days, kids };
  }

  /** Un seul bouton « + Ajouter » : absence, accueil relais, samedi. */
  function addMenu() {
    const item = (t, sub, run) => h("button", { type: "button", role: "menuitem", on: { click: () => { box.open = false; run(); } } }, [h("b", { text: t }), h("span", { class: "small muted", text: sub })]);
    const box = h("details", { class: "addmenu", on: { keydown: (e) => { if (e.key === "Escape") { box.open = false; box.firstChild.focus(); } } } }, [h("summary", { class: "btn", id: "add-btn", text: "+ Ajouter" }), h("div", { class: "addlist", role: "menu" }, [
      item("Une absence", "Assistante maternelle ou enfant", () => A.absenceSheet(st.entryView === "day" ? st.dayIso : "")),
      item("Un accueil relais", "Enfant présent quelques jours", () => A.relais.openSheet(st.year, st.monthIndex)),
      item("Un samedi travaillé", "Ajouter ce jour au mois", A.monthCal.onSaturday)])]);
    document.addEventListener("pointerdown", function off(e) { if (!document.contains(box)) document.removeEventListener("pointerdown", off); else if (!box.contains(e.target)) box.open = false; });
    return box;
  }
  const undoBtn = () => { const l = A.undo.last(st.year, st.monthIndex); const b = btn(l ? `Annuler (le ${Number(l.iso.slice(8))})` : "Annuler", () => A.undo.run(st.year, st.monthIndex), "btn-quiet"); b.id = "undo-btn"; b.title = l ? `Annuler : ${l.what} (Ctrl+Z)` : ""; b.disabled = !l; return b; };
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || !["z", "y"].includes(e.key.toLowerCase()) || st.tab !== "month" || st.mode !== "edit" || R.isSheetOpen()) return;
    const el = document.activeElement;
    if (el && el.tagName === "INPUT" && el.dataset.v0 !== undefined && el.value !== el.dataset.v0) return; // frappe en cours : annulation du champ
    if (e.key.toLowerCase() === "y") { e.preventDefault(); A.undo.redo(); return; }
    if (!A.undo.last(st.year, st.monthIndex)) return;
    e.preventDefault(); A.undo.run(st.year, st.monthIndex);
  });

  /** Vue « Jour par jour » : le mois en petit à gauche, la journée à droite. */
  function dayView(data, profile, issues, refresh) {
    const last = U.daysInMonth(st.year, st.monthIndex);
    const today = A.todayIso();
    const workdays = () => gridModel(current(), profile, [], 1, last).days.filter((d) => !d.weekend || d.open);
    if (!st.dayIso) st.dayIso = issues.length ? issues[0].iso : (workdays().find((d) => !d.closed) || workdays()[0]).iso;
    const strip = h("div", { class: "mini", role: "group", "aria-label": "Choisir un jour" });
    const host = h("div", { class: "dp" });
    const title = h("h3");
    const drawStrip = () => {
      const d2 = current();
      const iss = Compute.monthIssues(d2, profile, today);
      R.clear(strip);
      ["lun", "mar", "mer", "jeu", "ven"].forEach((t) => strip.appendChild(h("small", { text: t })));
      const all = gridModel(d2, profile, iss, 1, last).days;
      const first = all.find((d) => d.dow > 0 && d.dow < 6);
      for (let i = 1; i < first.dow; i++) strip.appendChild(h("span"));
      all.filter((d) => d.dow > 0 && d.dow < 6).forEach((d) => {
        const diff = Object.values(d.cells).some((c) => c.absent || c.diff.in || c.diff.out) || d.meeting;
        const gone = Object.values(d.cells).filter((c) => c.absent).map((c) => ({ malade: "EM", conges: "EC" }[c.motif] || "abs"));
        const code = d.closed === "off" ? d.offText : (d.closed === "ferie" ? "férié" : Array.from(new Set(gone)).join(" ") || (diff && !d.issue ? "modif." : ""));
        const say = d.issue ? "à compléter" : (d.closed === "off" ? (d.title || "").toLowerCase() : (d.closed === "ferie" ? "férié" : (diff ? "modifié" : "")));
        strip.appendChild(h("button", { type: "button", class: d.issue ? "m-iss" : (d.closed || (gone.length ? "g-abs" : (diff ? "g-diff" : ""))), "aria-pressed": String(d.iso === st.dayIso), "aria-label": `${F.dateLong(d.iso)}${say ? `, ${say}` : ""}`, title: say, on: { click: () => { show(d.iso); if (window.innerWidth < 700) document.querySelector(".dayright").scrollIntoView({ block: "start", behavior: "smooth" }); } } }, [String(d.n), code ? h("small", { text: code }) : null]));
      });
    };
    const show = (iso) => {
      const kb = strip.contains(document.activeElement);
      st.dayIso = iso;
      title.textContent = F.cap(F.dateLong(iso));
      drawStrip();
      const list = workdays();
      const i = list.findIndex((d) => d.iso === iso);
      prev.disabled = i <= 0;
      next.disabled = i < 0 || i >= list.length - 1;
      prev.onclick = () => show(list[i - 1].iso);
      next.onclick = () => show(list[i + 1].iso);
      if (kb) { const b = strip.querySelector("[aria-pressed='true']"); if (b) b.focus(); }
      A.dayPanel(iso, { host, onTab: (dir, test) => { const n = list[i + dir]; if (test) return Boolean(n); show(n.iso); const l = host.querySelectorAll(".dp-time input, .dp-empty.is-todo .btn"), el = l[dir > 0 ? 0 : l.length - 1] || document.getElementById("dp-title"); if (el) el.focus({ preventScroll: true }); return true; }, onChange: () => { drawStrip(); refresh(); }, onPrev: i > 0 ? () => show(list[i - 1].iso) : null, onNext: i < list.length - 1 ? () => show(list[i + 1].iso) : null });
    };
    const prev = h("button", { type: "button", class: "nav-btn", "aria-label": "Jour précédent" }, R.icon("prev"));
    const next = h("button", { type: "button", class: "nav-btn", "aria-label": "Jour suivant" }, R.icon("next"));
    show(st.dayIso);
    return h("div", { class: "dayview" }, [h("div", null, [strip, h("ul", { class: "legend" }, [["m-iss", "À compléter"], ["g-diff", "Modifié"], ["off", "Ass. mat. absente"], ["g-abs", "Enfant absent"]].map(([c, t]) => h("li", null, [h("i", { class: "k " + c }), t])))]),
      h("div", { class: "dayright" }, [null, host])]);
  }

  function daysCard(data, profile, issues, photos, refresh) {
    const last = U.daysInMonth(st.year, st.monthIndex);
    const isFirst = (x) => Number(x.iso.slice(8)) <= 15;
    if (st.half === 3 && window.innerWidth / A.zoom() < 1200) st.half = null; // « Mois entier » ne tiendrait pas
    if (!st.half) st.half = issues.length && !isFirst(issues[0]) ? 2 : 1;
    const count = [issues.filter(isFirst).length, issues.filter((x) => !isFirst(x)).length];
    const halfBtn = (n, text) => h("button", { type: "button", "aria-pressed": String(st.half === n), on: { click: () => { st.half = n; A.render(); } } }, [text, count[n - 1] ? h("span", { class: "dot", text: String(count[n - 1]), "aria-label": `${count[n - 1]} à compléter` }) : null]);
    const url = photos && (st.half === 3 ? null : photos[st.half === 1 ? "recto" : "verso"]);
    const filled = Object.keys(data.days).length > 0;
    const m = gridModel(data, profile, issues, st.half === 2 ? 16 : 1, st.half === 1 ? 15 : last);
    m.full = st.half === 3;
    const ok = data.verified && !issues.length;
    // L'enfant de cette ligne ce jour-là ; créé si la case était vide.
    const entry = (d, kid) => {
      let id = Object.keys(d.children).find((x) => rowKey(x, d.children[x]) === kid.id);
      if (!id) {
        id = kid.relais ? A.relais.freeId() : kid.id;
        d.children[id] = Object.assign({ absent: false, motif: "", slots: [{ in: "", out: "" }], punched: false }, kid.relais ? { relais: true, name: kid.name } : {});
      }
      if (!d.children[id].slots.length) d.children[id].slots = [{ in: "", out: "" }];
      return d.children[id];
    };
    const grid = st.entryView === "grid";
    const setView = (v) => { st.entryView = v; A.render(); };
    const hd = {
      onDay: A.openDay,
      onUsual: (iso) => { A.undo.push(iso, "horaire habituel"); change((d) => { Compute.setDayUsual(d, iso, profile); d.verified = false; }); R.toast("Horaire habituel appliqué. À comparer avec la fiche de présence."); },
      onEdge: (dir, row, el) => {
        if (st.half === 3 || (dir > 0 ? st.half !== 1 : st.half !== 2)) return false;
        el.blur();
        setTimeout(() => { st.half = dir > 0 ? 2 : 1; A.render(); const list = Array.from(document.querySelectorAll(`[data-rc^="${row}-"]`)); const to = list[dir > 0 ? 0 : list.length - 1]; if (to) to.focus(); }, 10);
        return true;
      },
      onAbsent: (iso, kid, motif) => changeDay(iso, (d) => { const p = entry(d, kid); if (!p.absent) A.kept.set(iso, kid.id, p.slots.filter((s) => s.in || s.out)); Object.assign(p, { absent: true, motif, slots: [] }); }, `${kid.name}, absence`),
      // Absence de l'assistante maternelle : toute la journée. Code effacé : horaires habituels.
      onMine: (iso, type) => {
        if (type === "rtt" && !A.absences.rttOn(iso)) { R.toast("Aucun droit à RTT à cette date. Voir Paramètres, Assistante maternelle."); return false; }
        A.undo.push(iso, "assistante maternelle");
        if (!type) A.absences.carve([iso]);
        change((d) => { if (type) Compute.setDayOff(d, iso, true, profile); else Compute.setDayUsual(d, iso, profile); A.absences.setType(iso, type); d.verified = false; }, true);
        return true;
      },
      onTime: (iso, kid, k, v) => changeDay(iso, (d) => {
        const p = entry(d, kid);
        if (p.absent && v) { const c = profile.children.find((x) => x.id === kid.id); p.slots = A.kept.get(iso, kid.id) || (c && Compute.usualSlots(c, iso).length ? Compute.usualSlots(c, iso).map((s) => Object.assign({}, s)) : p.slots); } // absence retirée : l'horaire revient
        p.absent = false; p.motif = "";
        p.slots[0][k] = v;
        if (!p.slots[0].in && !p.slots[0].out) delete d.children[Object.keys(d.children).find((id) => d.children[id] === p)]; // case vidée : l'enfant n'était pas là
      }, kid.name)
    };
    const go = (x) => {
      if (x.kind === "empty") { hd.onUsual(x.iso); return; }
      if (!grid) { st.dayIso = x.iso; A.render(); return; }
      if (st.half !== 3) st.half = isFirst(x) ? 1 : 2;
      A.render();
      const el = Array.from(document.querySelectorAll(".g-miss input")).find((n) => n.id.includes(x.iso)) || (x.kind === "empty" ? document.querySelector(".g-fill") : null);
      if (el) el.focus(); else A.openDay(x.iso);
    };
    const viewBtn = (v, t) => h("button", { type: "button", "aria-pressed": String(st.entryView === v), text: t, on: { click: () => setView(v) } });
    const wide = window.innerWidth / A.zoom() >= 1200;
    const third = !wide ? null : h("button", { type: "button", "aria-pressed": String(st.half === 3), text: "Mois entier", on: { click: () => { st.half = 3; A.render(); } } });
    return h("section", { class: `card part entry is-${st.density}` }, [
      h("div", { class: "g-tools" }, [
        h("div", { class: "seg strong", role: "group", "aria-label": "Vue de saisie" }, [viewBtn("week", "Semaine par semaine"), viewBtn("grid", "Tableau"), viewBtn("day", "Jour par jour")]),
        filled && grid ? h("div", { class: "seg", role: "group", "aria-label": "Partie du mois" }, [halfBtn(1, "1–15"), halfBtn(2, `16–${last}`), third]) : null,
        h("span", { class: "sp" }), filled ? undoBtn() : null, ficheBtn(photos), filled ? addMenu() : null
      ]),
      filled ? [
        grid ? [
          st.photo && url ? h("div", { class: "g-photo" }, R.buildPhotoViewer({ url, alt: `Fiche ${F.de(F.monthName(st.monthIndex))}` })) : null,
          R.buildSheetGrid(m, hd),
          h("div", { class: "g-foot" }, [
            h("ul", { class: "legend" }, [["g-diff", "Modifié"], ["g-miss", "À compléter"], ["ferie", "Férié"]].map(([c, t]) => h("li", null, [h("i", { class: "k " + c }), t]))),
            h("ul", { class: "legend codes" }, [["off", "Assistante maternelle : ", "CA", " congés, ", "AM", A.absences.rtt(st.year).on ? " arrêt maladie, " : " arrêt maladie", A.absences.rtt(st.year).on ? "RTT" : ""], ["g-abs", "Enfant : ", "EM", " malade, ", "EC", " en congé"]].map(([c, a, ...r]) => h("li", null, [h("i", { class: "k " + c }), h("span", null, [a, r.map((t, i) => (i % 2 ? t : h("b", { text: t }))) ])])))
          ])
        ] : (st.entryView === "week" ? A.weekView(refresh) : dayView(data, profile, issues, refresh)),
        st.entryView === "week" ? null : h("div", { class: "days-end" }, daysEnd(data, issues, go, last))
      ] : A.monthCal.emptyPrompt()
    ]);
  }

  /** Mois pas encore fini : rien à valider, et des montants prévisionnels. */
  const ahead = () => { const d = U.isoToDate(A.todayIso()); d.setDate(d.getDate() + 3); return U.toIsoDate(d) < `${st.year}-${U.pad2(st.monthIndex + 1)}-${U.pad2(U.daysInMonth(st.year, st.monthIndex))}`; };
  function daysEnd(data, issues, go, last) {
    if (ahead() && !issues.length) return h("p", { class: "gap", text: `Mois en cours, prérempli avec les horaires habituels. Validation possible fin ${F.monthName(st.monthIndex)}.` });
    if (issues.length && st.entryView === "day") return h("p", { class: "warn-line row" }, [`${F.plural(issues.length, "jour")} à compléter :`, issues.map((x) => h("button", { type: "button", class: "btn", text: `le ${Number(x.iso.slice(8))}`, on: { click: () => { st.dayIso = x.iso; A.render(); } } }))]);
    if (issues.length) return h("div", { class: "issues row-issues" }, issues.slice(0, 4).map((x) => h("button", { type: "button", class: "issue", on: { click: () => go(x) } }, [h("span", null, [h("b", { text: F.cap(F.dateLong(x.iso)) }), ` : ${x.text}`]), h("span", { class: "go", text: x.kind === "empty" ? "Appliquer l'horaire habituel" : (/incohérent/.test(x.text) ? "Corriger" : "Saisir l'heure") })])));
    if (data.verified) return h("p", { class: "gap is-ok", text: "Présences validées." });
    return h("div", { class: "row" }, [btn("Valider les présences", () => { st.step = "pay"; change((d) => { d.verified = true; }); R.toast("Présences validées."); }, "btn-primary"), h("span", { class: "small muted", text: `Après comparaison avec la fiche de présence, du 1 au ${last}.` })]);
  }

  /** Bouton « Fiche de présence » de la page Présences : ajouter, voir, remplacer. */
  function ficheBtn(photos) {
    const n = photos ? Number(Boolean(photos.recto)) + Number(Boolean(photos.verso)) : 0;
    return h("button", { type: "button", id: "fiche-btn", class: "btn" + (n ? "" : " btn-add"), "aria-label": `Fiche de présence, ${n} face${n > 1 ? "s" : ""} sur 2`, on: { click: ficheSheet } }, [R.icon(n === 2 ? "check" : "plusSquare"), n === 2 ? "Fiche de présence" : (n ? "Fiche de présence (1/2)" : "Fiche de présence")]);
  }
  A.ficheSheet = ficheSheet;
  function ficheSheet() {
    const photos = A.photos.state(st.year, st.monthIndex) || {};
    const side = st.half === 2 ? "verso" : "recto";
    const show = st.entryView === "grid" && st.half !== 3 && photos[side];
    R.openSheet({ wide: true, title: `Fiche de présence, ${F.monthName(st.monthIndex)} ${st.year}`, body: [
      h("p", { class: "small muted", id: "fiche-sheet", text: photos.recto && photos.verso ? "Les deux faces sont enregistrées." : (photos.recto ? "Recto enregistré. Il reste le verso." : (photos.verso ? "Verso enregistré. Il reste le recto." : "Deux faces à ajouter, conservées avec le mois comme justificatif.")) }),
      h("div", { class: "docs3" }, docFigures(photos, [["recto", "Recto, du 1 au 15"], ["verso", `Verso, du 16 au ${U.daysInMonth(st.year, st.monthIndex)}`]], R.closeSheet)),
      h("div", { class: "row" }, [photos.recto || photos.verso ? btn("Terminé", R.closeSheet, "btn-primary") : null, show ? btn(st.photo ? "Masquer la fiche" : "Voir la fiche au-dessus du tableau", () => { st.photo = !st.photo; R.closeSheet(); A.render(); }) : null,
        !(photos.recto && photos.verso) && window.DEMO.truth[`${st.year}-${U.pad2(st.monthIndex + 1)}`] ? btn("Maquette : utiliser une fiche d'exemple", () => { ["recto", "verso"].forEach((s) => window.DEMO.missing.delete(`${st.year}-${U.pad2(st.monthIndex + 1)}:${s}`)); A.photos.forget(st.year); R.closeSheet(); A.photos.ensure(st.year, st.monthIndex).then(() => { A.render(); R.toast("Fiche de présence ajoutée."); }); }, "btn-quiet") : null])
    ] });
  }

  /** Heures sup. : calcul de l'outil, pour information. */
  function hsBody(data, all) {
    const days = A.hsDays(data, all ? "9999-12-31" : A.todayIso()).filter((d) => d.r.dueMin > 0);
    const calc = days.reduce((s, d) => s + d.r.dueMin, 0);
    return [h("p", null, [h("b", { class: "big num", text: calc ? F.dur(calc) : "0 h" }), h("span", { class: "small muted", text: "  Pour information. Au-delà de 10 h par jour, toute demi-heure commencée compte." })]),
      days.length ? h("table", { class: "tpl num hslist" }, h("tbody", null, days.map((d) => h("tr", null, [h("th", { scope: "row", text: F.cap(F.dateLong(d.iso)) }), h("td", { text: O.explainDay(d.r, d.labelOf).lines.join(" ").replace(/(\d) h (\d)/g, "$1\u00a0h\u00a0$2").replace(/(\d) h/g, "$1\u00a0h").replace("Enfants : de", "De") }), h("td", { class: "r" }, h("b", { text: F.dur(d.r.dueMin) }))])))) : h("p", { class: "small muted", text: "Aucune journée au-delà de 10 h." })];
  }
  const hsCard = (data, issueCount) => h("section", { class: "card part" }, [h("h3", { text: "Heures supplémentaires" }), hsBody(data), issueCount ? h("p", { class: "warn-line", text: `Provisoire : ${F.plural(issueCount, "jour")} à compléter.` }) : null]);

  function mealsNote(data) {
    const m = Compute.monthMeals(data);
    return m.count ? h("p", { class: "gap", text: `Repas fournis par les parents : ${F.plural(m.count, "repas", "repas")} à ${F.euro(Compute.mealRate(st.year))}, soit ${F.euro(m.amount)} ajoutés au revenu à déclarer.` }) : null;
  }

  function payCard(data, photos, progress, refresh) {
    const field = (id, label, help, value, ph, key) => R.moneyField({ id, label, help, value, placeholder: ph, describe: (v) => { const u = A.unusual(st.year, st.monthIndex, key, v); return u ? { text: `${F.euro(v)} ? Les autres mois : environ ${F.euro(u)}. Vérifier la virgule.`, warn: true } : { text: `Montant lu : ${F.euro(v)}`, warn: false }; } },
      (v) => { const d = current(); d[key] = v === null && key !== "irf" ? 0 : v; A.saveMonth(d); const wait = document.getElementById("pay-wait"); if (wait) wait.style.visibility = "hidden"; refresh(); });
    return h("section", { class: "card part" }, [
      h("div", { class: "part-h" }, [h("span", { class: "mk" + (progress.payDone ? " ok" : ""), text: "2" }), h("h2", { text: "Deux montants à recopier de la fiche de paie" })]), h("p", { text: "Ils disent ce qui a été reçu. L'abattement, calculé avec les présences, en sera retiré à l'étape 3." }),
      
      mealsNote(data), h("div", { class: "paygo" }, [h("div", { class: "pay pay2" }, [
        field("f-net", "1. Net imposable du mois", "Pas le net payé, ni le cumul", data.netImposable > 0 ? data.netImposable : null, "1 234,56", "netImposable"),
        field("f-irf", "2. Indemnités (entretien et repas)", "Saisir 0 s'il n'y en a pas", data.irf, "123,45", "irf")]), A.paySample()])
    ]);
  }

  function figures(data) {
    const forfait = A.forfait(st.year, st.monthIndex);
    const abatt = forfait === null ? 0 : C.computeMonthTotal(data.days, forfait).monthTotal;
    const percu = U.round2(data.netImposable + data.irf + Compute.monthMeals(data).amount);
    return { forfait, abatt, percu, apres: U.round2(percu - abatt) };
  }
  function resultCard(data, progress, issues) {
    const f = figures(data);
    return R.buildMonthResult({ monthIndex: st.monthIndex, abatt: f.abatt, percu: f.percu, meals: Compute.monthMeals(data).amount, apres: f.apres, smic: Compute.smicForYear(st.year, st.monthIndex), majo: Object.keys(data.days).some((iso) => Object.keys(data.days[iso].children).some((id) => C.coef(id, iso) > 1)), forfait: f.forfait, payDone: progress.payDone, issueCount: issues.length }, {});
  }

  /** Vignettes des documents, avec leurs actions. before : fermer la fenêtre avant d'agir. */
  function docFigures(photos, list, before) {
    const run = (f) => () => { if (before) before(); f(); };
    return list.map(([side, name]) => {
      const url = photos && photos[side];
      const pick = () => A.photos.pick(st.year, st.monthIndex, side); // la fenêtre reste ouverte
      return h("figure", null, [h("figcaption", { text: name }), url ? [h("button", { type: "button", class: "doc-img", "aria-label": `Agrandir : ${name}`, on: { click: run(() => R.openPhoto(`${name}, ${F.monthName(st.monthIndex)} ${st.year}`, url)) } }, h("img", { src: url, alt: "" })),
        h("div", { class: "row" }, [btn("Pivoter", run(() => A.photos.turn(st.year, st.monthIndex, side)), "btn-quiet"), btn("Remplacer", pick, "btn-quiet"), btn("Supprimer", run(() => A.photos.remove(st.year, st.monthIndex, side)), "btn-quiet")])]
        : h("button", { type: "button", class: "drop", on: { click: pick } }, [R.icon("plusSquare"), h("b", { text: { recto: "Ajouter le recto", verso: "Ajouter le verso" }[side] }), h("span", { class: "small", text: "Prendre une photo ou choisir un fichier" })])]);
    });
  }
  function reopen() {
    const name = F.monthName(st.monthIndex);
    A.confirm({ title: `Rouvrir ${name} ${st.year} ?`, text: "Le mois redevient modifiable. Il faudra le clôturer de nouveau avant de déclarer l'année.", yes: "Rouvrir le mois", run: () => {
      A.undo.clear(); const d = current(); d.done = false; A.saveMonth(d);
      A.openMonth(st.year, st.monthIndex, "edit", "entry");
      R.toast(`${F.cap(name)} ${st.year} est rouvert.`);
    } });
  }

  /** Montant habituel (médiane des autres mois), si v s'en écarte de plus du double ou de moitié ; sinon null. */
  A.unusual = (y, m, key, v) => {
    if (!v) return null;
    const l = A.storedMonths().filter((x) => !(x.year === y && x.monthIndex === m)).map((x) => A.loadMonth(x.year, x.monthIndex)).filter((d) => d.done && d[key] > 0).map((d) => d[key]).sort((a, b) => a - b).slice();
    if (l.length < 3) return null;
    const mid = l[Math.floor(l.length / 2)], k = key === "irf" ? 3 : 2;
    return v > mid * k || v < mid / k ? U.round2(mid) : null;
  };

  /** Abattement expliqué : par enfant, jours pleins et jours de moins de 8 h. */
  function abattBody(data) {
    const f = A.forfait(st.year, st.monthIndex), profile = A.profile(), by = {};
    Object.keys(data.days).sort().forEach((iso) => { const d = data.days[iso]; if (d.off) return; Object.keys(d.children).forEach((id) => {
      const p = d.children[id], coef = C.coef(id, iso), r = C.computeChildDay(p, f * coef);
      if (r.status !== "ok") return;
      const k = rowKey(id, p), x = by[k] = by[k] || { name: Compute.childLabel(profile, id, p), full: 0, part: 0, hours: 0, sum: 0, majo: false };
      if (r.hours >= 8) x.full++; else { x.part++; x.hours += r.hours; }
      x.sum += r.abatt; if (coef > 1) x.majo = true;
    }); });
    const rows = Object.values(by);
    return [h("p", { text: `SMIC horaire : ${F.euro(Compute.smicForYear(st.year, st.monthIndex))} × 3 = ${F.euro(f)} par enfant pour 8 h ou plus. En dessous de 8 h, en proportion.${rows.some((x) => x.majo) ? ` Enfant majoré : × 4 = ${F.euro(U.round2(f * 4 / 3))}.` : ""}` }),
      h("table", { class: "tpl num" }, [h("thead", null, h("tr", null, ["Enfant", "Jours de 8 h ou plus", "Jours de moins de 8 h", "Abattement"].map((t, i) => h("th", { scope: "col", class: i ? "r" : "", text: t })))),
        h("tbody", null, rows.map((x) => h("tr", null, [h("th", { scope: "row", text: x.name + (x.majo ? " (majoré)" : "") }), h("td", { class: "r", text: String(x.full) }), h("td", { class: "r", text: x.part ? `${x.part} (${F.dur(Math.round(x.hours * 60))})` : "0" }), h("td", { class: "r", text: F.euro(U.round2(x.sum)) })]))),
        h("tfoot", null, h("tr", null, [h("th", { scope: "row", colSpan: 3, text: "Total" }), h("td", { class: "r", text: F.euro(U.round2(rows.reduce((t, x) => t + x.sum, 0))) })]))]),
      h("p", { class: "small muted", text: "Chaque journée est arrondie au centime. Le montant d'un jour s'affiche dans la vue « Jour par jour »." })];
  }

  function finishBar(data, progress, issues, photos) {
    const name = F.monthName(st.monthIndex);
    const left = [];
    if (issues.length) left.push(`compléter ${F.plural(issues.length, "jour")}`);
    else if (!data.verified) left.push("valider les présences");
    if (!(data.netImposable > 0)) left.push("saisir le salaire"); else if (data.irf === null) left.push("saisir les indemnités (0 si aucune)");
    const f = figures(data);
    const calc = A.hsDays(data, ahead() ? "9999-12-31" : A.todayIso()).reduce((t, d) => t + d.r.dueMin, 0);
    const finish = () => { A.undo.clear(); change((d) => { d.done = true; }); A.justClosed = { m: st.monthIndex }; A.go("home"); R.toast(`${F.cap(name)} ${st.year} est clôturé.`, A.away() || A.tour.running() ? [] : [{ label: "Faire une copie", run: A.backup.copy }]); };
    // À vérifier avant de clôturer : documents absents, montants inhabituels.
    const onDone = () => {
      const w = [];
      [["netImposable", "Net imposable"], ["irf", "Indemnités"]].forEach(([k, t]) => { const u = A.unusual(st.year, st.monthIndex, k, data[k]); if (u) w.push(`${t} : ${F.euro(data[k])}, contre environ ${F.euro(u)} les autres mois. Vérifier la virgule.`); });
      A.docsMissing(st.year, st.monthIndex).forEach((x) => w.push([`Document manquant : ${x}. `, h("button", { type: "button", class: "lnk", text: "Ajouter", on: { click: () => { ficheSheet(); } } })]));
      if (!w.length) { finish(); return; }
      R.openSheet({ title: `Avant de clôturer ${name}`, body: [h("ul", { class: "plain" }, w.map((x) => h("li", null, x))), h("div", { class: "row" }, [btn("Revenir au mois", R.closeSheet, "btn-primary"), btn("Clôturer quand même", () => { R.closeSheet(); finish(); })])] });
    };
    const fig = (t, v) => h("div", { class: "fig1" }, [h("span", { text: t }), h("b", { class: "num", text: v })]);
    let end;
    if (data.done) end = h("p", null, h("b", { class: "ok-txt", text: "Mois clôturé" }));
    else if (st.step === "days") end = data.verified && !issues.length ? btn("Étape 2 : le salaire", () => { st.step = "pay"; A.render(); }, "btn-primary") : null;
    else if (st.step === "pay") end = progress.payDone ? btn("Étape 3 : voir le bilan", () => { st.step = "sum"; A.render(); }, "btn-primary") : h("p", { class: "muted", text: "Pas encore reçue ? Le mois reste enregistré, à compléter plus tard." });
    else if (ahead()) end = h("p", { class: "muted", text: "Mois en cours : clôture possible à la fin du mois." });
    else if (left.length) end = h("p", { class: "muted", text: `Reste à ${left.join(" et à ")}.` });
    else end = [h("span", { class: "small muted", text: "Le mois pourra être rouvert." }), btn(`Clôturer ${name}`, onDone, "btn-primary")];
    return h("div", { class: "card sumbar is-" + st.step }, [
      h("div", { class: "figs" }, [h("div", { class: "fig1" }, [h("span", { text: ahead() ? "Abattement prévisionnel" : (issues.length ? "Abattement provisoire" : "Abattement") }), h("span", { class: "hsfig" }, [h("b", { class: "num", text: F.euro(f.abatt) }), f.abatt ? h("button", { type: "button", class: "lnk", id: "ab-detail", text: "Détail", "aria-label": "Détail de l'abattement", on: { click: () => R.openSheet({ title: `Abattement, ${name} ${st.year}`, body: abattBody(data) }) } }) : null])]), h("div", { class: "fig1" }, [h("span", { text: ahead() ? "Heures sup. prévues" : "Heures sup." }), h("span", { class: "hsfig" }, [h("b", { class: "num", text: calc ? F.dur(calc) : "0 h" }), calc ? h("button", { type: "button", class: "lnk", id: "hs-detail", text: "Détail", "aria-label": "Détail des heures supplémentaires", on: { click: () => R.openSheet({ title: `Heures supplémentaires, ${F.monthName(st.monthIndex)} ${st.year}`, body: hsBody(data, ahead()) }) } }) : null])]), fig("Reste imposable", progress.payDone ? F.euro(f.apres) : "–")]),
      h("div", { class: "row" }, end)]);
  }

  function readView(data, profile, photos, issues, progress) {
    const locked = A.locked(st.year);
    const byDay = {};
    issues.forEach((x) => { byDay[x.iso] = x; });
    const filled = Object.keys(data.days).length > 0;
    return [
      h("div", { class: "card finish read" }, [
        h("p", null, [h("b", { text: locked && !st.viewing ? `Année ${st.year} déclarée. ` : (data.done ? "Mois clôturé. " : "Consultation. ") }), h("span", { class: "muted", text: locked && !st.viewing ? "Une correction nécessite de rouvrir l'année." : (data.done ? "Pour corriger, rouvrir le mois." : "Aucune modification possible dans cette vue.") })]),
        h("div", { class: "row" }, [h("button", { type: "button", class: "btn", on: { click: () => A.print.month(st.year, st.monthIndex) } }, [R.icon("print"), "PDF du mois"]),
          locked ? (st.viewing ? null : btn("Voir la déclaration", () => A.openYear(st.year, "declare"))) : (data.done ? btn("Rouvrir le mois", reopen) : btn("Modifier ce mois", () => A.openMonth(st.year, st.monthIndex, "edit", "entry")))])
      ]),
      h("div", { class: "month-layout" }, [
        h("div", { class: "left" }, h("div", { class: "card ro-cal" }, filled ? R.buildCalendar({ monthIndex: st.monthIndex, cal: Compute.buildCalendar(st.year, st.monthIndex, data, profile, A.todayIso()) }, { onDay: A.openDay, issues: byDay, onWeek: () => {}, onSaturday: () => {} }) : h("p", { class: "muted", text: "Aucune saisie pour ce mois." }))),
        h("aside", { class: "side" }, [resultCard(data, progress, issues), hsCard(data, issues.length)])
      ]),
      h("div", { class: "card" }, [h("h3", { text: `Fiche de présence ${F.de(F.monthName(st.monthIndex))}` }),
        h("div", { class: "docs3" }, [["recto", "Fiche de présence, recto"], ["verso", "Fiche de présence, verso"]].map(([side, name]) => {
          const url = photos && photos[side];
          return h("figure", null, [h("figcaption", { text: name }),
            url ? h("button", { type: "button", class: "doc-img", "aria-label": `Voir en grand : ${name}`, on: { click: () => R.openPhoto(`${name}, ${F.monthName(st.monthIndex)} ${st.year}`, url) } }, h("img", { src: url, alt: "" }))
              : (locked || !photos ? h("p", { class: "muted", text: photos ? "Aucun document." : "Chargement…" }) : h("button", { type: "button", class: "drop is-miss", on: { click: () => A.photos.pick(st.year, st.monthIndex, side) } }, [R.icon("plusSquare"), h("b", { text: "Document manquant" }), h("span", { class: "small", text: "Ajouter le document" })]))]);
        }))])
    ];
  }

  function render(main) {
    const data = current();
    const profile = A.profile();
    const photos = A.photos.state(st.year, st.monthIndex);
    if (!photos) A.photos.ensure(st.year, st.monthIndex).then(A.render);
    if (A.locked(st.year) || data.done) st.mode = "read"; // clôturé = verrouillé
    const progress = Compute.monthProgress(data, profile, A.todayIso());
    const issues = A.locked(st.year) ? [] : Compute.monthIssues(data, profile, A.todayIso());
    if (st.mode === "edit") st.entry = { year: st.year, monthIndex: st.monthIndex };
    if (st.mode === "read") {
      R.append(main, [h("div", { class: "mhead" }, [st.from === "years" ? A.yearStrip() : null, monthHead(progress)]), readView(data, profile, photos, issues, progress)]);
      return;
    }
    // Une étape à la fois : la page tient à l'écran. En « Jour par jour », seuls l'en-tête
    // et le bandeau se redessinent pendant la frappe.
    const top = h("div", { class: "entry-top" }), bar = h("div");
    const draw = (d, p, iss) => {
      R.clear(top); R.clear(bar);
      R.append(top, [monthHead(p), A.monthSteps({ ok: stepsOk(d, p, iss, photos), f: figures(d), issues: iss, progress: p, ahead: ahead(), done: d.done }), A.rail(stepsOk(d, p, iss, photos), d.done)]); A.bump(bar, `m${st.year}-${st.monthIndex}`);
      bar.appendChild(finishBar(d, p, iss, photos));
    };
    const refresh = () => setTimeout(() => {
      const d = current(), iss = Compute.monthIssues(d, profile, A.todayIso());
      draw(d, Compute.monthProgress(d, profile, A.todayIso()), iss);
      const ub = document.getElementById("undo-btn"); if (ub) ub.replaceWith(undoBtn());
      const end = main.querySelector(".days-end");
      if (end) { R.clear(end); R.append(end, daysEnd(d, iss, (x) => { st.dayIso = x.iso; A.render(); }, U.daysInMonth(st.year, st.monthIndex))); }
    }, 0);
    draw(data, progress, issues);
    document.body.classList.toggle("is-wide", st.step === "days" && st.entryView === "grid" && st.half === 3);
    const part = { days: () => daysCard(data, profile, issues, photos, refresh), pay: () => payCard(data, photos, progress, refresh), sum: () => A.monthSummary({ data, f: figures(data), issues, progress, ahead: ahead(), hours: A.hsDays(data, ahead() ? "9999-12-31" : A.todayIso()).reduce((t, d) => t + d.r.dueMin, 0), fiche: ficheSheet, onDetail: () => R.openSheet({ title: `Abattement, ${F.monthName(st.monthIndex)} ${st.year}`, body: abattBody(data) }), onHours: () => R.openSheet({ title: `Heures supplémentaires, ${F.monthName(st.monthIndex)} ${st.year}`, body: hsBody(data, ahead()) }) }) }[st.step || "days"]();
    R.append(main, [h("h1", { class: "sr", text: "Saisie" }), top, part, bar]);
  }
  A.views.month = { render };
})();
