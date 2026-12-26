/* app/ctrl/home.js — Accueil : ce qu'il y a à faire, et rien d'autre. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const S = window.ABMAT.storage;
  const U = window.ABMAT.utils;
  const Compute = window.ABMAT.compute;
  const h = R.h;
  const F = R.fmt;
  const cap = (m) => F.cap(F.monthName(m));

  A.docsMissing = (y, m) => {
    const out = [];
    const r = S.fiches.has(y, m, "recto"), v = S.fiches.has(y, m, "verso");
    if (!r || !v) out.push(!r && !v ? "fiche de présence" : `${r ? "verso" : "recto"} de la fiche de présence`);
    return out;
  };
  A.started = (y, m) => !S.isBlankMonth(A.loadMonth(y, m));

  /** Mois passés, commencés et pas terminés (hors années déclarées), du plus ancien au plus récent. */
  const toFinish = A.toFinish = () => A.storedMonths().filter((x) => `${x.year}-${U.pad2(x.monthIndex + 1)}` < A.todayIso().slice(0, 7) && !A.locked(x.year) && A.started(x.year, x.monthIndex) && !A.loadMonth(x.year, x.monthIndex).done);

  function line(state, title, text, run) {
    return h("li", { class: state }, h("button", { type: "button", on: { click: run } }, [h("span", { class: "mk" + (state === "ok" ? " ok" : ""), "aria-hidden": "true", text: state === "ok" ? "✓" : "" }), h("span", null, [h("b", { text: title }), h("span", { text })])]));
  }

  function monthTask(x) {
    const data = A.loadMonth(x.year, x.monthIndex);
    const issues = Compute.monthIssues(data, A.profile(), A.todayIso());
    const p = Compute.monthProgress(data, A.profile(), A.todayIso());
    const days = data.verified && !issues.length;
    const go = (step, sheet) => () => { A.openMonth(x.year, x.monthIndex, "edit", "entry"); A.state.step = step; A.render(); if (sheet) A.ficheSheet(); };
    const rev = A.reviewed(x.year, x.monthIndex), weeks = A.weeks(x.year, x.monthIndex), wk = weeks.findIndex((w, k) => !rev.includes(k)), mid = !days && rev.length > 0 && wk >= 0;
    const fiche = S.fiches.has(x.year, x.monthIndex, "recto") && S.fiches.has(x.year, x.monthIndex, "verso");
    return h("section", { class: "task" }, [
      h("div", null, [h("h1", { text: `${cap(x.monthIndex)} ${x.year}` }),
        h("ul", { class: "checks" }, [
          days ? line("ok", "Présences", "validées", go("days")) : line("todo", "Présences", mid ? `${F.plural(rev.length, "semaine")} ${rev.length > 1 ? "relues" : "relue"} sur ${weeks.length}` : issues.length ? `${F.plural(issues.length, "jour")} à compléter` : "à valider", go("days")),
          fiche ? line("ok", "Fiche de présence", "ajoutée", go("days", true)) : line("todo", "Fiche de présence", "à ajouter", go("days", true)),
          p.payDone ? line("ok", "Salaire", "saisi", go("pay")) : line("todo", "Salaire", data.netImposable > 0 ? "indemnités à saisir" : "deux montants à saisir", go("pay"))
        ])]),
      h("button", { type: "button", class: "btn on-accent big-btn", text: mid ? `Reprendre : semaine ${A.weekSpan(weeks[wk])}` : `${days || p.payDone ? "Reprendre" : "Saisir"} ${F.monthName(x.monthIndex)}`, on: { click: go(days ? "pay" : "days") } })
    ]);
  }

  function todo(title, text, action, run) {
    return h("button", { type: "button", class: "todo-row", on: { click: run } }, [h("span", null, [h("b", { text: title }), h("span", { class: "muted", text })]), h("span", { class: "go", text: action })]);
  }

  function render(main) {
    const now = new Date();
    const list = toFinish();
    const y = list.length ? list[list.length - 1].year : A.yearToDeclare() || now.getFullYear();
    const recap = Compute.computeYearRecap(y);
    const done = recap.months.filter((r, m) => A.loadMonth(y, m).done).length;
    const hs = Compute.hsCompare(y);
    const ready = !list.length && A.yearToDeclare();
    const rows = [];
    list.slice(1, 4).forEach((x) => rows.push(todo(`${cap(x.monthIndex)} ${x.year}`, "Mois non clôturé", "Reprendre", () => A.openMonth(x.year, x.monthIndex, "edit", "entry"))));
    if (list.length > 4) rows.push(todo(`${list.length - 4} autres mois`, `Jusqu'à ${F.monthName(list[list.length - 1].monthIndex)} ${list[list.length - 1].year}`, "Voir", () => A.openYear(list[4].year, "months")));
    A.storedMonths().filter((x) => !A.locked(x.year) && A.loadMonth(x.year, x.monthIndex).done).forEach((x) => {
      const miss = A.docsMissing(x.year, x.monthIndex);
      if (miss.length) rows.push(todo(`${cap(x.monthIndex)} ${x.year}`, `Document manquant : ${miss.join(", ")}`, "Ajouter", () => A.openMonth(x.year, x.monthIndex, "read", "years")));
    });
    const main1 = list.length ? monthTask(list[0]) : (ready
      ? h("section", { class: "task" }, [h("div", null, [h("h1", { text: `Année ${ready} complète` }), h("p", { text: `12 mois clôturés. Les montants à reporter sur la déclaration ${ready + 1} sont disponibles.` })]), h("button", { type: "button", class: "btn on-accent big-btn", text: "Préparer la déclaration", on: { click: () => A.openYear(ready, "declare") } })])
      : h("section", { class: "task" }, h("div", null, [h("h1", { text: "Saisie à jour" }), h("p", { text: `Prochaine saisie : fin ${F.monthName(now.getMonth())}.` })])));

    R.append(main, [
      main1,
      h("div", { class: "home-cols" }, [
        h("div", { class: "card" }, [h("h2", { text: "Points à traiter" }), rows.length ? h("div", { class: "todo-list" }, rows) : h("p", { class: "muted", text: "Aucun point en attente." }),
          h("p", { class: "small muted", text: `${cap(now.getMonth())} est en cours, prérempli avec les horaires habituels.` }),
          h("div", null, h("button", { type: "button", class: "btn btn-quiet", text: `Ouvrir ${F.monthName(now.getMonth())}`, on: { click: () => A.openMonth(now.getFullYear(), now.getMonth(), "edit", "entry") } }))]),
        h("div", { class: "card" }, [h("h2", { text: done === 12 ? `Année ${y}` : `Année ${y}, en cours` }),
          h("div", { class: "bars12", role: "img", "aria-label": `${done} mois terminés sur 12` }, recap.months.map((r, m) => h("span", { class: A.loadMonth(y, m).done ? "on" : "" }))),
          h("p", { text: `${F.plural(done, "mois", "mois")} ${done > 1 ? "clôturés" : "clôturé"} sur 12` }),
          h("dl", { class: "kv num" }, [h("dt", { text: done < 12 && list.length ? "Abattement (provisoire)" : "Abattement" }), h("dd", { text: F.euro(recap.totals.abatt) }), h("dt", { text: "Heures sup." }), h("dd", { text: hs.calc ? F.dur(hs.calc) : "0 h" })]),
          h("div", null, h("button", { type: "button", class: "btn", text: "Voir la synthèse", on: { click: () => A.openYear(y, "months") } }))])
      ]),
      A.saveCard(),
      A.tour.invite(),
      false && h("button", { type: "button", class: "card savebar", on: { click: A.backup.openMenu } }, [R.icon("check"), h("span", null, [h("b", { text: "Sauvegarde" }), h("span", { class: "muted", text: A.backup.fresh() ? "La première se fera à la fermeture du logiciel." : "Dernière : aujourd'hui à 10h12. La prochaine se fera à la fermeture." })])])
    ]);
  }
  A.views.home = { render };
})();
