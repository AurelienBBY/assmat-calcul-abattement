/* storage/fiches.js — Maquette : documents du mois gardés en mémoire
   (fiche de présence recto et verso). Dessinés à la demande. */
(function () {
  "use strict";
  const S = window.ABMAT.storage;
  const store = new Map();
  const F = S.fiches = {};
  const draw = (key) => window.DEMO.drawFiche(key);
  F.key = (year, m, side) => `${year}-${String(m + 1).padStart(2, "0")}:${side}`;
  const demoHas = (key) => Boolean(window.DEMO.truth[key.slice(0, 7)]) && !window.DEMO.missing.has(key);
  /** Le document existe-t-il ? (sans le charger) */
  F.has = (year, m, side) => { const k = F.key(year, m, side); return store.has(k) ? Boolean(store.get(k)) : demoHas(k); };
  F.get = async (key) => {
    if (!store.has(key) && demoHas(key)) store.set(key, await draw(key));
    const blob = store.get(key);
    return blob ? { key, blob } : null;
  };
  F.put = async (key, blob) => { store.set(key, blob); };
  F.dump = () => Array.from(store.entries());
  F.load = (l) => { store.clear(); l.forEach(([k, v]) => store.set(k, v)); };
  F.remove = (key) => F.put(key, null);
  F.eraseYear = async (year) => { ["recto", "verso"].forEach((s) => { for (let m = 0; m < 12; m++) store.set(F.key(year, m, s), null); }); };
})();
