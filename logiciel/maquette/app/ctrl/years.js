/* app/ctrl/years.js — Mes années : année › mois › jour, déclaration, fiches. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const S = window.ABMAT.storage;
  const Compute = window.ABMAT.compute;
  const h = R.h;
  const U = window.ABMAT.utils;
  const F = R.fmt;
  const st = A.state;
  const eur = (v) => `${Math.round(v).toLocaleString("fr-FR")} €`;
  const hrs = (n) => (n ? F.dur(n) : "–");
  const M12 = Array.from({ length: 12 }, (_, m) => m);

  const years = () => A.storedYears().filter((y) => M12.some((m) => A.started(y, m)));
  const doneOf = (y) => M12.filter((m) => A.loadMonth(y, m).done).length;
  const running = (y, m) => `${y}-${String(m + 1).padStart(2, "0")}` >= A.todayIso().slice(0, 7);
  /** Année passée la plus ancienne qui n'est pas déclarée. */
  A.yearToDeclare = () => years().find((y) => y < Number(A.todayIso().slice(0, 4)) && !S.isYearDeclared(y) && doneOf(y) === 12) || null;
  A.openYear = (y, view) => A.go("years", { selYear: y, yearView: view });
  const stateOf = (y) => (S.isYearDeclared(y) ? ["done", "Déclarée"] : (doneOf(y) === 12 ? ["pay", "À déclarer"] : ["empty", "En cours"]));

  function yearCards(sel) {
    return h("div", { class: "ycards", role: "group", "aria-label": "Année" }, years().slice().reverse().map((y) => {
      const t = Compute.computeYearRecap(y).totals, s = stateOf(y);
      return h("button", { type: "button", class: "ycard", "aria-pressed": String(y === sel), on: { click: () => { st.selYear = y; A.render(); } } }, [
        h("span", { class: "yt" }, [h("b", { text: String(y) }), h("span", { class: "chip " + s[0], text: s[1] })]),
        h("span", { class: "num", text: `${doneOf(y)} mois clôturés sur 12` }), h("span", { class: "num", text: doneOf(y) ? `Abattement${doneOf(y) < 12 ? " provisoire" : ""} : ${eur(t.abatt).replace(/\s/g, "\u00a0")}` : "Aucun montant pour l'instant" })]);
    }));
  }

  function months(y) {
    const rec = Compute.computeYearRecap(y), hs = Compute.hsCompare(y);
    const rows = rec.months.map((r, m) => {
      const data = A.loadMonth(y, m), name = F.cap(F.monthName(m)), c = hs.rows[m];
      if (!A.started(y, m)) return h("tr", { class: "nil" }, [h("th", { scope: "row", text: name }), h("td", { colSpan: rec.totals.meals ? 8 : 7, class: "muted", text: "Aucune saisie" })]);
      const status = Compute.monthProgress(data, A.profile(), A.todayIso()).status;
      const nDays = Object.values(data.days).filter((d) => !d.off && Object.values(d.children).some((k) => !k.absent)).length;
      const open = () => A.openMonth(y, m, "read", "years");
      return h("tr", { class: "clic", on: { click: open } }, [
        h("th", { scope: "row" }, h("button", { type: "button", class: "lnk", text: name, on: { click: (e) => { e.stopPropagation(); open(); } } })),
        h("td", null, h("span", { class: "chip " + (running(y, m) ? "empty" : status), text: running(y, m) ? "En cours" : R.STATUS_LABELS[status] })),
        h("td", { class: "r", text: String(nDays) }), h("td", { class: "small", text: A.absences.summary(data) || "–" }), h("td", { class: "r", text: r.net ? F.euro(r.net) : "–" }), h("td", { class: "r", text: r.irf ? F.euro(r.irf) : "–" }), rec.totals.meals ? h("td", { class: "r", text: r.meals ? F.euro(r.meals) : "–" }) : null, h("td", { class: "r", text: F.euro(r.abatt) }),
        h("td", { class: "r", text: hrs(c.calc) })
      ]);
    });
    return h("div", { class: "card" }, [
      h("div", { class: "cardhead" }, [h("p", { class: "muted", text: "Sélectionner un mois pour afficher le détail." }), h("button", { type: "button", class: "btn", on: { click: () => A.print.year(y) } }, [R.icon("print"), "PDF de l'année"])]),
      h("div", { class: "g-wrap" }, h("table", { class: "tpl rtable num" }, [
        h("thead", null, h("tr", null, [["Mois"], ["État"], ["Jours d'accueil", 1], ["Absences"], ["Net imposable", 1], ["Indemnités", 1], rec.totals.meals ? ["Repas", 1] : null, ["Abattement", 1], ["Heures sup.", 1]].filter(Boolean).map(([t, r]) => h("th", { scope: "col", class: r ? "r" : "", text: t })))),
        h("tbody", null, rows),
        h("tfoot", null, h("tr", null, [h("th", { scope: "row", colSpan: 4, text: `Total ${y}` }), h("td", { class: "r", text: F.euro(rec.totals.net) }), h("td", { class: "r", text: F.euro(rec.totals.irf) }), rec.totals.meals ? h("td", { class: "r", text: F.euro(rec.totals.meals) }) : null, h("td", { class: "r", text: F.euro(rec.totals.abatt) }), h("td", { class: "r", text: hrs(hs.calc) })]))
      ]))]);
  }

  function declare(y) {
    const rec = Compute.computeYearRecap(y), P = R.declareParts, profile = A.profile();
    let t = rec.totals;
    if (doneOf(y) < 12 && !S.isYearDeclared(y)) { // provisoire : seulement les mois clôturés
      const l = rec.months.filter((r) => A.loadMonth(y, r.monthIndex).done), sum = (k) => U.round2(l.reduce((a, r) => a + r[k], 0));
      t = Object.assign({}, t, { net: sum("net"), irf: sum("irf"), percu: sum("percu"), abatt: sum("abatt"), imposable: Math.max(0, U.round2(sum("percu") - sum("abatt"))) });
    }
    const m = { year: y, imposable: t.imposable, percu: t.percu, abatt: t.abatt, net: t.net, meals: t.meals, irf: t.irf, dec: t.declare, doneCount: doneOf(y), locked: S.isYearDeclared(y), viewing: Boolean(st.viewing),
      tiles: M12.map((k) => ({ monthIndex: k, status: Compute.monthProgress(A.loadMonth(y, k), profile, A.todayIso()).status })) };
    const hd = {
      onMonth: (k) => A.openMonth(y, k, "edit", "entry"),
      onDeclared: (on) => {
        if (!on) { A.confirm({ title: `Rouvrir l'année ${y} ?`, text: "Les montants déclarés redeviennent modifiables. Toute correction devra aussi être faite sur impots.gouv.fr.", yes: "Rouvrir l'année", run: () => { S.setYearDeclared(y, false); A.render(); R.toast(`${y} est rouverte.`); } }); return; }
        S.setYearDeclared(y, on); A.render(); window.scrollTo(0, 0);
        R.toast(on ? `${y} est déclarée et verrouillée.` : `${y} est rouverte. Toute modification implique de corriger la déclaration sur impots.gouv.fr.`, on ? [{ label: "Annuler", run: () => { S.setYearDeclared(y, false); A.render(); } }] : []);
      }
    };
    return [m.locked && !m.viewing ? P.lockedCard(m, hd) : (m.doneCount === 12 ? A.declareCard2(m, hd) : P.progressCard(m, hd)),
      (m.doneCount > 0 && m.doneCount < 12) || m.locked ? P.compareCard(m) : null];
  }

  function docs(y) {
    const cell = (m, side) => {
      if (!A.started(y, m)) return h("td", { class: "muted", text: "" });
      const has = S.fiches.has(y, m, side);
      const name = `${{ recto: "Recto", verso: "Verso" }[side]}, ${F.monthName(m)} ${y}`;
      if (has) return h("td", null, h("button", { type: "button", class: "lnk ok-txt", "aria-label": `Voir : ${name}`, text: "Voir", on: { click: () => A.photos.ensure(y, m).then(() => { const p = A.photos.state(y, m); if (p && p[side]) R.openPhoto(name, p[side]); }) } }));
      if (running(y, m)) return h("td", { class: "muted", text: "À venir" });
      return h("td", null, A.locked(y) ? h("span", { class: "muted", text: "Manque" }) : h("button", { type: "button", class: "lnk warn-txt", "aria-label": `Ajouter : ${name}`, text: "Ajouter", on: { click: () => A.photos.pick(y, m, side) } }));
    };
    return [A.dossierCard(y), h("div", { class: "card" }, [h("h2", { text: "Fiches de présence" }),
      h("div", { class: "cardhead" }, [h("p", { class: "muted", text: "À conserver au moins 3 ans après la déclaration." })]),
      h("div", { class: "g-wrap" }, h("table", { class: "tpl rtable docs" }, [h("thead", null, h("tr", null, ["Mois", "Recto", "Verso"].map((t) => h("th", { scope: "col", text: t })))),
        h("tbody", null, M12.map((m) => h("tr", { class: A.started(y, m) ? "" : "nil" }, [h("th", { scope: "row", text: F.cap(F.monthName(m)) }), cell(m, "recto"), cell(m, "verso")])))]))])];
  }

  /** Sur téléphone, chaque ligne devient une fiche : la cellule porte le nom de sa colonne. */
  function label(root) {
    root.querySelectorAll(".rtable").forEach((t) => {
      const heads = Array.from(t.tHead.rows[0].cells).map((c) => c.textContent);
      t.querySelectorAll("tbody tr, tfoot tr").forEach((tr) => { let i = 0; Array.from(tr.cells).forEach((c) => { if (c.tagName === "TD" && c.colSpan === 1) c.dataset.l = heads[i]; i += c.colSpan; }); });
    });
  }
  A.views.years = { render(main) {
    const list = years();
    if (!list.includes(st.selYear)) st.selYear = A.yearToDeclare() || (A.toFinish()[0] || {}).year || list[list.length - 1];
    const y = st.selYear;
    const tab = (v, t) => h("button", { type: "button", "aria-pressed": String(st.yearView === v), text: t, on: { click: () => { st.yearView = v; A.render(); } } });
    R.append(main, [h("h1", { class: "ptitle", text: "Années" }), yearCards(y),
      h("div", { class: "seg strong wide", role: "group", "aria-label": `Que voir en ${y}` }, [tab("months", "Synthèse mensuelle"), tab("declare", "Déclaration"), tab("docs", "Justificatifs")]),
      st.yearView === "declare" ? declare(y) : (st.yearView === "docs" ? docs(y) : months(y))]);
    label(main);
  } };
})();
