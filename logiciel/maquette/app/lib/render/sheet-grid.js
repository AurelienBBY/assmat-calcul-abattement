/* render/sheet-grid.js — La grille du mois, comme la fiche de présence papier :
   les jours en colonnes, arrivée et départ de chaque enfant en lignes.
   Clavier : Tab ou → jour suivant, Entrée ou ↓ case du dessous. */
(function () {
  "use strict";
  const R = window.ABMAT.render;
  const U = window.ABMAT.utils;
  const h = R.h;
  const F = R.fmt;

  /** « 8h30 », « 8:30 », « 830 », « 8 » → "08:30" ; "" = vide ; null = pas compris. */
  R.parseHour = function parseHour(text) {
    const t = String(text).trim().toLowerCase().replace(/\s+/g, "");
    if (!t) return "";
    const m = /^(\d{1,2})(?:[h:.,](\d{2})?)?$/.exec(t) || /^(\d{1,2})(\d{2})$/.exec(t);
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2] || 0);
    return a < 24 && b < 60 ? `${U.pad2(a)}:${U.pad2(b)}` : null;
  };

  function move(e, row, col) {
    const table = e.target.closest("table");
    const step = (dr, dc) => {
      let r = row + dr, c = col + dc;
      for (let i = 0; i < 60; i++) {
        const el = table.querySelector(`[data-rc="${r}-${c}"]`);
        if (el) { el.focus(); return true; }
        if (dr) { r += dr; if (r < 0 || r > 20) { if (dr < 0) return false; r = 0; c += 1; } } else c += dc;
        if (c < 1 || c > 31) return false;
      }
      return false;
    };
    const el = e.target;
    // Fin de ligne : on passe à l'autre moitié du mois sans lâcher le clavier.
    const edge = (dir) => { const cols = Array.from(table.querySelectorAll(`[data-rc^="${row}-"]`)).map((x) => Number(x.dataset.rc.split("-")[1])); return (dir > 0 ? Math.max(...cols) === col : Math.min(...cols) === col) && table.edge(dir, row, el); };
    if (e.key === "Escape") { e.preventDefault(); el.value = el.dataset.v0 || ""; el.select(); return; }
    if (e.key === "Tab") { // jour par jour, en colonne
      const at = (x) => { const [r, c] = x.dataset.rc.split("-").map(Number); return c * 100 + r; }, here = col * 100 + row, dir = e.shiftKey ? -1 : 1;
      const l = Array.from(table.querySelectorAll("input[data-rc]")).filter((x) => !x.dataset.rc.startsWith("0-") && (at(x) - here) * dir > 0).sort((a, b) => (at(a) - at(b)) * dir);
      if (l.length) { e.preventDefault(); l[0].focus(); } else if (table.edge(dir, dir > 0 ? 1 : Math.max(1, row), el)) e.preventDefault();
      return;
    }
    const all = el.selectionStart === 0 && el.selectionEnd === el.value.length;
    if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); if (!step(1, 0)) el.blur(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1, 0); }
    else if (e.key === "ArrowRight" && (all || el.selectionEnd === el.value.length)) { e.preventDefault(); if (!edge(1)) step(0, 1); }
    else if (e.key === "ArrowLeft" && (all || el.selectionStart === 0)) { e.preventDefault(); if (!edge(-1)) step(0, -1); }
  }

  // Codes saisis dans la grille. Assistante maternelle : toute la journée ; enfant : lui seul.
  const plain = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.]/g, "").trim();
  const stay = (el) => setTimeout(() => { if (document.contains(el)) { el.focus(); el.select(); } }, 0); // saisie refusée : on reste dans la case
  const MINE = { conge: "conges", conges: "conges", malade: "maladie", maladie: "maladie", arret: "maladie", formation: "formation", ca: "conges", am: "maladie", rtt: "rtt", fo: "formation", au: "autre" };
  const KID = { malade: "malade", conge: "conges", conges: "conges", em: "malade", ec: "conges", abs: "autre", absent: "autre", absente: "autre" };
  const KIDCODE = { malade: "EM", conges: "EC" };
  const KIDTEXT = { malade: "enfant malade", conges: "enfant en congé" };

  /** Ligne « Assistante maternelle » : CA, AM, RTT… ou vide. */
  function mineCell(d, hd) {
    if (d.closed === "ferie") return h("td", { class: "g-x ferie" }, h("small", { text: "Férié" }));
    const v = d.closed ? d.offText : "";
    return h("td", { class: d.closed ? "g-x off g-mine" : "" }, h("input", { id: `g-${d.iso}-am`, type: "text", autocomplete: "off", value: v, title: d.closed ? d.title : "", "aria-label": `Absence de l'assistante maternelle, ${F.dateLong(d.iso)}`, data: { rc: `0-${d.n}` }, on: {
      focus: (e) => { e.target.dataset.v0 = e.target.value; e.target.select(); }, keydown: (e) => move(e, 0, d.n),
      change: (e) => {
        const raw = plain(e.target.value);
        if (raw && !MINE[raw]) { e.target.value = v; stay(e.target); R.toast(KID[raw] ? "EM et EC se saisissent sur la ligne de l'enfant." : "Code non reconnu. Codes possibles : CA, AM, RTT, FO, AU."); return; }
        if (hd.onMine(d.iso, raw ? MINE[raw] : null) === false) { e.target.value = v; stay(e.target); }
      } } }));
  }

  function cell(d, kid, k, row, hd, full) {
    const show = (t) => (full ? t.replace(/^0/, "") : F.time(t)); // mois entier : « 17:30 », plus étroit
    const c = d.cells[kid.id] || { in: "", out: "", diff: {}, miss: null };
    if (d.closed) return h("td", { class: "g-x " + d.closed });
    if (d.forgot) return h("td", { class: "g-forgot" });
    if (c.multi) return h("td", null, k === "in" ? h("button", { type: "button", class: "g-btn", text: "2 fois", "aria-label": `${kid.name}, ${F.dateLong(d.iso)} : plusieurs horaires`, on: { click: () => hd.onDay(d.iso) } }) : null);
    const code = c.absent ? KIDCODE[c.motif] || "abs" : "";
    const v = code ? "" : c[k];
    const shown = () => (k === "in" ? code : "") || (v ? show(v) : "");
    return h("td", { class: (code ? "g-abs" : (c.miss === k ? "g-miss" : "")) + (!code && c.diff[k] ? " g-diff" : "") },
      h("input", { id: `g-${d.iso}-${kid.id.replace(/\s/g, "_")}-${k}`, type: "text", autocomplete: "off", value: shown(), title: code ? `${kid.name} : ${KIDTEXT[c.motif] || "absence"}` : "", placeholder: c.miss === k ? "?" : "",
        "aria-label": `${kid.name}, ${F.dateLong(d.iso)}, ${k === "in" ? "arrivée" : "départ"}`, data: { rc: `${row}-${d.n}` },
        on: {
          focus: (e) => { e.target.dataset.v0 = e.target.value; e.target.select(); },
          keydown: (e) => move(e, row, d.n),
          change: (e) => {
            const raw = e.target.value.trim().toLowerCase();
            const word = plain(raw);
            if (KID[word]) { hd.onAbsent(d.iso, kid, KID[word]); return; }
            if (MINE[word]) { e.target.value = shown(); stay(e.target); R.toast("CA, AM et RTT se saisissent sur la ligne « Ass. maternelle ». Pour un enfant : EM ou EC."); return; }
            const val = R.parseHour(raw);
            if (val === null) { e.target.value = shown(); stay(e.target); R.toast("Saisie non reconnue. Exemples : 8h30, EM (enfant malade), EC (enfant en congé)."); return; }
            hd.onTime(d.iso, kid, k, val);
          }
        } }));
  }

  /** @param {{days:Array, kids:Array<{id,name,relais}>}} m */
  R.buildSheetGrid = function buildSheetGrid(m, hd) {
    const dayHead = (d) => h("th", { scope: "col", class: [d.weekend ? "g-we" : "", d.issue ? "g-issue" : ""].join(" ") }, d.weekend && !d.open ? h("span", { text: String(d.n) })
      : h("button", { type: "button", class: "g-day", title: d.title || "Ouvrir la journée", "aria-label": `Ouvrir ${F.dateLong(d.iso)}${d.title ? `, ${d.title}` : ""}`, on: { click: () => hd.onDay(d.iso) } }, [h("small", { text: F.DAYS[d.dow].slice(0, m.full ? 2 : 3) }), h("b", { text: String(d.n) })]));
    const body = [];
    m.kids.forEach((kid, i) => ["in", "out"].forEach((k, j) => {
      body.push(h("tr", { class: j ? "g-last" : "" }, [
        j ? null : h("th", { scope: "row", rowSpan: 2, class: "g-name" }, [kid.name, kid.relais ? h("small", { text: "relais" }) : null]),
        h("th", { scope: "row", class: "g-ad", text: j ? "Départ" : "Arrivée" }),
        m.days.map((d) => (d.weekend && !d.open ? h("td", { class: "g-we" }) : cell(d, kid, k, i * 2 + j + 1, hd, m.full)))
      ]));
    }));
    const line = (label, cls, f) => h("tr", { class: cls }, [h("th", { scope: "row", colSpan: 2, class: "g-name", text: label }), m.days.map((d) => (d.weekend && !d.open ? h("td", { class: "g-we" }) : f(d)))]);
    const table = h("table", { class: `grid num${m.full ? " is-full" : ""}` }, [
      h("thead", null, h("tr", null, [h("td", { colSpan: 2 }), m.days.map(dayHead)])),
      h("tbody", null, [line(m.full ? "Ass. mat." : "Ass. maternelle", "g-line g-last", (d) => mineCell(d, hd)), body,
        line("Réunion", "g-line", (d) => h("td", { class: d.closed ? "g-x " + d.closed : "" }, d.meeting ? h("button", { type: "button", class: "g-btn", text: d.meeting, on: { click: () => hd.onDay(d.iso) } })
          : (d.forgot || d.closed ? null : h("button", { type: "button", class: "g-add", text: "+", "aria-label": `Ajouter une réunion, ${F.dateLong(d.iso)}`, title: "Ajouter une réunion", on: { click: () => hd.onDay(d.iso) } })))),
        line("Heures sup.", "g-line g-hs", (d) => h("td", null, d.forgot ? h("button", { type: "button", class: "g-fill", text: "Remplir", title: "Appliquer l'horaire habituel", on: { click: () => hd.onUsual(d.iso) } }) : (d.due ? h("b", { text: `+${F.hm(d.due)}` }) : null)))
      ])
    ]);
    table.edge = hd.onEdge;
    return h("div", { class: "g-wrap" }, table);
  };
})();
