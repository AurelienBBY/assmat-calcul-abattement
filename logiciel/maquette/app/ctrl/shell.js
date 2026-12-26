/* ============================================================================
   app/ctrl/shell.js — Coque : onglets, rendu, bulles d'aide
   ----------------------------------------------------------------------------
   A.go(onglet) change d'onglet, A.render() redessine l'écran courant :
   la mise en route (plein écran) si elle est ouverte, sinon l'onglet, avec
   sa bulle d'aide tant qu'elle n'a pas été lue (« Compris »). Le champ qui
   avait le focus le retrouve.
   ========================================================================== */

(function () {
  "use strict";

  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const S = window.ABMAT.storage;

  if (!A) {
    throw new Error("app/ctrl/ctx.js, render/tip.js et storage/device.js doivent être chargés avant app/ctrl/shell.js.");
  }

  const TABS = ["home", "month", "years", "settings"];

  A.go = function go(tab, opts) {
    if (!TABS.includes(tab)) throw new Error(`A.go : onglet inconnu « ${tab} ».`);
    Object.assign(A.state, opts || {}, { tab });
    if (tab !== "settings") A.profileEdit = null;
    const shown = tab === "month" && A.state.from === "years" ? "years" : tab;
    document.querySelectorAll("[data-tab]").forEach((b) => {
      if (b.dataset.tab === shown) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    A.render();
    window.scrollTo(0, 0);
  };

  /** Redessine l'écran courant ; le champ qui avait le focus le retrouve. */
  A.render = function render() {
    const main = document.getElementById("main");
    // Le champ en cours garde ce qui y est tapé, même si l'écran se redessine entre deux touches.
    const act = document.activeElement;
    const typed = act && act.type === "text" && main.contains(act) && (act.dataset.v0 === undefined || act.value !== act.dataset.v0) ? { v: act.value, a: act.selectionStart, b: act.selectionEnd } : null;
    const focusId = document.activeElement && main.contains(document.activeElement) ? document.activeElement.id : "";
    const st = A.state;
    const y0 = window.scrollY;
    const g0 = main.querySelector(".g-wrap"), x0 = g0 ? g0.scrollLeft : 0, h0 = st.half;
    const review = false;
    R.clear(main);
    document.body.classList.remove("is-wide");
    // Mise en route et vérification du mois : plein écran, sans les onglets.
    document.body.classList.toggle("is-focus", st.onboarding || review);
    if (st.onboarding) {
      A.renderOnboarding(main);
    } else {
      if (st.viewing) main.appendChild(A.backup.viewingBar());
      if (st.banner) main.appendChild(A.backup.buildBanner(st.banner));
      A.views[st.tab].render(main);
      // Consultation d'une sauvegarde : ces deux onglets ne servent qu'à saisir.
      if (st.viewing && (st.tab === "settings" || st.tab === "home")) Array.from(main.children).slice(1).forEach((el) => { el.inert = true; });
    }
    const g1 = main.querySelector(".g-wrap"); if (g1 && x0 && h0 === st.half) g1.scrollLeft = x0;
    if (window.scrollY !== y0) window.scrollTo(0, y0); // la page ne saute pas
    A.backup.refreshPill();
    A.updates.badge();
    const again = focusId ? document.getElementById(focusId) : null;
    if (again) {
      again.focus({ preventScroll: true });
      if (typed && again.type === "text") { again.value = typed.v; again.setSelectionRange(typed.a, typed.b); }
    }
  };
})();
