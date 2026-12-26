/* app/ctrl/closures.js — Absences de l'assistante maternelle (A.absences) : congés, arrêt
   maladie, formation, RTT. La crèche fermée = congés. Une période se saisit une fois ; ses jours
   sont « non travaillés » dans les mois déjà remplis (non clôturés) et à venir.
   Branche aussi l'abattement majoré et les repas sur le profil. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const U = window.ABMAT.utils;
  const Compute = window.ABMAT.compute;
  const KEY = "abmat:absences", DAYS = "abmat:absences-jours";
  const read = (k, d) => JSON.parse(localStorage.getItem(k) || d);
  const list = () => read(KEY, "[]");
  const save = (l) => localStorage.setItem(KEY, JSON.stringify(l.sort((a, b) => b.from.localeCompare(a.from))));
  const TYPES = [["conges", "Congés", "CA"], ["maladie", "Arrêt maladie", "AM"], ["formation", "Formation", "FO"], ["rtt", "RTT", "RTT"], ["autre", "Autre absence", "AU"]];
  const label = (t) => (TYPES.find((x) => x[0] === t) || TYPES[TYPES.length - 1])[1];
  const short = (t) => (TYPES.find((x) => x[0] === t) || TYPES[TYPES.length - 1])[2];

  function weekdays(from, to) {
    const out = [];
    for (const d = U.isoToDate(from); U.toIsoDate(d) <= to; d.setDate(d.getDate() + 1)) {
      const iso = U.toIsoDate(d);
      if (d.getDay() > 0 && d.getDay() < 6 && !U.getFrenchHolidays(d.getFullYear())[iso]) out.push(iso);
    }
    return out;
  }
  /** Motif d'un jour non travaillé : choisi pour ce jour, sinon celui de la période. */
  const typeOf = (iso) => read(DAYS, "{}")[iso] || (list().find((c) => c.from <= iso && iso <= c.to) || {}).type || "autre";
  function setType(iso, type) { const m = read(DAYS, "{}"); if (type) m[iso] = type; else delete m[iso]; localStorage.setItem(DAYS, JSON.stringify(m)); }

  /** @returns {{n:number, skipped:number}} jours modifiés, et jours laissés car le mois est clôturé ou déclaré */
  function apply(c, off) {
    let n = 0, skipped = 0;
    A.storedMonths().forEach(({ year, monthIndex }) => {
      const data = A.loadMonth(year, monthIndex);
      const isos = weekdays(c.from, c.to).filter((iso) => iso.startsWith(`${year}-${U.pad2(monthIndex + 1)}`));
      if (!isos.length || !Object.keys(data.days).length) return;
      if (data.done || A.locked(year)) { skipped += isos.length; return; }
      Compute.setWeekOff(data, isos, off, A.profile());
      isos.forEach((iso) => setType(iso, null));
      data.verified = false;
      A.saveMonth(data);
      n += isos.length;
    });
    return { n, skipped };
  }
  const build = Compute.buildMonthDaysFromProfile;
  Compute.buildMonthDaysFromProfile = function withAbsences(...args) {
    const days = build(...args);
    list().forEach((c) => weekdays(c.from, c.to).forEach((iso) => { if (days[iso]) days[iso] = { off: true, children: {}, meetings: [] }; }));
    return days;
  };

  // RTT : droit annuel, avec une période d'utilisation. Une année sans réglage reprend la précédente.
  const RTT = "abmat:rtt";
  function rtt(year) {
    const all = read(RTT, "{}"), prev = Object.keys(all).filter((y) => y < String(year)).sort().pop();
    const r = all[year] || (prev && { on: all[prev].on, days: all[prev].days, from: all[prev].from.replace(prev, year), to: all[prev].to.replace(prev, year) });
    return r || { on: false, days: null, from: `${year}-01-01`, to: `${year}-12-31` };
  }
  function setRtt(year, patch) { const all = read(RTT, "{}"); all[year] = Object.assign(rtt(year), patch); localStorage.setItem(RTT, JSON.stringify(all)); }
  const rttOn = (iso) => { const r = rtt(iso.slice(0, 4)); return r.on && r.from <= iso && iso <= r.to; };
  /** Jours ouvrés d'absence d'une année, par motif, à venir compris. */
  function totals(year) {
    const by = {}, months = {};
    weekdays(`${year}-01-01`, `${year}-12-31`).forEach((iso) => {
      const k = iso.slice(0, 7);
      if (!(k in months)) { const d = A.storedMonths().some((x) => `${x.year}-${U.pad2(x.monthIndex + 1)}` === k) ? A.loadMonth(Number(year), Number(k.slice(5)) - 1) : null; months[k] = d && Object.keys(d.days).length ? d : null; }
      const d = months[k];
      if (d ? !(d.days[iso] && d.days[iso].off) : !list().some((c) => c.from <= iso && iso <= c.to)) return;
      const t = typeOf(iso); by[t] = (by[t] || 0) + 1;
    });
    return by;
  }

  const dump = () => ({ list: list(), days: read(DAYS, "{}") });
  const load = (d) => { save(d.list); localStorage.setItem(DAYS, JSON.stringify(d.days)); };
  const stored = (iso) => { const [y, m] = A.monthOf(iso); return A.storedMonths().some((x) => x.year === y && x.monthIndex === m) ? A.loadMonth(y, m) : null; };
  const closed = (iso) => { const [y, m] = A.monthOf(iso); return A.locked(y) || Boolean((stored(iso) || {}).done); };
  /** Retire des jours des périodes enregistrées (la période est coupée si besoin). */
  function carve(isos) {
    const out = [];
    list().forEach((c) => {
      let run = null;
      weekdays(c.from, c.to).forEach((iso) => {
        if (isos.includes(iso)) { run = null; return; }
        if (run) run.to = iso; else { run = { type: c.type, from: iso, to: iso }; out.push(run); }
      });
    });
    save(out);
  }
  /** Absences réelles d'une année, relues dans les jours : la liste dit toujours la même chose que le tableau. */
  function view(year) {
    const out = [], months = {};
    let run = null;
    weekdays(`${year}-01-01`, `${year}-12-31`).forEach((iso) => {
      const k = iso.slice(0, 7);
      if (!(k in months)) { const d = stored(iso); months[k] = d && Object.keys(d.days).length ? d : null; }
      const d = months[k];
      const off = d ? Boolean(d.days[iso] && d.days[iso].off) : list().some((c) => c.from <= iso && iso <= c.to);
      if (!off) { run = null; return; }
      const type = typeOf(iso);
      if (run && run.type === type) { run.to = iso; run.isos.push(iso); } else { run = { type, from: iso, to: iso, isos: [iso] }; out.push(run); }
    });
    out.forEach((r) => { r.closed = r.isos.every(closed); });
    return out.reverse();
  }
  function removeDays(isos) {
    const free = isos.filter((iso) => !closed(iso));
    carve(free);
    A.storedMonths().forEach(({ year, monthIndex }) => {
      const mine = free.filter((iso) => iso.startsWith(`${year}-${U.pad2(monthIndex + 1)}`));
      if (!mine.length) return;
      const data = A.loadMonth(year, monthIndex);
      if (!Object.keys(data.days).length) return;
      mine.forEach((iso) => { Compute.setDayOff(data, iso, false, A.profile()); });
      data.verified = false;
      A.saveMonth(data);
    });
    free.forEach((iso) => setType(iso, null));
    return free.length;
  }

  A.absences = {
    dump, load, closed, carve, view, removeDays, isOff: (iso) => { const d = stored(iso); return d && Object.keys(d.days).length ? Boolean(d.days[iso] && d.days[iso].off) : list().some((c) => c.from <= iso && iso <= c.to); },
    rtt, setRtt, rttOn, totals, weekdays,
    TYPES, list, seed: save, typeOf, setType, label, short,
    add: (c) => { save(list().concat(c)); return apply(c, true); },
    /** Résumé d'un mois : « 4 j congés, 2 j arrêt ». */
    summary: (data) => {
      const by = {};
      Object.keys(data.days).forEach((iso) => { if (data.days[iso].off) { const t = typeOf(iso); by[t] = (by[t] || 0) + 1; } });
      return TYPES.filter(([t]) => by[t]).map(([t, l]) => `${by[t]} j ${t === "rtt" ? l : l.toLowerCase()}`).join(", ");
    }
  };

  const child = (id) => A.profile().children.find((x) => x.id === id);
  window.ABMAT.calc.coef = (id, iso) => { const c = child(id); return c && c.majoFrom && iso >= c.majoFrom && (!c.majoTo || iso <= c.majoTo) ? 4 / 3 : 1; };

  // Repas fournis par les parents : avantage en nature, un repas par jour de présence.
  const MEAL = { 2025: 5.45, 2026: 5.5 };
  Compute.mealRate = (year) => MEAL[year] || MEAL[2026];
  Compute.monthMeals = function monthMeals(data) {
    let n = 0;
    Object.keys(data.days).forEach((iso) => {
      const d = data.days[iso];
      if (d.off) return;
      Object.keys(d.children).forEach((id) => { const c = child(id), p = d.children[id]; if (c && c.mealsFrom && iso >= c.mealsFrom && (!c.mealsTo || iso <= c.mealsTo) && !p.absent && p.slots.some((s) => s.in && s.out)) n++; });
    });
    return { count: n, amount: U.round2(n * Compute.mealRate(data.year)) };
  };
})();
