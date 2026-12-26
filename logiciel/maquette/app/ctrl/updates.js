/* app/ctrl/updates.js — Mises à jour (A.updates). Vérification au démarrage et à la demande,
   pastille sur « Paramètres », sauvegarde avant installation. Maquette : rien n'est téléchargé. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const h = R.h;
  const st = { version: "1.0.0", next: { version: "1.1.0", date: "4 janvier 2027", notes: ["Montant des repas 2027", "Impression de la synthèse annuelle"] }, auto: true, checked: "aujourd'hui à 10h12", busy: false };
  const btn = (text, on, cls, id) => h("button", { type: "button", class: "btn " + (cls || ""), id, text, disabled: st.busy, on: { click: on } });

  function badge() {
    document.querySelectorAll('[data-tab="settings"]').forEach((b) => {
      const old = b.querySelector(".upd"); if (old) old.remove();
      if (st.next) b.appendChild(h("span", { class: "upd" }, h("span", { class: "sr", text: "Mise à jour disponible" })));
    });
  }
  function check() {
    st.busy = true; A.render();
    setTimeout(() => { st.busy = false; st.checked = "à l'instant"; A.render(); R.toast(st.next ? `Version ${st.next.version} disponible.` : "Le logiciel est à jour."); }, 900);
  }
  function install() {
    R.openSheet({ title: `Installer la version ${st.next.version} ?`, body: [
      h("p", { text: "Le logiciel redémarre. Les données saisies sont conservées." }),
      h("div", { class: "row" }, [btn("Installer et redémarrer", () => { R.closeSheet(); st.version = st.next.version; st.next = null; badge(); A.render(); R.toast(`Version ${st.version} installée. Simulation : aucun téléchargement dans cette maquette.`); }, "btn-primary", "upd-go"), btn("Plus tard", R.closeSheet, "btn-quiet")])] });
  }
  A.updates = {
    get available() { return st.next ? st.next.version : null; },
    badge,
    card: () => h("div", { class: "psub" }, [h("h3", { text: "Mises à jour" }),
      st.next ? h("div", { class: "updbox" }, [h("div", null, [h("b", { text: `Version ${st.next.version} disponible` }), h("ul", null, st.next.notes.map((t) => h("li", { text: t })))]), btn("Installer…", install, "btn-primary", "upd-install")]) : h("p", { class: "saved" }, [R.icon("check"), h("b", { text: "Le logiciel est à jour" })]),
      h("dl", { class: "kv num" }, [["Version installée", st.version], ["Dernière vérification", st.checked]].map(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })])),
      h("div", { class: "row" }, [btn(st.busy ? "Vérification…" : "Rechercher une mise à jour", check, "", "upd-check"),
        h("label", { class: "chk" }, [h("input", { type: "checkbox", id: "upd-auto", checked: st.auto, on: { change: (e) => { st.auto = e.target.checked; } } }), "Vérifier à chaque démarrage"])]),
      h("p", { class: "small muted", text: "L'installation n'est jamais lancée sans accord. Aucune donnée saisie n'est transmise." })])
  };
})();
