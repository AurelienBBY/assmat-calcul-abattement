import { mount } from "svelte";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { stockageTauri } from "../stockage/tauri.ts";
import { stockageMemoire } from "../stockage/memoire.ts";
import { copiesTauri } from "../stockage/copies-tauri.ts";
import { copiesMemoire } from "../stockage/copies-memoire.ts";
import { lireDate } from "../core/types.ts";
import { dossierExemple } from "../exemple/exemple.ts";
import App from "./App.svelte";
import { cadreDe, poserCadre } from "./cadre.ts";
import { peutQuitter } from "./composants/index.ts";
import { suivreDemandes } from "./copies/demande.svelte.ts";
import { Etat } from "./etat.svelte.ts";
import "./styles/index.css";

const cible = document.getElementById("app");
if (!cible) throw new Error("Page incomplète : #app manquant.");
// Hors de la fenêtre du logiciel (navigateur, pendant le développement), rien n'est gardé.
if (!("__TAURI_INTERNALS__" in window) && !import.meta.env.DEV) throw new Error("Cette page ne s'ouvre que dans le logiciel.");
// Essais dans un navigateur : /?date=2027-01-05 ouvre l'exemple de la maquette, ce jour-là.
const date = import.meta.env.DEV ? new URLSearchParams(location.search).get("date") : null, jour = date ? lireDate(date) : null;
const horloge = jour ? () => new Date(`${jour}T10:12:00`) : () => new Date(), essai = jour || !("__TAURI_INTERNALS__" in window) ? stockageMemoire(...(jour ? [dossierExemple(jour)] : [])) : null;
const outils = {
  documents: null,
  // Ligne laissée entre les deux : un lot remplit chacune.
  misesAJour: null
};
const etat = essai ? new Etat(essai, horloge, copiesMemoire(essai, horloge), outils) : new Etat(stockageTauri(), horloge, copiesTauri(), outils);
suivreDemandes(etat);
// Essais dans un navigateur : &cadre=mac ou &cadre=boutons.
const cadre = import.meta.env.DEV ? new URLSearchParams(location.search).get("cadre") : null;
poserCadre(cadre === "mac" || cadre === "boutons" ? cadre : cadreDe(navigator.userAgent, "__TAURI_INTERNALS__" in window));
if (import.meta.env.DEV) Object.assign(window, { etat });
// La fenêtre ne se ferme qu'une fois la dernière saisie enregistrée ; au bout de 5 s, elle se ferme quand même.
// Un texte non compris la retient une seule fois : on revient au champ, la demande suivante ferme.
let retenue = false;
if ("__TAURI_INTERNALS__" in window) void getCurrentWindow().onCloseRequested(async (e) => {
  if (!retenue && !peutQuitter()) { retenue = true; e.preventDefault(); return; }
  await Promise.race([etat.terminer(), new Promise((r) => { setTimeout(r, 5000); })]); });
export default mount(App, { target: cible, props: { etat } });
