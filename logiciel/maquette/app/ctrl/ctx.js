/* ============================================================================
   app/ctrl/ctx.js — Contexte partagé des écrans (window.ABMAT.app)
   ----------------------------------------------------------------------------
   - état de l'interface (onglet, mois affiché…) ; le rendu : app/ctrl/shell.js
   - accès aux données : chaque action relit le stockage, modifie, enregistre
     (pas de copie en mémoire qui pourrait diverger du stockage)
   - « Annuler » : instantané des mois/profil touchés, restauré par un nouvel
     enregistrement (nouvel horodatage : la fusion entre appareils reste juste)
   Chaque onglet s'enregistre dans A.views[tab] = { render(main) }.
   ========================================================================== */

(function () {
  "use strict";

  const U = window.ABMAT.utils;
  const S = window.ABMAT.storage;
  const R = window.ABMAT.render;
  const Compute = window.ABMAT.compute;

  if (!U || !S || !R || !R.toast || !Compute || !Compute.buildCalendar) {
    throw new Error("app/ctrl/ctx.js : utils, storage, compute et render doivent être chargés avant.");
  }

  const now = new Date();
  const A = window.ABMAT.app = {
    state: { tab: "home", mode: "edit", from: "entry", entryView: "week", density: "compact", step: "days", yearView: "months", year: now.getFullYear(), monthIndex: now.getMonth(), hsOpen: false, banner: null, review: null, askFiche: false, onboarding: false },
    views: {}
  };

  A.todayIso = () => U.toIsoDate(new Date());
  A.monthOf = (iso) => { const d = U.isoToDate(iso); return [d.getFullYear(), d.getMonth()]; };

  // --- Données ----------------------------------------------------------------

  A.profile = () => S.loadProfile() || S.blankProfile();
  A.loadMonth = (year, monthIndex) => S.loadMonth(year, monthIndex).data;

  function warnNotSaved() {
    R.toast("Impossible d'enregistrer sur cet appareil (mémoire pleine ?). Faites une copie de secours.");
  }

  A.saveProfile = function saveProfile(profile) {
    const changed = !S.sameContent(S.PROFILE_KEY, S.normalizeProfile(profile));
    if (!S.saveProfile(profile)) return warnNotSaved();
    if (changed) A.backup.changed(["profile"]);
  };

  // Ce qui change réellement (pour « N jours à envoyer ») : les jours
  // modifiés (clé AAAA-MM-JJ) et les champs du mois (clé AAAA-MM).
  function changedKeys(before, after) {
    const keys = [];
    const isos = new Set(Object.keys(before.days).concat(Object.keys(after.days)));
    isos.forEach((iso) => {
      if (JSON.stringify(before.days[iso] || null) !== JSON.stringify(after.days[iso] || null)) keys.push(iso);
    });
    if (["netImposable", "irf", "hsCreche", "hsOk", "verified", "done"].some((k) => before[k] !== after[k])) {
      keys.push(`${after.year}-${U.pad2(after.monthIndex + 1)}`);
    }
    return keys;
  }

  A.saveMonth = function saveMonth(data) {
    const before = A.loadMonth(data.year, data.monthIndex);
    const keys = changedKeys(before, S.normalizeMonthData(JSON.parse(JSON.stringify(data)), data.year, data.monthIndex));
    if (!S.saveMonth(S.monthKey(data.year, data.monthIndex), data)) return warnNotSaved();
    if (keys.length) A.backup.changed(keys);
  };

  A.saveYearSettings = function saveYearSettings(settings) {
    const changed = !S.sameContent(S.settingsKey(settings.year), S.normalizeYearSettings(settings, settings.year));
    if (!S.saveYearSettings(settings)) return warnNotSaved();
    if (changed) A.backup.changed([`${settings.year}-settings`]);
  };

  /** Mois déjà enregistrés sur l'appareil : [{year, monthIndex}] triés. */
  A.storedMonths = function storedMonths() {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const m = /^abmat:(\d{4})-(\d{2})$/.exec(localStorage.key(i) || "");
      if (m) out.push({ year: Number(m[1]), monthIndex: Number(m[2]) - 1 });
    }
    return out.sort((a, b) => (a.year - b.year) || (a.monthIndex - b.monthIndex));
  };

  /** Années présentes sur l'appareil (mois saisis ou réglages d'année), triées. */
  A.storedYears = function storedYears() {
    const years = new Set(A.storedMonths().map((x) => x.year));
    for (let i = 0; i < localStorage.length; i++) {
      const m = /^abmat:settings:(\d{4})$/.exec(localStorage.key(i) || "");
      if (m) years.add(Number(m[1]));
    }
    return Array.from(years).sort();
  };

  A.hasAnyData = () => A.storedMonths().length > 0 || A.profile().children.length > 0;

  /** Prénom affiché d'un enfant ce jour-là. */
  A.labelOf = (profile, day) => (id) => Compute.childLabel(profile, id, day && day.children[id]);

  const punchedDay = (day) => Object.keys(day.children).some((id) => day.children[id].punched === true);

  /**
   * Heures sup. des jours passés d'un mois : [{iso, r, labelOf}] (la journée
   * en cours compte dès qu'elle a été pointée et que plus aucun enfant n'est là).
   */
  A.hsDays = function hsDays(data, todayIso) {
    const profile = A.profile();
    return Object.keys(data.days).sort()
      .filter((iso) => iso < todayIso || (iso === todayIso && punchedDay(data.days[iso]) && !Compute.someoneHere(data.days[iso])))
      .map((iso) => ({ iso, r: window.ABMAT.overtime.computeDay(data.days[iso]), labelOf: A.labelOf(profile, data.days[iso]) }));
  };

  /** Forfait par enfant pour une journée de 8 h ou plus ; null si SMIC manquant. */
  A.forfait = (year, monthIndex) => Compute.forfaitJourForYear(year, monthIndex);
  A.locked = (year) => Boolean(A.state.viewing) || S.isYearDeclared(year);

  // --- Annuler ------------------------------------------------------------------

  const clone = (o) => JSON.parse(JSON.stringify(o));

  /** @param {Array<[number, number]>} months - [année, mois] ; withProfile : profil aussi */
  A.snapshot = function snapshot(months, withProfile) {
    return { months: months.map(([y, m]) => clone(A.loadMonth(y, m))), profile: withProfile ? clone(A.profile()) : null, abs: A.absences ? A.absences.dump() : null };
  };

  /**
   * Applique un réglage en comparant les montants avant et après.
   * Année déclarée touchée : refusé. Mois clôturé touché : confirmé, avec les montants.
   */
  A.guarded = function guarded(o) {
    const L = A.storedMonths().map((x) => Object.assign({ locked: A.locked(x.year), done: A.loadMonth(x.year, x.monthIndex).done }, x));
    const read = () => L.map((x) => { const r = Compute.computeMonthRecap(x.year, x.monthIndex); return { abatt: r.abatt, meals: r.meals }; });
    const a = read();
    o.run();
    const b = read();
    const moved = L.filter((x, i) => a[i].abatt !== b[i].abatt || a[i].meals !== b[i].meals);
    const lock = moved.find((x) => x.locked), shut = moved.filter((x) => x.done);
    const end = () => { A.renderSoon(); R.toast(o.text); };
    if (!lock && !shut.length) { end(); return; }
    o.undo();
    if (lock) { A.renderSoon(); setTimeout(() => R.toast(`Non enregistré : ${lock.year} est déclarée et ne peut plus changer. ${o.tip || ""}`), 40); return; }
    const F = R.fmt, sum = (v, k) => U.round2(L.reduce((t, x, i) => t + (x.done && moved.includes(x) ? v[i][k] : 0), 0));
    const names = shut.length === 1 ? `${F.cap(F.monthName(shut[0].monthIndex))} ${shut[0].year} est clôturé` : `${shut.length} mois clôturés sont concernés`;
    const parts = [];
    if (sum(a, "abatt") !== sum(b, "abatt")) parts.push(`l'abattement passera de ${F.euro(sum(a, "abatt"))} à ${F.euro(sum(b, "abatt"))}`);
    if (sum(a, "meals") !== sum(b, "meals")) parts.push(`les repas à déclarer passeront de ${F.euro(sum(a, "meals"))} à ${F.euro(sum(b, "meals"))}`);
    setTimeout(() => A.confirm({ title: "Modifier des mois clôturés ?", text: `${names} : ${parts.join(" et ")}.`, yes: "Modifier", run: () => { o.run(); end(); }, no: () => { A.render(); R.toast("Réglage inchangé."); } }), 40);
  };

  A.restore = function restore(snap) {
    // Seuls les jours reviennent : montants et clôture gardent leur état actuel.
    snap.months.forEach((old) => { const d = A.loadMonth(old.year, old.monthIndex); if (d.done) return; d.days = clone(old.days); d.verified = old.verified && d.verified; A.saveMonth(d); });
    if (snap.profile) A.saveProfile(snap.profile);
    if (snap.abs) A.absences.load(snap.abs);
    A.render();
  };
  A.undoable = function undoable(text, snap) {
    R.toast(text, [{ label: "Annuler", run: () => { A.restore(snap); R.toast("Action annulée."); } }]);
  };

  // Annulation de la saisie (bouton et Ctrl+Z) : un jour à la fois, avec « Rétablir ».
  const stack = [], redo = [];
  const keyOf = (y, m) => `${y}-${U.pad2(m + 1)}`;
  const photo = (iso) => { const [y, m] = A.monthOf(iso), d = A.loadMonth(y, m).days[iso]; return { iso, day: d ? clone(d) : null, type: d && d.off ? A.absences.typeOf(iso) : null }; };
  function putDay(p) {
    const [y, m] = A.monthOf(p.iso), data = A.loadMonth(y, m);
    if (data.done || A.locked(y)) return false;
    if (p.day) data.days[p.iso] = clone(p.day); else delete data.days[p.iso];
    data.verified = false;
    if (!p.type) A.absences.carve([p.iso]);
    A.absences.setType(p.iso, p.type);
    A.saveMonth(data);
    const n = Number(p.iso.slice(8)), st = A.state;
    if (st.half !== 3) st.half = n <= 15 ? 1 : 2; // montrer le jour concerné
    if (st.entryView === "day") st.dayIso = p.iso;
    A.render();
    return true;
  }
  const lastOf = (y, m) => stack.map((x, i) => [x, i]).filter(([x]) => x.iso.startsWith(keyOf(y, m))).pop();
  A.undo = {
    push: (iso, what) => { redo.length = 0; stack.push(Object.assign(photo(iso), { what: `${what ? `${what}, ` : ""}${R.fmt.dateLong(iso)}` })); if (stack.length > 50) stack.shift(); R.hideToast(); },
    last: (y, m) => { const l = lastOf(y, m); return l ? l[0] : null; },
    run: (y, m) => {
      const l = lastOf(y, m); if (!l) return;
      const [x, i] = l, now = photo(x.iso);
      stack.splice(i, 1);
      if (putDay(x)) { redo.push({ x, now }); R.toast(`Annulé : ${x.what}.`, [{ label: "Rétablir", run: A.undo.redo }]); }
    },
    redo: () => {
      const l = redo.pop(); if (!l) return;
      if (!putDay(l.now)) return;
      stack.push(l.x); A.render();
      R.toast(`Rétabli : ${l.x.what}.`, redo.length ? [{ label: "Rétablir encore", run: A.undo.redo }] : []);
    },
    dump: () => [stack.slice(), redo.slice()],
    load: (d) => { stack.splice(0, stack.length, ...d[0]); redo.splice(0, redo.length, ...d[1]); },
    clear: () => { stack.length = 0; redo.length = 0; R.hideToast(); }
  };

  // Horaires d'un enfant avant une absence : rendus si l'absence est retirée.
  const kept = {};
  A.kept = { set: (iso, id, slots) => { if (slots && slots.length) kept[`${iso}|${id}`] = clone(slots); }, get: (iso, id) => (kept[`${iso}|${id}`] ? clone(kept[`${iso}|${id}`]) : null) };

  // Redessiner sans perdre un clic en cours : on attend que le bouton soit relâché.
  let down = false, wait = false;
  document.addEventListener("pointerdown", () => { down = true; }, true);
  document.addEventListener("pointerup", () => { down = false; if (wait) { wait = false; setTimeout(() => A.render(), 30); } }, true);
  A.renderSoon = () => { if (down) wait = true; else setTimeout(() => A.render(), 0); };
})();
