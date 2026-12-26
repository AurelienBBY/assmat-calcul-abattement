/* ============================================================================
   render/year-view.js — Onglet « Mon année »
   ----------------------------------------------------------------------------
   Le montant à déclarer (case 1AJ ou 1BJ, plancher annuel), les 12 mois en
   tuiles, la comparaison avec/sans abattement, les réglages de l'année
   (SMIC du 1er janvier, accueil relais) et les documents à imprimer.
   ========================================================================== */

(function () {
  "use strict";

  const R = window.ABMAT && window.ABMAT.render;
  if (!R || !R.fmt || !R.STATUS_LABELS) {
    throw new Error("render/format.js et render/month-panel.js doivent être chargés avant render/year-view.js.");
  }
  const h = R.h;
  const F = R.fmt;

  const eur = (v) => `${Math.round(v).toLocaleString("fr-FR")} €`;
  const box = (t) => h("span", { class: "box", text: t });

  // Année en cours : où on en est, et rien à déclarer.
  function progressCard(m, handlers) {
    const next = m.tiles.find((t) => t.status !== "done" && t.status !== "future");
    const name = next ? F.monthName(next.monthIndex) : null;
    return h("div", { class: "declare is-soft" }, [
      h("h2", { text: `${m.year} : ${m.doneCount ? `${m.doneCount} mois clôturé${m.doneCount > 1 ? "s" : ""} sur 12` : "aucun mois clôturé"}` }),
      h("div", { class: "bars12", "aria-hidden": "true" }, m.tiles.map((t) => h("span", { class: t.status === "done" ? "on" : "" }))),
      m.doneCount ? h("p", null, ["Montant provisoire, mois clôturés seulement : ", h("b", { class: "num", text: eur(m.imposable) }), " imposables. À déclarer après la clôture des 12 mois."]) : h("p", { text: "Aucun montant à déclarer." }),
      next && !m.locked ? h("div", null, h("button", { type: "button", class: "btn btn-primary", text: `Saisir ${name}`, on: { click: () => handlers.onMonth(next.monthIndex) } })) : null
    ]);
  }

  // Année complète : une seule consigne, déjà comparée.
  function declareCard(m, handlers) {
    const without = m.net;
    const win = m.imposable <= without;
    const abatt = m.dec.abatt;
    const steps = win ? [
      m.meals ? [h("b", { text: `Remplacer le montant prérempli par ${eur(m.dec.percu + m.dec.meals)}.` }), ` Salaires et indemnités (${eur(m.dec.percu)}), plus les repas fournis par les parents (${eur(m.dec.meals)}), avantage en nature.`]
        : [h("b", { text: "Ne pas modifier le montant prérempli." }), ` Il devrait être proche de ${eur(m.dec.percu)}, salaires et indemnités. S'il est différent, comparer les fiches de paie avec la synthèse mensuelle.`],
      [h("b", { text: `Reporter ${eur(abatt)}` }), " dans le cadre « Abattement forfaitaire » (case ", box("1GA"), ", ou ", box("1HA") , ` si l'assistante maternelle est le second nom de la déclaration).${m.meals ? "" : " C'est le seul montant à saisir."}`],
      [h("b", { text: `Contrôler le résultat après abattement : ${eur(m.dec.imposable)}` }), " en case ", box("1AJ"), " (ou ", box("1BJ"), ")."]
    ] : [
      [h("b", { text: `Remplacer le montant prérempli par ${eur(without)}.` }), " Salaire sans les indemnités, en case ", box("1AJ"), " (ou ", box("1BJ"), ")."],
      [h("b", { text: "Laisser vide" }), " la case de l'abattement (", box("1GA"), " ou ", box("1HA"), ")."]
    ];
    const top = Math.max(m.imposable, without, 1);
    const bar = (label, v, best) => h("div", { class: "cmp" + (best ? " best" : "") }, [h("span", null, [label, h("b", { class: "num", text: eur(v) })]), h("i", { style: `width:${Math.max(1, v / top * 100)}%` })]);
    return h("div", { class: "declare has-side" }, [h("div", { class: "dmain" }, [
      h("h2", { text: `Déclaration ${m.year + 1} : ${win ? "avec" : "sans"} abattement` }),
      h("p", { text: `Revenus de ${m.year}. Option la plus avantageuse.` }),
      h("ol", { class: "todo-declare" }, steps.filter(Boolean).map((x) => h("li", null, x))),
      win ? h("p", { class: "small", text: `Déclaration papier : reporter ${eur(m.dec.imposable)} en 1AJ (ou 1BJ) et ${eur(abatt)} en 1GA (ou 1HA).` }) : null,
      m.viewing ? null : h("div", null, h("button", { type: "button", class: "btn on-accent", text: "Marquer comme déclarée", on: { click: () => handlers.onDeclared(true) } }))
    ]), h("div", { class: "dside" }, [h("b", { text: "Montant imposable" }), bar("Avec l'abattement", m.dec.imposable, win), bar("Sans l'abattement", without, !win),
      h("p", { class: "small", text: "Sans l'abattement, les indemnités ne se déclarent pas." })])]);
  }

  function lockedCard(m, handlers) {
    return h("div", { class: "card locked" }, [
      h("h2", { text: `Année ${m.year} déclarée` }),
      h("p", null, ["Reste imposable : ", h("b", { class: "num", text: eur(m.dec.imposable) }), ", après ", h("b", { class: "num", text: eur(m.dec.abatt) }), " d'abattement."]),
      h("p", { class: "small muted", text: "Année verrouillée : consultation et impression uniquement." }),
      m.viewing ? null : h("div", null, h("button", { type: "button", class: "btn", text: `Rouvrir l'année ${m.year}`, on: { click: () => handlers.onDeclared(false) } }))
    ]);
  }

  function compareCard(m) {
    const withAbatt = m.imposable;
    const without = m.net;
    const win = withAbatt <= without;
    return h("div", { class: "card" }, [
      h("h3", { text: m.doneCount === 12 ? "Comparaison" : "Comparaison provisoire" }),
      h("div", { class: "compare" }, [
        h("div", { class: "regime" + (win ? " is-win" : "") }, [h("b", { text: "Avec l'abattement" }), h("span", { class: "v num", text: F.euro(withAbatt) }),
          h("span", { class: "small muted", text: "Salaires + indemnités, moins l'abattement." })]),
        h("div", { class: "regime" + (!win ? " is-win" : "") }, [h("b", { text: "Sans l'abattement" }), h("span", { class: "v num", text: F.euro(without) }),
          h("span", { class: "small muted", text: "Salaires seuls (net imposable), indemnités non déclarées." })])
      ]),
      h("p", { class: "small muted", text: "Le montant le plus faible est le plus avantageux." })
    ]);
  }

  /**
   * @param {Object} m - modèle (cf. app/ctrl/year.js)
   * @param {{onYear, onMonth, onDeclared, onPrepare, onPrintYear, onPrintDossier}} handlers
   * @returns {Node[]}
   */
  R.declareParts = { progressCard, declareCard, lockedCard, compareCard };
})();
