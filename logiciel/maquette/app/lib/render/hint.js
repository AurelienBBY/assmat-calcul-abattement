/* render/hint.js — Une explication rangée derrière un « ? » (R.titleHint) */
(function () {
  "use strict";
  const R = window.ABMAT.render;
  const h = R.h;
  R.hint = function hint(text) {
    const p = h("p", { class: "small muted hint-text", hidden: true, text });
    const b = h("button", { type: "button", class: "hint", "aria-label": "Explication", "aria-expanded": "false", text: "?",
      on: { click: () => { p.hidden = !p.hidden; b.setAttribute("aria-expanded", String(!p.hidden)); } } });
    return { b, p };
  };
  R.titleHint = function titleHint(tag, title, text) {
    const k = R.hint(text);
    return [h("div", { class: "th" }, [h(tag, { text: title }), k.b]), k.p];
  };
})();
