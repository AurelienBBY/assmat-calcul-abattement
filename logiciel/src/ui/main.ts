import { mount } from "svelte";
import { stockageTauri } from "../stockage/tauri.ts";
import { stockageMemoire } from "../stockage/memoire.ts";
import App from "./App.svelte";
import { Etat } from "./etat.svelte.ts";
import "./styles/index.css";

const cible = document.getElementById("app");
if (!cible) throw new Error("Page incomplète : #app manquant.");
// Hors de la fenêtre du logiciel (navigateur, pendant le développement), rien n'est gardé.
if (!("__TAURI_INTERNALS__" in window) && !import.meta.env.DEV) throw new Error("Cette page ne s'ouvre que dans le logiciel.");
const stockage = "__TAURI_INTERNALS__" in window ? stockageTauri() : stockageMemoire();
export default mount(App, { target: cible, props: { etat: new Etat(stockage) } });
