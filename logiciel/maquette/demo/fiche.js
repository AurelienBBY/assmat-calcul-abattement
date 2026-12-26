/* Maquette : dessine une fiche de présence « remplie à la main » (canvas → image). */
(function () {
  "use strict";
  const G = window.ABMAT_CONFIG.attendanceSheet;
  const F = window.ABMAT.render.fmt;
  const Compute = window.ABMAT.compute;
  window.DEMO.drawFiche = (key) => new Promise((resolve) => {
    const [ym, side] = key.split(":");
    const data = window.DEMO.truth[ym];
    if (!data) { resolve(null); return; }
    const W = 1700, H = 1000;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d");
    x.fillStyle = "#faf8f2"; x.fillRect(0, 0, W, H);
    const y0 = H * G.tableTop, n = G.columns[side], X0 = W * G.daysLeft, cw = W * (G.daysRight - G.daysLeft) / n;
    const from = side === "recto" ? 1 : 16;
    const last = new Date(data.year, data.monthIndex + 1, 0).getDate();
    const names = {};
    Object.values(data.days).forEach((d) => Object.keys(d.children).forEach((id) => { names[id] = Compute.childLabel(window.ABMAT.storage.loadProfile(), id, d.children[id]); }));
    const ids = Object.keys(names).sort(Compute.compareChildIds);
    const rh = 88, head = 100;
    x.strokeStyle = "#6b6b6b"; x.lineWidth = 2; x.textAlign = "center"; x.textBaseline = "middle";
    const line = (a, b, d, e) => { x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); };
    const bottom = y0 + head + ids.length * rh * 2 + rh;
    const left = W * 0.03;
    x.fillStyle = "#ecebe6"; x.fillRect(left, y0, X0 + n * cw - left, head);
    x.fillStyle = "#222"; x.font = "600 26px sans-serif"; x.textAlign = "left";
    x.fillText(`${F.cap(F.monthName(data.monthIndex))} ${data.year}`, left + 14, y0 + head / 2);
    x.textAlign = "center";
    for (let i = 0; i < n; i++) {
      const d = from + i, cx = X0 + i * cw + cw / 2;
      if (d > last) continue;
      const dow = new Date(data.year, data.monthIndex, d).getDay();
      if (dow === 0 || dow === 6) { x.fillStyle = "#e2e0da"; x.fillRect(X0 + i * cw, y0 + head, cw, bottom - y0 - head); }
      x.fillStyle = "#444"; x.font = "22px sans-serif"; x.fillText(F.DAYS[dow].slice(0, 2), cx, y0 + 32);
      x.fillStyle = "#111"; x.font = "700 30px sans-serif"; x.fillText(String(d), cx, y0 + 68);
      const day = data.days[`${data.year}-${String(data.monthIndex + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`];
      if (!day || day.off) continue;
      x.fillStyle = "#1c3f94"; x.font = "italic 25px 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive";
      const hand = (t, yy, k) => { x.save(); x.translate(cx, yy); x.rotate((((d * 7 + k * 3) % 5) - 2) * 0.02); x.fillText(t, 0, 0); x.restore(); };
      ids.forEach((id, r) => {
        const p = day.children[id];
        if (!p) return;
        const top = y0 + head + r * rh * 2;
        if (p.absent) { hand("abs.", top + rh, r); return; }
        hand(F.time(p.slots[0].in), top + rh / 2, r);
        hand(F.time(p.slots[0].out), top + rh * 1.5, r + 1);
      });
      if (day.meetings.length) { x.font = "italic 19px 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive"; hand(F.time(day.meetings[0].in), bottom - rh * 0.68, 1); hand(F.time(day.meetings[0].out), bottom - rh * 0.3, 2); }
    }
    x.textAlign = "left";
    ids.forEach((id, r) => {
      const top = y0 + head + r * rh * 2;
      x.fillStyle = "#111"; x.font = "600 26px sans-serif"; x.fillText(names[id], left + 14, top + rh);
      x.font = "20px sans-serif"; x.fillText("Arrivée", X0 - 88, top + rh / 2); x.fillText("Départ", X0 - 88, top + rh * 1.5);
      line(X0 - 100, top + rh, X0 + n * cw, top + rh);
    });
    x.fillStyle = "#111"; x.font = "600 24px sans-serif"; x.fillText("Réunion", left + 14, bottom - rh / 2);
    for (let r = 0; r <= ids.length; r++) line(left, y0 + head + r * rh * 2, X0 + n * cw, y0 + head + r * rh * 2);
    line(left, y0, X0 + n * cw, y0); line(left, bottom, X0 + n * cw, bottom); line(left, y0, left, bottom); line(X0 - 100, y0 + head, X0 - 100, bottom);
    for (let i = 0; i <= n; i++) line(X0 + i * cw, y0, X0 + i * cw, bottom);
    x.fillStyle = "#777"; x.font = "20px sans-serif"; x.fillText(`Fiche fictive, ${side}`, left, bottom + 40);
    c.toBlob(resolve, "image/png");
  });
})();
