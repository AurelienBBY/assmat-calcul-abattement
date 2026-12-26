/* app.js — Démarrage : relie les onglets, l'aide, la sauvegarde, et ouvre le mois à finir. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const U = window.ABMAT.utils;

  U.forceFrenchLocale();
  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => (b.dataset.tab === "month" ? A.openEntry() : A.go(b.dataset.tab))));
  document.getElementById("backup-pill").addEventListener("click", A.backup.openMenu); A.motionInit();
  document.getElementById("help-btn").addEventListener("click", A.openHelp);
  document.getElementById("size-btn").addEventListener("click", A.textSizeSheet);
  document.getElementById("demo-first").addEventListener("click", A.setup.start);
  document.getElementById("demo-open").addEventListener("click", A.openAbbmat);
  document.getElementById("demo-reset").addEventListener("click", () => location.reload());
  A.tour.init();
  A.go("home");
})();
