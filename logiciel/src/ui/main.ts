import { mount } from "svelte";
import App from "./App.svelte";
const cible = document.getElementById("app");
if (!cible) throw new Error("Page incomplète : #app manquant.");
export default mount(App, { target: cible });
