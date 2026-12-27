/*
 * La fenêtre n'a plus la barre du système : si le logiciel ne démarre pas, il faut quand même pouvoir la fermer.
 * Fichier à part, sans rien d'autre : il marche même quand le reste est en panne.
 */
setTimeout(function () {
  var app = document.getElementById("app");
  if (!app || app.childElementCount || !window.__TAURI_INTERNALS__) return;
  var texte = document.createElement("p"), bouton = document.createElement("button");
  texte.setAttribute("role", "alert");
  texte.textContent = "Le logiciel n'a pas pu démarrer. Les données n'ont pas été modifiées. Fermez-le, puis rouvrez-le.";
  bouton.textContent = "Fermer";
  bouton.onclick = function () { window.__TAURI_INTERNALS__.invoke("plugin:window|destroy", { label: "main" }); };
  app.style.cssText = "padding:3rem;font:1.1rem sans-serif";
  app.append(texte, bouton);
}, 8000);
