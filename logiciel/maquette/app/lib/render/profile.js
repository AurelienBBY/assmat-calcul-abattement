/* ============================================================================
   render/profile.js — Onglet « Mon profil »
   ----------------------------------------------------------------------------
   Vous (prénom, nom, employeur), l'année en cours (accueil relais, SMIC),
   les enfants (render/profile-child.js), copie de secours, vos données.
   ========================================================================== */

(function () {
  "use strict";

  const R = window.ABMAT && window.ABMAT.render;
  if (!R || !R.buildProfileChild) {
    throw new Error("render/profile-child.js doit être chargé avant render/profile.js.");
  }
  const h = R.h;
  const F = R.fmt;

  function textField(id, label, value, onChange) {
    return h("div", { class: "field" }, [
      h("label", { htmlFor: id, text: label }),
      h("input", { type: "text", id, value, autocomplete: "off", on: { change: (e) => onChange(e.target.value.trim()) } })
    ]);
  }

  function addForm(m, handlers) {
    if (!m.adding) {
      return h("div", null, h("button", { type: "button", class: "btn", text: "+ Ajouter un enfant", on: { click: () => handlers.onEdit(null, "add") } }));
    }
    const name = h("input", { type: "text", id: "nc-name", autocomplete: "off" });
    const from = h("input", { type: "date", id: "nc-from", value: m.todayIso });
    return h("div", { class: "child" }, [
      h("b", { text: "Nouvel enfant" }),
      h("div", { class: "fields" }, [
        h("div", { class: "field" }, [h("label", { htmlFor: "nc-name", text: "Prénom" }), name]),
        h("div", { class: "field" }, [h("label", { htmlFor: "nc-from", text: "Date d'arrivée" }), from])
      ]),
      h("div", { class: "row" }, [
        h("button", { type: "button", class: "btn btn-primary", text: "Ajouter", on: { click: () => handlers.onSaveNew({ name: name.value, from: from.value }) } }),
        h("button", { type: "button", class: "btn btn-quiet", text: "Annuler", on: { click: handlers.onCancelEdit } })
      ])
    ]);
  }

  /**
   * @param {{firstName, lastName, employer, year, relais, smic:number|null, children:Array,
   *   adding:boolean, todayIso, backupCard:Node}} m
   * @param {Object} handlers
   * @returns {Node[]}
   */
  const kv = (rows) => h("dl", { class: "kv num" }, rows.map(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })]));
  const seg = (label, list, cur, on) => h("div", { class: "seg", role: "group", "aria-label": label }, list.map(([v, t]) => h("button", { type: "button", "aria-pressed": String(v === cur), text: t, on: { click: () => on(v) } })));

  const dmy = (iso) => iso.split("-").reverse().join("/");

  const days = (n) => `${String(n).replace(".", ",")} jour${n >= 2 ? "s" : ""}`;

  function rttBlock(m, handlers) {
    const r = m.rtt, taken = m.totals.rtt || 0, left = r.days === null ? null : r.days - taken;
    const date = (id, label, key) => h("div", { class: "field" }, [h("label", { htmlFor: id, text: label }), R.lateDate(id, r[key], (v) => handlers.onRtt({ [key]: v }), { disabled: m.absLocked })]);
    return h("div", { class: "psub" }, [h("h3", { text: `RTT ${m.absYear}` }),
      m.absLocked ? h("p", { class: "small muted", text: r.on ? `${m.absYear} est déclarée : consultation seule.` : "Aucun jour de RTT enregistré." }) : h("div", { class: "row" }, [h("span", { text: "Jours de RTT" }), seg("Jours de RTT", [[false, "Non"], [true, "Oui"]], r.on, (v) => handlers.onRtt({ on: v }))]),
      r.on ? [h("div", { class: "fields rttf" }, [h("div", { class: "field" }, [h("label", { htmlFor: "rtt-days", text: "Nombre de jours" }), h("input", { type: "text", inputmode: "decimal", id: "rtt-days", autocomplete: "off", disabled: m.absLocked, value: r.days === null ? "" : String(r.days).replace(".", ","), on: { change: (e) => handlers.onRttDays(e.target.value.trim()) } })]), date("rtt-from", "Début", "from"), date("rtt-to", "Fin", "to")]),
        kv([["Posés", days(taken)], [left !== null && left < 0 ? "Dépassement" : "Restants", left === null ? "–" : days(Math.abs(left))]])] : null]);
  }

  function absencesBlock(m, handlers) {
    const AB = window.ABMAT.app.absences, label = AB.label;
    const sum = AB.TYPES.filter(([t]) => m.totals[t]).map(([t, l]) => `${l} : ${days(m.totals[t])}`).join(" · ");
    return h("div", { class: "psub" }, [
      h("div", { class: "cardhead" }, [h("h3", { text: `Congés et absences ${m.absYear}` }), m.absLocked ? null : h("button", { type: "button", class: "btn", text: "+ Ajouter", on: { click: handlers.onAbsenceAdd } })]),
      sum ? h("p", { class: "small", text: sum }) : null,
      m.absences.length ? h("table", { class: "tpl num" }, [h("thead", null, h("tr", null, ["Motif", "Période", ""].map((t) => h("th", { scope: "col", text: t })))),
        h("tbody", null, m.absences.map((c) => h("tr", null, [h("td", null, h("b", { text: label(c.type) })), h("td", { text: c.from === c.to ? dmy(c.from) : `${dmy(c.from)} – ${dmy(c.to)}` }), h("td", { class: "r" }, m.absLocked ? null : c.closed ? h("span", { class: "small muted", text: "Mois clôturé" }) : h("button", { type: "button", class: "lnk", text: "Supprimer", "aria-label": `Supprimer ${label(c.type)} du ${F.dateFr(c.from)}`, on: { click: () => handlers.onAbsenceRemove(c) } }))])))]) : h("p", { class: "muted", text: "Aucune période enregistrée." }),
      h("p", { class: "small muted", text: "La liste reprend aussi les jours saisis dans le tableau. Pour modifier un mois clôturé, le rouvrir." })
    ]);
  }

  function smicCard(m, handlers) {
    const f = { from: "", value: "" };
    return h("div", { class: "psub" }, [
      h("div", { class: "cardhead" }, [h("h3", { text: "SMIC horaire brut" }), h("button", { type: "button", class: "btn", id: "smic-auto", text: "Mettre à jour automatiquement", on: { click: handlers.onSmicAuto } })]),
      h("p", { class: "small muted", text: `Source : Insee. Dernière vérification : ${m.smicChecked ? "à l'instant" : "2 janvier 2027"}.` }),
      h("table", { class: "tpl num" }, [h("thead", null, h("tr", null, ["À compter de", "Montant", "Abattement 8 h", ""].map((t) => h("th", { scope: "col", text: t })))),
        h("tbody", null, m.smics.map((x, i) => h("tr", null, [h("td", { text: F.cap(`${F.monthName(Number(x.from.slice(5)) - 1)} ${x.from.slice(0, 4)}`) }),
          h("td", null, x.frozen ? F.euro(x.smic) : h("input", { id: `smic-${x.from}`, class: "tiny", type: "text", inputmode: "decimal", value: x.smic.toFixed(2).replace(".", ","), "aria-label": `SMIC à compter de ${x.from}`, on: { change: (e) => handlers.onSmic(i, e.target.value) } })), h("td", { text: F.euro(x.smic * 3) }),
          h("td", { class: "r small muted" }, x.frozen ? "Année déclarée" : (x.manual ? h("button", { type: "button", class: "lnk", text: "Supprimer", on: { click: () => handlers.onSmicRemove(i) } }) : (x.fixed ? "Saisi à la main" : "Insee")))])))]),
      h("div", { class: "addline" }, [h("div", { class: "field" }, [h("label", { htmlFor: "sm-from", text: "Date d'effet" }), h("input", { type: "date", id: "sm-from", on: { input: (e) => { f.from = e.target.value; } } })]),
        h("div", { class: "field" }, [h("label", { htmlFor: "sm-val", text: "Nouveau montant (€)" }), h("input", { type: "text", id: "sm-val", inputmode: "decimal", placeholder: "ex. 12,80", autocomplete: "off", on: { input: (e) => { f.value = e.target.value; } } })]),
        h("button", { type: "button", class: "btn", text: "Ajouter le montant", on: { click: () => handlers.onSmicAdd(f) } })])
    ]);
  }

  /** Partie repliable : le titre et un résumé restent visibles, fermée ou ouverte. */
  function section(m, handlers, key, title, resume, body) {
    return h("details", { class: "card pset", id: `set-${key}`, open: m.open[key], on: { toggle: (e) => { if (e.target.id === `set-${key}`) handlers.onSection(key, e.target.open); } } }, [
      h("summary", null, [h("span", { class: "chev", "aria-hidden": "true" }), h("span", { class: "pset-t" }, [h("h2", null, [title, key === "app" && window.ABMAT.app.updates.available ? h("span", { class: "chip pay updchip", text: "Mise à jour disponible" }) : null]), h("span", { class: "muted small", text: resume })])]),
      h("div", { class: "pset-b" }, body)]);
  }

  /** Paramètres : logiciel, enfants, assistante maternelle. */
  R.buildProfile = function buildProfile(m, handlers) {
    const here = m.children.filter((c) => !c.gone), gone = m.children.filter((c) => c.gone);
    const last = m.smics.filter((x) => x.from <= m.todayIso.slice(0, 7)).pop() || m.smics[0]; // en vigueur, pas à venir
    const r = m.rtt, left = r.days - (m.totals.rtt || 0);
    return [
      section(m, handlers, "app", "Logiciel", `Sauvegarde, affichage, SMIC (${F.euro(last.smic)}), données`, [
        window.ABMAT.app.updates.card(),
        m.backupCard,
        h("div", { class: "two" }, [
          h("div", { class: "psub" }, [h("h3", { text: "Affichage" }),
            h("b", { text: "Taille du texte" }), seg("Taille du texte", [["1", "Normale"], ["1.12", "Grande"], ["1.25", "Très grande"]], m.zoom, handlers.onZoom), window.ABMAT.app.motionSeg(),
            h("b", { text: "Saisie" }), h("div", { class: "row" }, [seg("Vue de saisie par défaut", [["week", "Semaine par semaine"], ["grid", "Tableau"], ["day", "Jour par jour"]], m.entryView, handlers.onEntryView), seg("Densité", [["compact", "Compact"], ["large", "Aéré"]], m.density, handlers.onDensity)])]),
          h("div", { class: "psub" }, [h("h3", { text: "Calcul des heures supplémentaires" }),
            kv([["Seuil quotidien", "10 h"], ["Arrondi", "demi-heure commencée"], ["Réunions", "ajoutées à la journée"]]),
            h("p", { class: "small muted", text: "Une modification de la règle s'appliquera à compter d'une date, sans effet sur les mois antérieurs." })])]),
        h("div", { class: "two" }, [smicCard(m, handlers),
          h("div", { class: "psub" }, [h("h3", { text: "Données personnelles" }), h("p", { class: "small", text: "Les copies contiennent les prénoms des enfants : à garder en lieu sûr." }),
            h("div", null, h("button", { type: "button", class: "btn", text: "Supprimer une année…", on: { click: handlers.onEraseYear } }))])])]),
      section(m, handlers, "kids", "Enfants accueillis", (here.map((c) => c.name).join(", ") || "Aucun enfant") + (gone.length ? ` · ${gone.length} archivé${gone.length > 1 ? "s" : ""}` : ""), [
        addForm(m, handlers),
        h("div", { class: "kids2" }, here.map((c) => R.buildProfileChild(c, handlers))),
        h("p", { class: "small muted", text: "Les accueils relais se saisissent directement dans le mois concerné." }),
        gone.length ? h("details", { class: "hsd", id: "old-kids", open: m.oldOpen, on: { toggle: (e) => { handlers.onOldToggle(e.target.open); } } }, [h("summary", { text: `Enfants archivés (${gone.length})` }),
          gone.map((c) => h("div", { class: "rl-row" }, [h("b", { text: c.name }), h("span", { text: c.dates }), h("button", { type: "button", class: "lnk", text: "Réactiver", "aria-label": `Réactiver ${c.name}`, on: { click: () => handlers.onBack(c.id) } })]))]) : null]),
      section(m, handlers, "me", "Assistante maternelle", [`${m.firstName} ${m.lastName}`.trim(), m.employer, `congés ${m.absYear} : ${days(m.totals.conges || 0)}`, r.on && r.days !== null ? (left < 0 ? `RTT : ${days(-left)} en trop` : `RTT : ${days(left)} restant${left >= 2 ? "s" : ""}`) : ""].filter(Boolean).join(" · "), [
        h("div", { class: "psub" }, [h("h3", { text: "Identité" }), h("div", { class: "fields" }, [
          textField("pf-first", "Prénom", m.firstName, (v) => handlers.onIdentity("firstName", v)), textField("pf-last", "Nom", m.lastName, (v) => handlers.onIdentity("lastName", v)), textField("pf-emp", "Employeur", m.employer, (v) => handlers.onIdentity("employer", v))]),
          h("p", { class: "small muted", text: "Informations reprises sur les documents imprimés." })]),
        h("div", { class: "row" }, [h("b", { text: "Année" }), seg("Année des RTT et des absences", m.absYears.map((y) => [y, String(y)]), m.absYear, handlers.onAbsYear)]),
        h("div", { class: "two" }, [rttBlock(m, handlers), absencesBlock(m, handlers)])])
    ];
  };
})();
