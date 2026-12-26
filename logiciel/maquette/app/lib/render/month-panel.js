/* ============================================================================
   render/month-panel.js — Mon mois : en-tête, 3 étapes, résultat
   ----------------------------------------------------------------------------
   Étapes : 1. vérifier les jours, 2. recopier la fiche de paie, 3. terminer.
   Les montants se tapent comme sur la fiche (« 1 850,40 ») : U.parseMoneyFR.
   ========================================================================== */

(function () {
  "use strict";

  const R = window.ABMAT && window.ABMAT.render;
  const U = window.ABMAT && window.ABMAT.utils;

  if (!R || !R.fmt || !U) {
    throw new Error("render/format.js doit être chargé avant render/month-panel.js.");
  }
  const h = R.h;
  const F = R.fmt;

  R.STATUS_LABELS = { running: "Mois en cours", future: "À venir", empty: "Vide", check: "Présences à valider", pay: "Salaire à saisir", ready: "Prêt à clôturer", done: "Clôturé" };

  /**
   * Champ montant avec retour « Valeur retenue : … ».
   * @param {{id, label, help, value:number|null, placeholder, unit, describe?:(v)=>{text, warn}}} f
   * @param {(value:number|null)=>void} onValue - à chaque frappe valide (null = vide)
   * @param {()=>void} [onCommit] - quand on quitte le champ
   */
  R.moneyField = function moneyField(f, onValue, onCommit) {
    const describe = f.describe || ((v) => ({ text: `Montant lu : ${F.euro(v)}`, warn: false }));
    const out = h("span", { class: "parsed", "aria-live": "polite" });
    const show = (v) => { const d = describe(v); out.textContent = d.text; out.classList.toggle("err", d.warn); };
    const input = h("input", {
      id: f.id, type: "text", inputmode: "decimal", autocomplete: "off", placeholder: `ex. ${f.placeholder}`,
      value: f.value === null ? "" : f.value.toFixed(2).replace(".", ","),
      on: {
        input: (e) => {
          const r = U.parseMoneyFR(e.target.value);
          if (r.status === "invalid") { out.textContent = `Montant non valide. Exemple : ${f.placeholder}`; out.classList.add("err"); return; }
          if (r.status === "empty") { out.textContent = ""; out.classList.remove("err"); onValue(null); return; }
          show(r.value);
          onValue(r.value);
        },
        change: () => { if (onCommit) onCommit(); }
      }
    });
    if (f.value !== null) show(f.value);
    return h("div", { class: "field" }, [
      h("label", { htmlFor: f.id, text: f.label }),
      f.help ? h("span", { class: "help", text: f.help }) : null,
      h("div", { class: "money" }, [input, h("span", { "aria-hidden": "true", text: f.unit || "€" })]),
      out
    ]);
  };

  /** Flèches mois précédent / suivant, titre, état du mois. */
  R.buildMonthHead = function buildMonthHead(m, handlers) {
    return h("div", { class: "month-head" }, [
      h("button", { type: "button", class: "nav-btn", "aria-label": "Mois précédent", on: { click: () => handlers.onGo(-1) } }, R.icon("prev")),
      h("h2", null, h("button", { type: "button", class: "month-pick", title: "Choisir un mois", "aria-haspopup": "dialog", on: { click: () => window.ABMAT.app.pickMonth() } }, [`${F.cap(F.monthName(m.monthIndex))} ${m.year}`, h("i", { "aria-hidden": "true" })])),
      h("button", { type: "button", class: "nav-btn", "aria-label": "Mois suivant", on: { click: () => handlers.onGo(1) } }, R.icon("next")),
      h("span", { class: "chip " + m.status, text: R.STATUS_LABELS[m.status] })
    ]);
  };

  function step(n, done, title, text, content) {
    return h("div", { class: "step" + (done ? " is-done" : "") }, [
      h("span", { class: "mk", "aria-hidden": "true", text: done ? "✓" : String(n) }),
      h("div", { class: "body" }, [h("b", { text: title }), text ? h("p", { text }) : null, content])
    ]);
  }

  /** « 1h30 », « 1,5 », « 90 min », « 0 » → minutes ; null = vide ; NaN = pas compris. */
  R.parseDuration = function parseDuration(text) {
    const t = String(text).trim().toLowerCase().replace(/\s+/g, "").replace(",", ".");
    if (!t) return null;
    let m = /^(\d+)h(\d{1,2})?(?:min)?$/.exec(t) || /^(\d+):(\d{2})$/.exec(t);
    if (m) return Number(m[1]) * 60 + Number(m[2] || 0);
    m = /^(\d+)min$/.exec(t);
    if (m) return Number(m[1]);
    return /^\d+(\.\d+)?$/.test(t) ? Math.round(Number(t) * 60) : NaN;
  };

  function hoursField(value, onValue, onCommit) {
    const out = h("span", { class: "parsed", "aria-live": "polite", text: value === null ? "" : `Valeur retenue : ${value ? F.dur(value) : "0 h"}` });
    return h("div", { class: "field" }, [
      h("label", { htmlFor: "f-hs", text: "Total transmis par la crèche" }),
      h("span", { class: "help", text: "Saisir 0 si aucune" }),
      h("div", { class: "money" }, [h("input", { id: "f-hs", type: "text", autocomplete: "off", placeholder: "ex. 1h30 ou 1,5",
        value: value === null ? "" : (value ? F.hm(value) : "0"),
        on: { input: (e) => {
          const v = R.parseDuration(e.target.value);
          out.classList.toggle("err", Number.isNaN(v));
          if (Number.isNaN(v)) { out.textContent = "Durée non valide. Exemple : 1h30"; return; }
          out.textContent = v === null ? "" : `Valeur retenue : ${v ? F.dur(v) : "0 h"}`;
          onValue(v);
        }, change: onCommit } })]),
      out
    ]);
  }

  R.hoursField = hoursField;

  /** Résultat du mois : l'abattement d'abord, c'est le chiffre du mois. */
  R.buildMonthResult = function buildMonthResult(m, handlers) {
    return h("div", { class: "card" }, [
      R.titleHint("h3", `Abattement ${/^[ao]/.test(F.monthName(m.monthIndex)) ? "d'" : "de "}${F.monthName(m.monthIndex)}`, `SMIC horaire du mois : ${F.euro(m.smic)}. Une journée de 8 h ou plus donne ${F.euro(m.forfait)} par enfant ; en dessous, c'est proportionnel.${m.majo ? ` Enfant majoré : ${F.euro(Math.round(m.forfait * 400 / 3) / 100)}.` : ""}`),
      h("div", { class: "big num", text: F.euro(m.abatt) }),
      h("dl", { class: "kv num" }, m.payDone ? [
        h("dt", { text: m.meals ? "Perçu, repas compris" : "Perçu (salaire et indemnités)" }), h("dd", { text: F.euro(m.percu) }),
        h("dt", { text: "Reste imposable" }), h("dd", { text: F.euro(m.apres) })
      ] : [h("dt", { text: "Reste imposable" }), h("dd", { text: "après saisie du salaire" })]),
      m.issueCount ? h("p", { class: "warn-line", text: `Provisoire : ${F.plural(m.issueCount, "jour")} à compléter.` }) : null
    ]);
  };
})();
