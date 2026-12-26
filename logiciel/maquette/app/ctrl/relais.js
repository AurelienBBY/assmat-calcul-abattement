/* app/ctrl/relais.js — Mon profil : accueils relais par période (A.relais)
   Un relais s'ajoute une fois, avec ses dates : ses jours se remplissent tout seuls. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const U = window.ABMAT.utils;
  const S = window.ABMAT.storage;
  const Compute = window.ABMAT.compute;
  const h = R.h;
  const F = R.fmt;

  function freeId() {
    let max = 0;
    A.storedMonths().forEach(({ year, monthIndex }) => Object.values(A.loadMonth(year, monthIndex).days)
      .forEach((d) => Object.keys(d.children).forEach((id) => { if (S.isRelaisId(id)) max = Math.max(max, Number(id.slice(1))); })));
    return `r${max + 1}`;
  }

  function save(f) {
    if (!f.name.trim() || !f.from || !f.to) { R.toast("Indiquez le prénom et les deux dates."); return; }
    if (f.to < f.from) { R.toast("La date de fin doit être après la date de début."); return; }
    if (U.parseTimeToMinutes(f.in) === null || U.parseTimeToMinutes(f.out) === null || f.out <= f.in) { R.toast("L'heure de départ doit être après l'heure d'arrivée."); return; }
    const isos = [];
    for (const d = U.isoToDate(f.from); U.toIsoDate(d) <= f.to; d.setDate(d.getDate() + 1)) {
      const iso = U.toIsoDate(d);
      if (d.getDay() >= 1 && d.getDay() <= 5 && !U.getFrenchHolidays(d.getFullYear())[iso]) isos.push(iso);
      if (isos.length > 130) { R.toast("Période trop longue pour un relais : ajoutez plutôt l'enfant dans « Paramètres »."); return; }
    }
    if (isos.some((iso) => A.locked(Number(iso.slice(0, 4))))) { R.toast("Cette période touche une année déclarée. Rouvrez-la d'abord dans « Années »."); return; }
    const shut = isos.find(A.absences.closed);
    if (shut) { R.toast(`${F.cap(F.monthName(A.monthOf(shut)[1]))} est clôturé : le rouvrir avant d'ajouter un accueil relais.`); return; }
    const months = Array.from(new Set(isos.map((i) => i.slice(0, 7)))).map((k) => [Number(k.slice(0, 4)), Number(k.slice(5)) - 1]);
    const snap = A.snapshot(months);
    const id = freeId();
    let n = 0;
    months.forEach(([y, m]) => {
      const data = A.loadMonth(y, m);
      isos.filter((iso) => A.monthOf(iso)[0] === y && A.monthOf(iso)[1] === m).forEach((iso) => {
        if (data.days[iso] && data.days[iso].off) return; // jour non travaillé : on n'y touche pas
        if (!data.days[iso]) Compute.setDayUsual(data, iso, A.profile());
        if (!data.days[iso]) data.days[iso] = { off: false, children: {}, meetings: [] };
        data.days[iso].children[id] = { relais: true, name: f.name.trim(), absent: false, motif: "", slots: [{ in: f.in, out: f.out }], punched: false };
        n++;
      });
      data.verified = false;
      A.saveMonth(data);
    });
    R.closeSheet();
    A.render();
    A.undoable(`${f.name.trim()} ajouté sur ${F.plural(n, "jour")}.${n < isos.length ? ` ${F.plural(isos.length - n, "jour")} non travaillé${isos.length - n > 1 ? "s" : ""} exclu${isos.length - n > 1 ? "s" : ""}.` : ""}`, snap);
  }

  function form(y, m) {
    const f = { name: "", from: "", to: "", in: "09:00", out: "17:00" };
    const field = (id, label, type, key) => h("div", { class: "field" }, [h("label", { htmlFor: id, text: label }),
      h("input", { id, type, value: f[key], autocomplete: "off", on: { input: (e) => { f[key] = e.target.value; } } })]);
    const go = () => {
      if (f.from || f.to) { save(f); return; }
      if (!f.name.trim()) { R.toast("Indiquez le prénom."); return; }
      A.relais.row(y, m, f.name.trim());
      R.closeSheet();
      A.state.entryView = "grid";
      A.render();
      R.toast(`Ligne ajoutée au tableau : ${f.name.trim()}.`);
    };
    return [
      field("rl-name", "Prénom", "text", "name"),
      h("b", { text: "Période (facultatif)" }),
      h("div", { class: "fields" }, [field("rl-from", "Du", "date", "from"), field("rl-to", "Au", "date", "to"), field("rl-in", "Arrivée", "time", "in"), field("rl-out", "Départ", "time", "out")]),
      h("p", { class: "small muted", text: "Avec une période, les jours ouvrés sont remplis automatiquement. Sans période, une ligne est ajoutée au tableau. L'accueil relais n'est pas ajouté à la liste des enfants." }),
      h("div", { class: "row" }, [h("button", { type: "button", class: "btn btn-primary", text: "Ajouter", on: { click: go } }), h("button", { type: "button", class: "btn btn-quiet", text: "Annuler", on: { click: R.closeSheet } })])
    ];
  }

  const rows = {}; // lignes ajoutées mais encore vides, par mois
  A.relais = {
    freeId,
    rows: (y, m) => rows[`${y}-${m}`] || [],
    row: (y, m, name) => { const k = `${y}-${m}`; rows[k] = (rows[k] || []).filter((n) => n !== name).concat(name); },
    openSheet: (y, m) => { R.openSheet({ title: "Ajouter un accueil relais", body: form(y, m) }); const el = document.getElementById("rl-name"); if (el) el.focus(); }
  };
})();
