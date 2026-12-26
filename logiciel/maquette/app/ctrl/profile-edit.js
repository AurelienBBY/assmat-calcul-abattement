/* ============================================================================
   app/ctrl/profile-edit.js — Mon profil : modifications (A.profileHandlers)
   ----------------------------------------------------------------------------
   Changer les horaires « à partir du … », les dates d'accueil, ajouter un
   enfant. Chaque changement d'enfant est reporté sur les mois déjà remplis
   (Compute.rescheduleMonth : seuls les jours encore « comme d'habitude »
   d'un mois non terminé bougent) et peut être annulé.
   ========================================================================== */

(function () {
  "use strict";

  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const S = window.ABMAT.storage;
  const U = window.ABMAT.utils;
  const Compute = window.ABMAT.compute;
  const F = R.fmt;

  if (!A || !A.weekIsBlank || !Compute.rescheduleMonth) {
    throw new Error("app/ctrl/profile.js et compute/prefill.js doivent être chargés avant app/ctrl/profile-edit.js.");
  }

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const minIso = (list) => list.filter(Boolean).sort()[0];

  function nextDay(iso) {
    const d = U.isoToDate(iso);
    d.setDate(d.getDate() + 1);
    return U.toIsoDate(d);
  }

  /** Message d'erreur pour une semaine type incohérente, ou null. */
  function weekError(week) {
    for (const d of ["1", "2", "3", "4", "5"]) {
      const t = week[d];
      const day = F.DAYS[Number(d)];
      if (Boolean(t.in) !== Boolean(t.out)) return `Indiquez l'arrivée et le départ du ${day}, ou laissez les deux vides.`;
      if (t.in && U.parseTimeToMinutes(t.out) <= U.parseTimeToMinutes(t.in)) return `Le départ du ${day} doit être après l'arrivée.`;
    }
    return null;
  }

  /** Mois enregistrés touchés par un changement à partir de fromIso : [[année, mois]]. */
  A.monthsFrom = (fromIso) => A.storedMonths()
    .filter((x) => `${x.year}-${U.pad2(x.monthIndex + 1)}` >= fromIso.slice(0, 7))
    .map((x) => [x.year, x.monthIndex]);

  /** Reporte le changement d'un enfant (before → after) sur les mois enregistrés ; nombre de jours changés. */
  A.rescheduleChild = function rescheduleChild(before, after, fromIso) {
    let n = 0;
    A.monthsFrom(fromIso).forEach(([y, m]) => {
      const data = A.loadMonth(y, m);
      const k = Compute.rescheduleMonth(data, before, after, fromIso);
      if (k) { n += k; A.saveMonth(data); }
    });
    return n;
  };

  /** Enregistre le profil puis reporte le changement de l'enfant, avec « Annuler ». */
  function apply(profile, before, after, fromIso, message) {
    const snap = A.snapshot(A.monthsFrom(fromIso), true);
    A.saveProfile(profile);
    const n = A.rescheduleChild(before, after, fromIso);
    A.profileEdit = null;
    A.render();
    A.undoable(message(n), snap);
  }

  const daysText = (n) => n
    ? ` ${F.plural(n, "jour")} à l'horaire habituel mis à jour ; les jours modifiés manuellement sont conservés.`
    : " Les jours déjà saisis sont conservés.";

  function focusFirst(selector) {
    const el = document.querySelector(selector);
    if (el) el.focus();
  }

  A.profileHandlers = {
    onIdentity: (key, v) => { const p = A.profile(); p[key] = v; A.saveProfile(p); },
    onRelais: (on) => {
      const settings = S.loadYearSettings(U.isoToDate(A.todayIso()).getFullYear());
      settings.relais = on;
      A.saveYearSettings(settings);
    },
    onEdit: (id, kind) => { A.profileEdit = { id, kind }; A.render(); focusFirst(".edit input, #nc-name"); },
    onCancelEdit: () => { A.profileEdit = null; A.render(); },
    onEraseYear: () => A.eraseYearSheet(),
    onEraseAll: () => A.eraseAllSheet(),

    onSaveSched: (id, form) => {
      const err = weekError(form.week);
      if (err) { R.toast(err); return; }
      const p = A.profile();
      const child = p.children.find((c) => c.id === id);
      const before = clone(child);
      const firstTime = child.periods.every((x) => A.weekIsBlank(x.week));
      if (!firstTime && !form.from) { R.toast("Indiquez la date à partir de laquelle les horaires changent."); return; }
      if (firstTime) child.periods = [{ from: null, week: form.week }];
      else child.periods = child.periods.filter((x) => x.from !== form.from).concat([{ from: form.from, week: form.week }]);
      const fromIso = firstTime ? (child.from || "0000-01-01") : form.from;
      apply(p, before, child, fromIso, (n) => firstTime
        ? `Horaires de ${child.name} enregistrés.${daysText(n)}`
        : `Nouveaux horaires de ${child.name} à partir du ${F.dateFr(form.from)}.${daysText(n)}`);
    },

    onSaveDates: (id, form) => {
      if (!form.name.trim()) { R.toast("Indiquez le prénom."); return; }
      if (form.from && form.to && form.to < form.from) { R.toast("La date de départ doit être après la date d'arrivée."); return; }
      const p = A.profile();
      const child = p.children.find((c) => c.id === id);
      const before = clone(child);
      Object.assign(child, { name: form.name.trim(), from: form.from || null, to: form.to || null });
      // Premier jour dont l'accueil change : bornes modifiées (sans borne = depuis toujours).
      const changes = [];
      if (before.from !== child.from) changes.push(before.from && child.from ? minIso([before.from, child.from]) : "0000-01-01");
      if (before.to !== child.to) changes.push(nextDay(minIso([before.to, child.to])));
      if (!changes.length) { A.saveProfile(p); A.profileEdit = null; A.render(); R.toast("Enregistré."); return; }
      apply(p, before, child, minIso(changes), (n) => `Dates de ${child.name} enregistrées.${daysText(n)}`);
    },

    /** kind : "majo" (4 SMIC) ou "meals" (repas des parents) ; patch : { From, To }. */
    onOption: (id, kind, patch) => {
      const before = A.profile(), p = clone(before), c = p.children.find((x) => x.id === id);
      Object.keys(patch).forEach((k) => { c[kind + k] = patch[k] || null; });
      const from = c[`${kind}From`], to = c[`${kind}To`];
      if (!from) c[`${kind}To`] = null;
      if (from && to && to < from) { A.render(); R.toast("La fin doit être après le début."); return; }
      const what = kind === "majo" ? "Abattement majoré" : "Repas fournis par les parents";
      A.guarded({ run: () => A.saveProfile(p), undo: () => A.saveProfile(before), tip: "Indiquer plutôt une date de fin.",
        text: from ? `${c.name} : ${what.toLowerCase()} à compter du ${F.dateFr(from)}${to ? ` jusqu'au ${F.dateFr(to)}` : ""}.` : `${c.name} : ${kind === "majo" ? "abattement normal" : "repas fournis par l'assistante maternelle"}.` });
    },
    onGone: (id) => {
      const c = A.profile().children.find((x) => x.id === id);
      const input = R.h("input", { type: "date", id: "gone-date", value: A.todayIso() });
      R.openSheet({ title: `Fin d'accueil : ${c.name}`, body: [
        R.h("div", { class: "field" }, [R.h("label", { htmlFor: "gone-date", text: "Dernier jour d'accueil" }), input]),
        R.h("p", { class: "small muted", text: "Après cette date, l'enfant est archivé et n'est plus proposé à la saisie. Ses présences passées sont conservées. L'accueil peut être réactivé." }),
        R.h("div", { class: "row" }, [R.h("button", { type: "button", class: "btn btn-primary", text: "Enregistrer", on: { click: () => {
          if (!input.value) { R.toast("Indiquez la date."); return; }
          const after = A.storedMonths().filter((x) => { const d = A.loadMonth(x.year, x.monthIndex); return (d.done || A.locked(x.year)) && Object.keys(d.days).some((iso) => iso > input.value && d.days[iso].children[id] && !d.days[iso].children[id].absent); });
          if (after.length) { const l = after[after.length - 1]; R.toast(`${c.name} a encore des présences en ${F.monthName(l.monthIndex)} ${l.year}, mois clôturé. Choisir une date plus tardive, ou rouvrir ce mois.`); return; }
          R.closeSheet(); A.profileHandlers.onSaveDates(id, { name: c.name, from: c.from, to: input.value });
        } } }), R.h("button", { type: "button", class: "btn btn-quiet", text: "Annuler", on: { click: R.closeSheet } })])] });
    },
    onBack: (id) => { const c = A.profile().children.find((x) => x.id === id); A.profileHandlers.onSaveDates(id, { name: c.name, from: c.from, to: "" }); },

    onSaveNew: (form) => {
      if (!form.name.trim() || !form.from) { R.toast("Indiquez le prénom et la date d'arrivée."); return; }
      const p = A.profile();
      const id = S.newChildId(p);
      p.children.push({ id, name: form.name.trim(), from: form.from, to: null, periods: [{ from: null, week: S.blankWeek() }] });
      A.saveProfile(p);
      A.profileEdit = { id, kind: "sched" };
      A.render();
      focusFirst(".edit input");
      R.toast(`Enfant ajouté : ${form.name.trim()}. Indiquez ses horaires habituels.`);
    }
  };
})();
