/* ============================================================================
   render/overtime-view.js — Heures supplémentaires expliquées
   ----------------------------------------------------------------------------
   - R.whyBox : explication d'une journée (phrases d'overtime.explainDay)
   - R.hsMonthCard : total du mois + détail jour par jour (repliable)
   ========================================================================== */

(function () {
  "use strict";

  const R = window.ABMAT && window.ABMAT.render;
  const O = window.ABMAT && window.ABMAT.overtime;

  if (!R || !R.fmt || !O) {
    throw new Error("render/format.js et overtime.js doivent être chargés avant render/overtime-view.js.");
  }
  const h = R.h;
  const F = R.fmt;

  /**
   * @param {Object} r - résultat d'O.computeDay
   * @param {(id:string)=>string} labelOf
   * @param {boolean} [provisional] - journée en cours (« Pour l'instant : »)
   */
  R.whyBox = function whyBox(r, labelOf, provisional) {
    const ex = O.explainDay(r, labelOf);
    return h("div", { class: "why" + (r.dueMin > 0 ? " is-hs" : "") }, [
      ex.lines.map((l) => h("span", { text: l })),
      h("span", { class: "verdict", text: (provisional ? "Pour l'instant : " : "") + ex.verdict })
    ]);
  };

  /**
   * @param {{monthName:string, dueMin:number, hsDays:number,
   *   days:Array<{iso:string, r:Object, labelOf:Function}>, invalidCount:number,
   *   open:boolean, onToggle:Function}} m
   */
  R.hsMonthCard = function hsMonthCard(m) {
    const rows = m.days.filter((d) => d.r.status === "invalid" || d.r.dueMin > 0).map((d) => {
      const ex = O.explainDay(d.r, d.labelOf);
      const due = d.r.status === "invalid" ? "à vérifier" : (d.r.dueMin ? `${F.dur(d.r.dueMin)} sup.` : "aucune");
      return h("div", { class: "hsday" }, [
        h("div", { class: "hd" }, [
          h("span", { text: F.cap(F.dateLong(d.iso)) }),
          h("span", { class: "v" + (d.r.dueMin || d.r.status === "invalid" ? " has" : ""), text: due })
        ]),
        ex.lines.map((l) => h("span", { class: "ln", text: l })),
        h("span", { class: "ln" }, h("b", { text: ex.verdict }))
      ]);
    });

    const details = h("details", { class: "hsd", open: m.open, on: { toggle: (e) => m.onToggle(e.target.open) } }, [
      h("summary", { text: "Voir les jours concernés" }),
      rows.length ? rows : h("p", { class: "small muted", text: "Aucun jour au-delà de 10 h." })
    ]);

    const gap = m.paid === null ? null : m.dueMin - m.paid;
    let cmp;
    if (gap === null) cmp = h("p", { class: "gap", text: "Recopiez les heures sup. payées (étape 2) pour comparer." });
    else if (gap === 0) cmp = h("p", { class: "gap is-ok", text: m.dueMin ? "Même total sur la fiche de paie." : "Aucune sur la fiche de paie non plus." });
    else cmp = h("p", { class: "gap is-warn" }, [h("b", { text: `Écart de ${F.dur(Math.abs(gap))}` }), ` : la fiche de paie ${m.paid ? `en compte ${F.dur(m.paid)}` : "n'en compte aucune"}. ${gap > 0 ? "À vérifier avec votre employeur : elles sont peut-être payées le mois suivant." : "Vérifiez les jours du mois."}`]);
    return h("div", { class: "card" }, [
      R.titleHint("h3", "Heures sup. comptées", `Au-delà de ${F.dur(window.ABMAT_CONFIG.overtime.dailyThresholdMinutes)} par jour, toute demi-heure commencée compte. Les réunions s'ajoutent.`),
      h("div", { class: "big num", text: m.dueMin ? F.dur(m.dueMin) : "0 h" }),
      cmp,
      m.invalidCount ? h("p", { class: "warn-line", text: `Provisoire : ${F.plural(m.invalidCount, "jour")} à compléter.` }) : null,
      details
    ]);
  };
})();
