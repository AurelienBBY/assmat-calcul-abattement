/* ============================================================================
   app/ctrl/profile.js — Onglet « Mon profil » : affichage
   ----------------------------------------------------------------------------
   Construit le modèle de chaque enfant (dates, horaires en vigueur, historique,
   formulaires ouverts). Les modifications vivent dans app/ctrl/profile-edit.js.
   ========================================================================== */

(function () {
  "use strict";

  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const S = window.ABMAT.storage;
  const U = window.ABMAT.utils;
  const Compute = window.ABMAT.compute;
  const F = R.fmt;
  const CFG = window.ABMAT_CONFIG;

  if (!A || !R.buildProfile) {
    throw new Error("app/ctrl/ctx.js et render/profile.js doivent être chargés avant app/ctrl/profile.js.");
  }

  // Formulaire ouvert : { id, kind: "sched" | "dates" } ou { kind: "add" }.
  A.profileEdit = null;

  A.weekIsBlank = (week) => Object.keys(week).every((d) => !week[d].in && !week[d].out);

  function dayBefore(iso) {
    const d = U.isoToDate(iso);
    d.setDate(d.getDate() - 1);
    return U.toIsoDate(d);
  }

  /** Premier lundi strictement après aujourd'hui (date d'effet proposée). */
  A.nextMonday = function nextMonday(todayIso) {
    const d = U.isoToDate(todayIso);
    do { d.setDate(d.getDate() + 1); } while (d.getDay() !== 1);
    return U.toIsoDate(d);
  };

  function datesText(c, todayIso) {
    if (c.from && c.to) return `du ${F.dateFr(c.from)} au ${F.dateFr(c.to)}`;
    if (c.from) return (c.from > todayIso ? "arrive le " : "depuis le ") + F.dateFr(c.from);
    if (c.to) return `jusqu'au ${F.dateFr(c.to)}`;
    return "";
  }

  function childModel(c, todayIso) {
    let ref = todayIso;
    if (c.from && c.from > todayIso) ref = c.from;
    if (c.to && c.to < todayIso) ref = c.to;
    const cur = Compute.periodAt(c, ref) || c.periods[0];
    const history = [];
    c.periods.forEach((p, i) => {
      if (p === cur || A.weekIsBlank(p.week)) return;
      const week = F.week(p.week) || "pas d'horaires";
      if (p.from && p.from > ref) { history.push({ next: true, text: `À partir du ${F.dateFr(p.from)} : ${week}` }); return; }
      const end = F.dateFr(dayBefore(c.periods[i + 1].from));
      history.push({ next: false, text: p.from ? `Du ${F.dateFr(p.from)} au ${end} : ${week}` : `Jusqu'au ${end} : ${week}` });
    });
    const edit = A.profileEdit && A.profileEdit.id === c.id ? A.profileEdit.kind : null;
    const hasTimes = c.periods.some((p) => !A.weekIsBlank(p.week));
    return {
      id: c.id,
      name: Compute.childLabel({ children: [c] }, c.id, null),
      dates: datesText(c, todayIso),
      gone: Boolean(c.to && c.to <= todayIso),
      majoFrom: c.majoFrom || null,
      mealsFrom: c.mealsFrom || null, majoTo: c.majoTo || null, mealsTo: c.mealsTo || null,
      current: A.weekIsBlank(cur.week) ? null : cur,
      history,
      editing: edit,
      schedForm: edit === "sched" ? {
        needsDate: hasTimes,
        from: (c.from && c.from > todayIso) ? c.from : A.nextMonday(todayIso),
        week: cur.week
      } : null,
      datesForm: edit === "dates" ? { name: c.name, from: c.from || "", to: c.to || "" } : null
    };
  }

  // 1er jour du mois à finir (ou du mois en cours) : jamais dans une année déclarée.
  const handlersFirstOpen = (todayIso) => { const x = A.toFinish()[0]; return x ? `${x.year}-${U.pad2(x.monthIndex + 1)}-01` : `${todayIso.slice(0, 7)}-01`; };

  function render(main) {
    const p = A.profile();
    const todayIso = A.todayIso();
    const year = U.isoToDate(todayIso).getFullYear();
    const children = p.children.map((c) => childModel(c, todayIso)).sort((a, b) => Number(a.gone) - Number(b.gone));
    const absYear = ui.absYear || Number(handlersFirstOpen(todayIso).slice(0, 4));
    if (A.profileEdit) ui.open.kids = true;
    R.append(main, R.h("h1", { class: "ptitle", text: "Paramètres" }));
    R.append(main, R.buildProfile({
      firstName: p.firstName, lastName: p.lastName, employer: p.employer, children, todayIso, oldOpen: ui.oldOpen,
      adding: Boolean(A.profileEdit && A.profileEdit.kind === "add"), backupCard: A.backup.buildProfileCard(),
      open: ui.open, absYear, absYears: A.storedYears().slice().sort(), absLocked: A.locked(absYear), rtt: A.absences.rtt(absYear), totals: A.absences.totals(absYear),
      absences: A.absences.view(absYear), smicChecked: ui.smicChecked, density: A.state.density, smics: CFG.smic_periodes.map(([from, smic, manual, fixed]) => ({ from, smic, manual: Boolean(manual), fixed: Boolean(fixed) })).map((x, i, l) => Object.assign(x, { frozen: A.storedYears().filter((y) => `${y}-12` >= x.from && (!l[i + 1] || `${y}-01` < l[i + 1].from)).map((y) => S.isYearDeclared(y)).reduce((t, x) => t === null ? x : t && x, null) || false })), zoom: ui.zoom, entryView: A.state.entryView
    }, Object.assign({
      firstOpenDay: () => handlersFirstOpen(todayIso),
      onSection: (k, v) => { ui.open[k] = v; },
      onAbsYear: (y) => { ui.absYear = y; A.render(); },
      onRtt: (patch) => {
        const r = Object.assign({}, A.absences.rtt(absYear), patch);
        if (r.from.slice(0, 4) !== String(absYear) || r.to.slice(0, 4) !== String(absYear) || r.to < r.from) { A.render(); R.toast(`Le début et la fin doivent être en ${absYear}, dans l'ordre.`); return; }
        A.absences.setRtt(absYear, patch); A.renderSoon();
      },
      onRttDays: (t) => { const n = Number(t.replace(",", ".")); if (!t || !(n >= 0 && n <= 60)) { A.render(); R.toast("Nombre de jours non valide. Exemple : 10"); return; } A.absences.setRtt(absYear, { days: n }); A.renderSoon(); },
      onOldToggle: (v) => { ui.oldOpen = v; },
      // Aperçu, puis confirmation ; sans réponse, retour à la taille précédente.
      onZoom: setZoom,
      onDensity: (v) => { A.state.density = v; A.render(); },
      onEntryView: (v) => { A.state.entryView = v; A.render(); },
      onSmic: (i, text) => {
        const r = U.parseMoneyFR(text);
        if (r.status !== "ok" || r.value < 5 || r.value > 50) { R.toast("Montant non compris. Exemple : 12,31"); A.render(); return; }
        if (r.value === CFG.smic_periodes[i][1]) return;
        smicChange(CFG.smic_periodes[i][0], () => { CFG.smic_periodes[i][1] = r.value; CFG.smic_periodes[i][3] = true; }, "SMIC corrigé.");
      },
      onSmicAuto: () => { ui.smicChecked = true; A.render(); R.toast("SMIC à jour : 12,51 € depuis décembre 2026. Simulation : l'Insee n'est pas interrogé dans cette maquette."); },
      onSmicAdd: (f) => {
        const r = U.parseMoneyFR(f.value);
        if (!f.from || f.from.slice(8) !== "01") { R.toast("Indiquez une date d'effet au 1er du mois."); return; }
        if (r.status !== "ok" || r.value < 5 || r.value > 50) { R.toast("Montant non valide. Exemple : 12,80"); return; }
        if (A.locked(Number(f.from.slice(0, 4)))) { R.toast(`${f.from.slice(0, 4)} est déclarée : aucun montant ne peut y être ajouté.`); return; }
        const ym = f.from.slice(0, 7), list = CFG.smic_periodes, same = list.find((x) => x[0] === ym);
        smicChange(ym, () => { if (same) { same[1] = r.value; same[3] = true; } else list.push([ym, r.value, "manuel"]); list.sort((a, b) => a[0].localeCompare(b[0])); }, `SMIC de ${F.euro(r.value)} enregistré à compter du ${F.dateFr(f.from)}.`);
      },
      onSmicRemove: (i) => smicChange(CFG.smic_periodes[i][0], () => { CFG.smic_periodes.splice(i, 1); }, "Montant supprimé."),
      onAbsenceAdd: () => A.absenceSheet(),
      onAbsenceRemove: (c) => {
        const snap = A.snapshot(Array.from(new Set(c.isos.map((x) => x.slice(0, 7)))).filter((k) => A.storedMonths().some((x) => `${x.year}-${U.pad2(x.monthIndex + 1)}` === k)).map((k) => [Number(k.slice(0, 4)), Number(k.slice(5)) - 1]));
        const n = A.absences.removeDays(c.isos);
        A.render();
        A.undoable(`${A.absences.label(c.type)} : ${F.plural(n, "jour")} supprimé${n > 1 ? "s" : ""}. Horaires habituels rétablis.${n < c.isos.length ? " Les mois clôturés ne changent pas." : ""}`, snap);
      }
    }, A.profileHandlers)));
  }
  /** Ouvre une partie des paramètres : "app", "kids" ou "me". */
  A.openSettings = (k) => { ui.open[k] = true; };
  const ui = { open: { app: false, kids: false, me: false }, absYear: null, smicChecked: false, zoom: "1", oldOpen: false };

  function setZoom(v) {
    if (v === ui.zoom) return;
    const before = ui.zoom;
    let kept = false, left = 30;
    const set = (z) => { ui.zoom = z; document.body.style.zoom = z; document.documentElement.style.setProperty("--z", z); A.render(); };
    set(v);
    const count = R.h("p", { class: "small muted", text: "" });
    const tell = () => { count.textContent = `Sans réponse, retour à la taille précédente dans ${left} s.`; };
    const timer = setInterval(() => { left--; tell(); if (left <= 0) R.closeSheet(); }, 1000);
    tell();
    R.openSheet({ title: "Conserver cette taille de texte ?", onClose: () => { clearInterval(timer); if (!kept) { set(before); R.toast("Taille précédente rétablie."); } }, body: [
      R.h("p", { text: "L'aperçu est appliqué à tout le logiciel." }), count,
      R.h("div", { class: "row" }, [R.h("button", { type: "button", class: "btn btn-primary", id: "zoom-keep", text: "Conserver", on: { click: () => { kept = true; R.closeSheet(); R.toast("Taille du texte enregistrée."); } } }),
        R.h("button", { type: "button", class: "btn", text: "Rétablir la taille précédente", on: { click: R.closeSheet } })])] });
  }

  /** Changer le SMIC recalcule aussi les mois clôturés concernés : on le dit avant. */
  function smicChange(ym, run, text) {
    const old = JSON.stringify(CFG.smic_periodes);
    setTimeout(() => A.guarded({ run, undo: () => { CFG.smic_periodes.splice(0, CFG.smic_periodes.length, ...JSON.parse(old)); }, text }), 0);
  }
  /** Question simple : une action, un renoncement. */
  A.confirm = (o) => {
    let done = false;
    R.openSheet({ title: o.title, onClose: () => { if (!done && o.no) o.no(); }, body: [R.h("p", { text: o.text }),
      R.h("div", { class: "row" }, [R.h("button", { type: "button", class: "btn btn-primary", id: "confirm-yes", text: o.yes, on: { click: () => { done = true; R.closeSheet(); o.run(); } } }), R.h("button", { type: "button", class: "btn", text: "Annuler", on: { click: R.closeSheet } })])] });
  };

  /** Fenêtre « Absence » : l'assistante maternelle ou un enfant, un jour ou une période. */
  A.absenceSheet = function absenceSheet(from) {
    const h = R.h, AB = A.absences;
    const kids = Array.from(new Set(A.profile().children.filter((c) => !c.to || c.to >= A.todayIso()).map((c) => c.id))).map((id) => [id, Compute.childLabel(A.profile(), id, null)]);
    const fill = (sel, list) => { R.clear(sel); list.forEach(([v, l]) => sel.appendChild(h("option", { value: v, text: l }))); };
    const who = h("select", { id: "ab-who" }), type = h("select", { id: "ab-type" });
    fill(who, [["", "Assistante maternelle"]].concat(kids));
    const types = () => fill(type, who.value ? [["malade", "Malade (EM)"], ["conges", "En congé (EC)"], ["autre", "Autre"]] : AB.TYPES.filter(([v]) => v !== "rtt" || A.storedYears().some((y) => AB.rtt(y).on)).map(([v, l, c]) => [v, `${l} (${c})`]));
    types(); who.addEventListener("change", types);
    const a = h("input", { type: "date", id: "ab-from", value: from || "" }), b = h("input", { type: "date", id: "ab-to", value: "" });
    const err = h("p", { class: "warn-txt", role: "alert", id: "ab-err" });
    const say = (t, el) => { err.textContent = t; if (el) el.focus(); };
    const field = (id, label, el) => h("div", { class: "field" }, [h("label", { htmlFor: id, text: label }), el]);
    const save = () => {
      const first = a.value, last = b.value || first;
      if (!first) { say("Indiquer le jour de l'absence.", a); return; }
      if (last < first) { say("Le dernier jour doit être après le premier.", b); return; }
      const isos = AB.weekdays(first, last);
      if (!isos.length) { say("Ces dates ne contiennent aucun jour de travail (week-end ou jour férié).", a); return; }
      const shut = isos.find(AB.closed);
      if (shut) { const [y, m] = A.monthOf(shut); say(`${F.cap(F.monthName(m))} ${y} est ${A.locked(y) ? "dans une année déclarée" : "clôturé"}. Le rouvrir avant d'y ajouter une absence.`); return; }
      const months = Array.from(new Set(isos.map((x) => x.slice(0, 7)))).filter((k) => A.storedMonths().some((x) => `${x.year}-${U.pad2(x.monthIndex + 1)}` === k)).map((k) => [Number(k.slice(0, 4)), Number(k.slice(5)) - 1]);
      const snap = A.snapshot(months);
      if (who.value) {
        let n = 0;
        months.forEach(([y, m]) => {
          const data = A.loadMonth(y, m);
          isos.forEach((iso) => { const d = data.days[iso], p = d && !d.off && d.children[who.value]; if (!p) return; A.kept.set(iso, who.value, p.slots); Object.assign(p, { absent: true, motif: type.value, slots: [] }); n++; });
          data.verified = false; A.saveMonth(data);
        });
        const name = kids.find((k) => k[0] === who.value)[1];
        if (!n) { say(`${name} n'est pas accueilli à ces dates, ou le mois n'est pas encore rempli.`); A.restore(snap); return; }
        R.closeSheet(); A.render(); A.undoable(`${name} : absence enregistrée, ${F.plural(n, "jour")}.`, snap);
        return;
      }
      if (isos.some(AB.isOff)) { say("Une absence est déjà enregistrée à ces dates."); return; }
      if (type.value === "rtt" && !isos.every(AB.rttOn)) { const q = AB.rtt(first.slice(0, 4)); say(q.on ? `RTT utilisables du ${F.dateFr(q.from)} au ${F.dateFr(q.to)} uniquement.` : `Aucun droit à RTT enregistré pour ${first.slice(0, 4)}.`); return; }
      const t = type.value, r = AB.add({ type: t, from: first, to: last });
      R.closeSheet(); A.render();
      A.undoable(`${AB.label(t)} : ${F.plural(isos.length, "jour")} enregistré${isos.length > 1 ? "s" : ""}.${r.n < isos.length ? " Appliqué à l'ouverture du mois." : ""}`, snap);
    };
    R.openSheet({ title: "Ajouter une absence", body: [h("div", { class: "fields two-f" }, [field("ab-who", "Qui est absent ?", who), field("ab-type", "Motif", type)]),
      h("div", { class: "fields two-f" }, [field("ab-from", "Jour, ou premier jour", a), field("ab-to", "Dernier jour (si plusieurs)", b)]), err,
      h("p", { class: "small muted", text: "Absence de l'assistante maternelle : aucun accueil ces jours-là. Week-ends et jours fériés sont ignorés." }),
      h("div", { class: "row" }, [h("button", { type: "button", class: "btn btn-primary", text: "Enregistrer", on: { click: save } }), h("button", { type: "button", class: "btn btn-quiet", text: "Annuler", on: { click: R.closeSheet } })])] });
  };

  // --- Effacer une année (RGPD : ne garder que le nécessaire) --------------------

  function erase(y) {
    S.eraseYear(y);
    R.closeSheet();
    S.fiches.eraseYear(y).then(() => {
      A.photos.forget(y);
      R.toast(`${y} est supprimée de cet ordinateur.`);
    }, (e) => R.toast(`${y} est supprimée, sauf les photos des fiches : ${e.message}`));
  }

  A.eraseYearSheet = function eraseYearSheet() {
    const h = R.h;
    const years = A.storedYears();
    const sheet = R.openSheet({ title: "Supprimer une année", onClose: A.render, body: [] });
    const list = () => sheet.setBody([
      h("p", { class: "small muted", text: "Conserver chaque année au moins 3 ans après la déclaration, en cas de contrôle." }),
      years.length ? h("div", { class: "row" }, years.map((y) => h("button", { type: "button", class: "btn", text: `Supprimer ${y}…`, on: { click: () => confirm(y) } })))
        : h("p", { text: "Aucune année enregistrée sur cet ordinateur." })
    ]);
    const confirm = (y) => sheet.setBody([
      h("p", null, h("b", { text: `Supprimer définitivement ${y} de cet ordinateur ?` })),
      h("p", { class: "small", text: "Les jours, les montants, les photos des fiches de présence et les réglages de cette année seront supprimés. Les copies déjà faites ne changent pas." }),
      h("div", { class: "row" }, [
        h("button", { type: "button", class: "btn btn-primary", text: `Supprimer ${y}`, on: { click: () => erase(y) } }),
        h("button", { type: "button", class: "btn", text: "Annuler", on: { click: list } })
      ])
    ]);
    list();
  };

  A.textSizeSheet = () => R.openSheet({ title: "Affichage", body: [R.h("b", { text: "Taille du texte" }), R.h("div", { class: "row" }, [["1", "Normale"], ["1.12", "Grande"], ["1.25", "Très grande"]].map(([v, t]) => R.h("button", { type: "button", class: "btn" + (ui.zoom === v ? " btn-primary" : ""), style: `font-size:${17 * Number(v)}px`, text: t, on: { click: () => { R.closeSheet(); setZoom(v); } } }))), A.motionSeg()] });
  /** Initialisation : taille appliquée tout de suite, sans confirmation (les trois choix restent sous les yeux). */
  A.quickZoom = (z) => { ui.zoom = z; document.body.style.zoom = z; document.documentElement.style.setProperty("--z", z); A.render(); };
  A.zoom = () => Number(ui.zoom);
  A.views.settings = { render };
})();
