import { mount } from "svelte";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { stockageTauri } from "../stockage/tauri.ts";
import { stockageMemoire } from "../stockage/memoire.ts";
import App from "./App.svelte";
import { peutQuitter } from "./composants/index.ts";
import { Etat } from "./etat.svelte.ts";
import "./styles/index.css";

const cible = document.getElementById("app");
if (!cible) throw new Error("Page incomplète : #app manquant.");
// Hors de la fenêtre du logiciel (navigateur, pendant le développement), rien n'est gardé.
if (!("__TAURI_INTERNALS__" in window) && !import.meta.env.DEV) throw new Error("Cette page ne s'ouvre que dans le logiciel.");
const stockage = "__TAURI_INTERNALS__" in window ? stockageTauri() : stockageMemoire();
const etat = new Etat(stockage);
// La fenêtre ne se ferme qu'une fois la dernière saisie enregistrée ; au bout de 5 s, elle se ferme quand même.
// Un texte non compris la retient une seule fois : on revient au champ, la demande suivante ferme.
let retenue = false;
if ("__TAURI_INTERNALS__" in window) void getCurrentWindow().onCloseRequested(async (e) => {
  if (!retenue && !peutQuitter()) { retenue = true; e.preventDefault(); return; }
  await Promise.race([etat.terminer(), new Promise((r) => { setTimeout(r, 5000); })]); });
export default mount(App, { target: cible, props: { etat } });
