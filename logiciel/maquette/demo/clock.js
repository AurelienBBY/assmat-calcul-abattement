/* Maquette : date fixe (mardi 5 janvier 2027, 10 h 12) et stockage en mémoire.
   Recharger la page remet les données fictives de départ. */
(function () {
  "use strict";
  const Real = Date;
  const start = Real.now();
  const base = new Real(2027, 0, 5, 10, 12).getTime();
  const now = () => base + (Real.now() - start);
  class DemoDate extends Real {
    constructor(...a) { if (a.length) super(...a); else super(now()); }
    static now() { return now(); }
  }
  window.Date = DemoDate;
  const map = new Map();
  const mem = {
    getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    key: (i) => Array.from(map.keys())[i] || null,
    clear: () => map.clear(),
    get length() { return map.size; }
  };
  Object.defineProperty(window, "localStorage", { value: mem, configurable: true });
  window.DEMO = {};
})();
