/** Page de contrôle des composants, servie par `npm run dev` à l'adresse /vitrine.html. Absente du logiciel construit. */
import { mount } from "svelte";
import "../styles/index.css";
import Vitrine from "./Vitrine.svelte";

const cible = document.getElementById("app");
if (!cible) throw new Error("Page incomplète : #app manquant.");
export default mount(Vitrine, { target: cible });
