/** Sur l'exemple du 5 janvier 2027 : le vrai App avec `?app`, sinon la fiche du jour en grand, seule (la vue qui l'utilise est du lot 5). */
import { mount } from "svelte";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import App from "../src/ui/App.svelte";
import { Etat } from "../src/ui/etat.svelte.ts";
import "../src/ui/styles/index.css";
import Large from "./lot4Large.svelte";

const etat = new Etat(stockageMemoire(dossierExemple("2027-01-05")), () => new Date("2027-01-05T10:12:00"));
window.etat = etat;
const target = document.getElementById("app");
if (new URLSearchParams(location.search).has("app")) mount(App, { target, props: { etat } });
else {
  await etat.ouvrir();
  etat.saisie.ouvrir(2026, 12, "presences", "2026-12-09");
  mount(Large, { target, props: { etat } });
}
