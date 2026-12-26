/* Maquette : dessine une fiche de paie fictive et simplifiée. */
(function () {
  "use strict";
  const F = window.ABMAT.render.fmt;
  window.DEMO.drawPaie = (key) => new Promise((resolve) => {
    const d = window.DEMO.truth[key.slice(0, 7)];
    const c = document.createElement("canvas");
    c.width = 1100; c.height = 900;
    const x = c.getContext("2d");
    const t = (s, a, b, font, align) => { x.font = font || "26px sans-serif"; x.textAlign = align || "left"; x.fillText(s, a, b); };
    x.fillStyle = "#fff"; x.fillRect(0, 0, 1100, 900);
    x.fillStyle = "#e9e9ee"; x.fillRect(60, 60, 980, 90);
    x.fillStyle = "#222";
    t("Bulletin de paie (document fictif)", 85, 116, "700 32px sans-serif");
    t("Employeur : CCAS", 60, 210); t("Salariée : Sylvie Martin", 60, 250);
    t(`${F.cap(F.monthName(d.monthIndex))} ${d.year}`, 1040, 210, "600 28px sans-serif", "right");
    const rows = [["Salaire et accueil", "", ""], ["Congés payés", "", "…"], ["Indemnités d'entretien et de repas", "", F.euro(d.irf)], ["Cotisations", "", "…"], ["Net imposable", "", F.euro(d.netImposable)]];
    x.strokeStyle = "#999"; x.lineWidth = 2;
    rows.forEach((r, i) => {
      const y = 350 + i * 80, bold = i === 2 || i === 4;
      if (bold) { x.fillStyle = "#f4f1fa"; x.fillRect(60, y - 50, 980, 80); x.fillStyle = "#222"; }
      t(r[0], 80, y, `${bold ? "700 " : ""}27px sans-serif`); t(r[1], 740, y, "700 27px sans-serif", "right"); t(r[2], 1020, y, "700 27px sans-serif", "right");
      x.beginPath(); x.moveTo(60, y + 30); x.lineTo(1040, y + 30); x.stroke();
    });
    c.toBlob(resolve, "image/png");
  });
})();
