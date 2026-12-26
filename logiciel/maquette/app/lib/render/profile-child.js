/* ============================================================================
   render/profile-child.js — Mon profil : la carte d'un enfant
   ----------------------------------------------------------------------------
   Dates d'accueil, horaires habituels en vigueur, historique et changement
   prévu, formulaires « Changer ses horaires » (à partir d'une date) et
   « Modifier » (prénom, arrivée, départ). Les valeurs saisies sont lues ici
   et transmises aux handlers : jamais de lecture du DOM ailleurs.
   ========================================================================== */

(function () {
  "use strict";

  const R = window.ABMAT && window.ABMAT.render;
  if (!R || !R.fmt) {
    throw new Error("render/format.js doit être chargé avant render/profile-child.js.");
  }
  const h = R.h;
  const F = R.fmt;
  const WEEKDAYS = ["1", "2", "3", "4", "5"];

  /** Champ date enregistré quand on le quitte (ou Entrée) : jamais pendant la frappe. */
  R.lateDate = function lateDate(id, value, on, attrs) {
    const empty = attrs && attrs.empty; if (attrs) delete attrs.empty;
    const commit = (e) => { if ((e.target.value || (empty && !e.target.validity.badInput)) && e.target.value !== value) on(e.target.value); };
    return h("input", Object.assign({ type: "date", id, value, on: { blur: commit, keydown: (e) => { if (e.key === "Enter") e.target.blur(); } } }, attrs || {}));
  };

  function weekTable(week) {
    return h("div", { class: "scroll-x" }, h("table", { class: "tpl" }, [
      h("thead", null, h("tr", null, WEEKDAYS.map((d) => h("th", { scope: "col", text: F.cap(F.DAYS[Number(d)].slice(0, 3)) })))),
      h("tbody", null, h("tr", null, WEEKDAYS.map((d) => h("td", { class: "num", text: week[d].in && week[d].out ? `${F.time(week[d].in)}–${F.time(week[d].out)}` : "—" }))))
    ]));
  }

  const buttons = (onSave, onCancel, saveText) => h("div", { class: "row" }, [
    h("button", { type: "button", class: "btn btn-primary", text: saveText || "Enregistrer", on: { click: onSave } }),
    h("button", { type: "button", class: "btn btn-quiet", text: "Annuler", on: { click: onCancel } })
  ]);

  function schedForm(c, handlers) {
    const f = c.schedForm;
    const from = f.needsDate ? h("input", { type: "date", id: "ns-from", value: f.from }) : null;
    const inputs = {};
    const rows = WEEKDAYS.map((d) => {
      inputs[d] = {
        in: h("input", { type: "time", id: `ns-${d}-in`, value: f.week[d].in, "aria-label": `${F.DAYS[Number(d)]}, arrivée` }),
        out: h("input", { type: "time", id: `ns-${d}-out`, value: f.week[d].out, "aria-label": `${F.DAYS[Number(d)]}, départ` })
      };
      return [h("span", { text: F.cap(F.DAYS[Number(d)]) }), inputs[d].in, inputs[d].out, h("button", { type: "button", class: "lnk", text: "Vider", "aria-label": `Vider le ${F.DAYS[Number(d)]}`, on: { click: () => { inputs[d].in.value = ""; inputs[d].out.value = ""; } } })];
    });
    const save = () => {
      const week = {};
      WEEKDAYS.forEach((d) => { week[d] = { in: inputs[d].in.value, out: inputs[d].out.value }; });
      handlers.onSaveSched(c.id, { from: from ? from.value : null, week });
    };
    return h("div", { class: "edit" }, [
      h("b", { text: `Horaires habituels de ${c.name}` }),
      from ? h("div", { class: "field" }, [h("label", { htmlFor: "ns-from", text: "À partir du" }), from]) : null,
      h("div", { class: "wk" }, [h("span"), h("span", { class: "small muted", text: "Arrivée" }), h("span", { class: "small muted", text: "Départ" }), h("span"), rows]),
      h("div", null, h("button", { type: "button", class: "btn", id: "ns-copy", text: "Même horaire tous les jours", on: { click: () => { const f0 = WEEKDAYS.find((d) => inputs[d].in.value && inputs[d].out.value); if (!f0) { R.toast("Remplir d'abord un jour."); return; } WEEKDAYS.forEach((d) => { inputs[d].in.value = inputs[f0].in.value; inputs[d].out.value = inputs[f0].out.value; }); } } })),
      h("p", { class: "small muted", text: f.needsDate
        ? "Les jours avant cette date gardent leurs horaires. Après, seuls les jours à l'horaire habituel d'un mois non clôturé sont mis à jour. Les jours modifiés manuellement sont conservés."
        : "Laisser vides les jours sans accueil." }),
      buttons(save, handlers.onCancelEdit)
    ]);
  }

  function datesForm(c, handlers) {
    const f = c.datesForm;
    const name = h("input", { type: "text", id: "cd-name", value: f.name, autocomplete: "off" });
    const from = h("input", { type: "date", id: "cd-from", value: f.from });
    const to = h("input", { type: "date", id: "cd-to", value: f.to });
    return h("div", { class: "edit" }, [
      h("div", { class: "fields" }, [
        h("div", { class: "field" }, [h("label", { htmlFor: "cd-name", text: "Prénom" }), name]),
        h("div", { class: "field" }, [h("label", { htmlFor: "cd-from", text: "Arrivée" }), from]),
        h("div", { class: "field" }, [h("label", { htmlFor: "cd-to", text: "Départ (si connu)" }), to])
      ]),
      h("p", { class: "small muted", text: "Les jours modifiés manuellement et les mois clôturés sont conservés." }),
      buttons(() => handlers.onSaveDates(c.id, { name: name.value, from: from.value, to: to.value }), handlers.onCancelEdit)
    ]);
  }

  /**
   * @param {{id, name, dates, gone, current:{from, week}|null, history:Array<{text, next}>,
   *   editing:"sched"|"dates"|null, schedForm, datesForm}} c
   * @param {Object} handlers
   */
  const since = (id, value, to, on) => h("div", { class: "since" }, [h("label", { htmlFor: id, text: "Du" }), R.lateDate(id, value, (v) => on({ From: v })), h("label", { htmlFor: `${id}-to`, text: "au" }), R.lateDate(`${id}-to`, to || "", (v) => on({ To: v }), { empty: true }), h("span", { class: "small muted", text: to ? "" : "Fin facultative" })]);

  R.buildProfileChild = function buildProfileChild(c, handlers) {
    let edit;
    if (c.editing === "sched") edit = schedForm(c, handlers);
    else if (c.editing === "dates") edit = datesForm(c, handlers);
    else {
      edit = h("div", { class: "row" }, [
        h("button", { type: "button", class: "btn", text: c.current ? "Modifier les horaires" : "Saisir les horaires", on: { click: () => handlers.onEdit(c.id, "sched") } }),
        h("button", { type: "button", class: "btn btn-quiet", text: "Prénom et dates", on: { click: () => handlers.onEdit(c.id, "dates") } }),
        h("button", { type: "button", class: "btn btn-quiet", text: "Fin d'accueil…", on: { click: () => handlers.onGone(c.id) } })
      ]);
    }
    return h("div", { class: "child" + (c.gone ? " is-gone" : "") }, [
      h("div", { class: "child-top" }, [h("b", { text: c.name }), h("span", { class: "muted small", text: c.dates })]),
      c.current ? [h("span", { class: "small", text: c.current.from ? `Horaires habituels depuis le ${F.dateFr(c.current.from)} :` : "Horaires habituels :" }), weekTable(c.current.week)]
        : h("span", { class: "small muted", text: "Pas encore d'horaires habituels." }),
      c.history.map((l) => h("span", { class: "hist" + (l.next ? " next" : ""), text: l.text })),
      c.editing ? null : h("div", { class: "kidopts" }, [
        h("div", { class: "field" }, [h("span", { class: "lbl", text: "Repas fournis par" }), h("div", { class: "seg", role: "group", "aria-label": `Repas de ${c.name}` }, [["", "L'assistante maternelle"], ["p", "Les parents"]].map(([v, t]) => h("button", { type: "button", "aria-pressed": String(Boolean(v) === Boolean(c.mealsFrom)), text: t, on: { click: () => { if (Boolean(v) !== Boolean(c.mealsFrom)) handlers.onOption(c.id, "meals", { From: v ? handlers.firstOpenDay() : null }); } } }))),
          c.mealsFrom ? since(`ml-${c.id}`, c.mealsFrom, c.mealsTo, (p) => handlers.onOption(c.id, "meals", p)) : null]),
        h("div", { class: "field" }, [h("span", { class: "lbl", text: "Abattement par jour de 8 h" }), h("div", { class: "seg", role: "group", "aria-label": `Abattement pour ${c.name}` }, [["", "Normal (3 SMIC)"], ["m", "Majoré (4 SMIC)"]].map(([v, t]) => h("button", { type: "button", "aria-pressed": String(Boolean(v) === Boolean(c.majoFrom)), id: v ? `mj-${c.id}` : null, text: t, on: { click: () => { if (Boolean(v) !== Boolean(c.majoFrom)) handlers.onOption(c.id, "majo", { From: v ? handlers.firstOpenDay() : null }); } } }))),
          h("span", { class: "small muted", text: "Majoré : enfant en situation de handicap, malade ou inadapté, si le salaire est majoré." }),
          c.majoFrom ? since(`mf-${c.id}`, c.majoFrom, c.majoTo, (p) => handlers.onOption(c.id, "majo", p)) : null])
      ]),
      edit
    ]);
  };
})();
