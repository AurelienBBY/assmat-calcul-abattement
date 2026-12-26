/* app/ctrl/backup.js — Sauvegarde (A.backup) : tout est sur l'ordinateur ; une action, « Faire une copie ».
   Maquette : aucun fichier n'est vraiment écrit ni lu. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const h = R.h;
  const btn = (text, onClick, cls) => h("button", { type: "button", class: "btn " + (cls || ""), text, on: { click: onClick } });
  let dirty = false, fresh = false;
  const last = () => (A.away() ? `Dernière copie : ${R.fmt.dateLong(A.away())}.` : "Aucune copie pour l'instant.");

  function copy() {
    A.setAway();
    R.openSheet({ title: "Copie faite", body: [h("p", { text: "Une copie sur une clé USB protège d'une panne de l'ordinateur." }), h("p", { class: "small muted", text: "Maquette : aucun fichier n'est créé." }), h("div", { class: "row" }, btn("Terminé", () => { R.closeSheet(); A.render(); }, "btn-primary"))] });
  }
  const actions = () => h("div", { class: "row" }, [h("button", { type: "button", class: "btn btn-primary", on: { click: copy } }, [R.icon("disk"), "Faire une copie"]), btn("Ouvrir une copie", A.openAbbmat)]);
  const body = () => [h("p", { text: `Tout est enregistré sur cet ordinateur. ${last()}` }), actions()];

  function stopViewing() { A.state.viewing = false; A.go("home"); }

  /** Ouvrir une copie (ou double-clic sur le fichier) : on regarde d'abord, on ne remplace jamais sans demander. */
  A.openAbbmat = function openAbbmat() {
    const sheet = R.openSheet({ title: "Copie du 31 décembre 2026", body: [] });
    const first = () => sheet.setBody([h("p", { text: "Années 2025 et 2026." }), h("div", { class: "row" }, [btn("Regarder", () => { A.state.viewing = true; R.closeSheet(); A.go("years"); }, "btn-primary"), btn("Remplacer les données actuelles", confirm)])]);
    const confirm = () => sheet.setBody([h("p", null, h("b", { text: "Remplacer les données actuelles par cette copie ?" })), h("p", { text: "Les saisies faites depuis le 31 décembre 2026 seront perdues." }), h("div", { class: "row" }, [btn("Annuler", first, "btn-primary"), btn("Remplacer", () => { R.closeSheet(); R.toast("Maquette : rien n'a été remplacé."); })])]);
    first();
  };

  A.backup = {
    init() {},
    fresh(v) { if (v !== undefined) fresh = v; return fresh; },
    dirty(v) { if (v !== undefined) dirty = v; return dirty; },
    changed() { dirty = true; },
    mergeFolder() {},
    refreshPill() {},
    after() {},
    copy, last,
    openMenu: () => R.openSheet({ title: "Sauvegarde", body: body() }),
    buildProfileCard: () => h("div", { class: "psub" }, [h("h3", { text: "Sauvegarde" }), body()]),
    viewingBar: () => h("div", { class: "card viewing", role: "status" }, [h("p", null, [h("b", { text: "Copie du 31 décembre 2026." }), " Lecture seule."]), btn("Fermer la copie", stopViewing)])
  };
})();
