/* Maquette : une famille d'accueil inventée, 2025 déclarée, 2026 presque finie. */
(function () {
  "use strict";
  const S = window.ABMAT.storage;
  const Compute = window.ABMAT.compute;
  const O = window.ABMAT.overtime;
  const U = window.ABMAT.utils;
  const week = (a, b, off) => { const w = {}; for (let d = 1; d <= 5; d++) w[d] = d === off ? { in: "", out: "" } : { in: a, out: b }; return w; };
  const profile = { version: 2, firstName: "Sylvie", lastName: "Martin", employer: "CCAS", children: [
    { id: "c1", name: "Léa", from: "2025-01-06", to: null, periods: [{ from: null, week: week("08:00", "17:30", 3) }] },
    { id: "c2", name: "Tom", from: "2025-09-01", to: null, periods: [{ from: null, week: week("08:30", "16:30") }] },
    { id: "c3", name: "Inès", from: "2025-01-06", to: "2026-07-10", periods: [{ from: null, week: week("09:00", "16:00") }] }
  ] };
  S.saveProfile(profile);
  window.ABMAT.app.absences.seed([{ type: "conges", from: "2025-08-04", to: "2025-08-22" }, { type: "conges", from: "2026-08-03", to: "2026-08-21" }, { type: "maladie", from: "2026-02-10", to: "2026-02-12" }, { type: "conges", from: "2026-12-28", to: "2026-12-31" }, { type: "rtt", from: "2026-05-15", to: "2026-05-15" }, { type: "rtt", from: "2026-11-02", to: "2026-11-02" }]);
  window.ABMAT.app.absences.setRtt(2026, { on: true, days: 10 });
  [2025, 2026, 2027].forEach((y) => S.saveYearSettings({ year: y, smic: null, relais: true }));

  const relais = (d, id, name, a, b) => { d.children[id] = { relais: true, name, absent: false, motif: "", slots: [{ in: a, out: b }], punched: false }; };
  const truth = {};
  window.DEMO.missing = new Set(["2026-09:verso", "2026-12:recto", "2026-12:verso"]);
  const key = (y, m) => `${y}-${U.pad2(m + 1)}`;
  function month(y, m) {
    const data = S.blankMonthData(y, m);
    data.days = Compute.buildMonthDaysFromProfile(y, m, profile);
    const isos = Object.keys(data.days).sort();
    const open = isos.filter((iso) => !data.days[iso].off);
    const pick = open[(m * 5 + 4) % open.length];
    if (!data.days[pick].off && data.days[pick].children.c1) data.days[pick].children.c1 = { absent: true, motif: "malade", slots: [], punched: false };
    const long = open[(m * 3 + 9) % open.length];
    if (m % 2 && data.days[long].children.c1 && data.days[long].children.c1.slots.length) data.days[long].children.c1.slots = [{ in: "07:20", out: "17:45" }];
    data.netImposable = 1790 + ((m * 37 + y) % 11) * 12.3;
    data.netImposable = U.round2(data.netImposable);
    data.irf = U.round2(isos.filter((iso) => !data.days[iso].off).length * 9.5);
    if (y === 2026 && m === 9) { data.days["2026-10-13"].children.c1.slots = [{ in: "07:15", out: "18:00" }]; data.days["2026-10-20"].children.c1.slots = [{ in: "08:00", out: "18:20" }]; }
    data.hsCreche = O.computeMonth(data.days).dueMin;
    if (y === 2026 && m === 9) data.hsCreche = 60; // la crèche a compté 30 min de moins
    data.verified = data.done = true;
    return data;
  }
  for (let y = 2025; y <= 2026; y++) for (let m = 0; m < 12; m++) {
    if (y === 2026 && m === 11) continue;
    const d = month(y, m);
    truth[key(y, m)] = JSON.parse(JSON.stringify(d));
    S.saveMonth(S.monthKey(y, m), d);
  }
  S.setYearDeclared(2025, true);

  // Décembre 2026 : ce que dit la fiche papier, puis ce qui est saisi (un départ et un jour manquent).
  const dec = S.blankMonthData(2026, 11);
  dec.days = Compute.buildMonthDaysFromProfile(2026, 11, profile);
  ["28", "29", "30", "31"].forEach((d) => { dec.days[`2026-12-${d}`] = { off: true, children: {}, meetings: [] }; });
  ["14", "15", "16", "17"].forEach((d) => relais(dec.days[`2026-12-${d}`], "r1", "Nino", "09:00", "17:00"));
  dec.days["2026-12-03"].children.c1 = { absent: true, motif: "malade", slots: [], punched: false };
  dec.days["2026-12-10"].children.c1.slots = [{ in: "07:15", out: "18:00" }];
  dec.days["2026-12-15"].meetings = [{ in: "19:00", out: "20:30" }];
  truth[key(2026, 11)] = JSON.parse(JSON.stringify(dec));
  dec.days["2026-12-09"].children.c2.slots = [{ in: "08:30", out: "" }];
  delete dec.days["2026-12-18"];
  Object.assign(truth[key(2026, 11)], { netImposable: 1850.4, irf: 199.5});
  S.saveMonth(S.monthKey(2026, 11), dec);

  // Janvier 2027 : prérempli, pas encore vérifié.
  const jan = S.blankMonthData(2027, 0);
  jan.days = Compute.buildMonthDaysFromProfile(2027, 0, profile);
  S.saveMonth(S.monthKey(2027, 0), jan);

  window.DEMO.truth = truth;
})();
