/* compute/balance.js — Heures sup. : calcul de l'outil et total de la crèche, mois par mois. */
(function () {
  "use strict";
  const Compute = window.ABMAT.compute;
  /** @returns {{rows:Array<{calc,creche,gap}>, calc, creche, pending}} gap = null tant que la crèche n'a rien donné */
  Compute.hsCompare = function hsCompare(year) {
    const A = window.ABMAT.app;
    const today = A.todayIso();
    const out = { rows: [], calc: 0, creche: 0, pending: 0 };
    for (let m = 0; m < 12; m++) {
      const data = A.loadMonth(year, m);
      const calc = A.hsDays(data, today).reduce((s, d) => s + d.r.dueMin, 0);
      const creche = data.hsCreche;
      out.calc += calc;
      out.creche += creche || 0;
      if (creche === null) out.pending += calc;
      out.rows.push({ calc, creche, gap: creche === null ? null : calc - creche, ok: data.hsOk });
    }
    return out;
  };
})();
