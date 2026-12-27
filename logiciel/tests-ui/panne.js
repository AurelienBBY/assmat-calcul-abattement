/** Le vrai App, avec un stockage en mémoire qui tombe en panne sur demande : `essai.echecs` (écritures) et `essai.lecture`. */
import { mount } from "svelte";
import { dossierVide } from "../src/core/modele.ts";
import { ErreurStockage } from "../src/stockage/contrat.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import App from "../src/ui/App.svelte";
import { Etat } from "../src/ui/etat.svelte.ts";
import "../src/ui/styles/index.css";

// Un nom suffit : la première ouverture est derrière nous, sauf après un écran d'arrêt.
const vrai = stockageMemoire(new URLSearchParams(location.search).get("lecture") ? undefined : { ...dossierVide(), nom: "Martin" });
const essai = { echecs: [], lecture: new URLSearchParams(location.search).get("lecture"), disque: () => vrai.lireDossier(), etat: null };
const panne = (f) => async (...a) => { if (essai.echecs.shift()) throw new ErreurStockage("disque-plein", "Le disque est plein."); return f(...a); };
essai.etat = new Etat({
  ...vrai, ecrireIdentite: panne(vrai.ecrireIdentite), ecrireReglages: panne(vrai.ecrireReglages),
  lireDossier: async () => { if (essai.lecture) throw new ErreurStockage(essai.lecture, "Les données sont illisibles."); return vrai.lireDossier(); },
});
window.essai = essai;
mount(App, { target: document.getElementById("app"), props: { etat: essai.etat } });
