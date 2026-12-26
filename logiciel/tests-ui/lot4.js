/** La fiche du jour en grand (`large`), seule, sur l'exemple. La vue « jour par jour » qui l'utilise est du lot 5. */
import { mount } from "svelte";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import { Etat } from "../src/ui/etat.svelte.ts";
import "../src/ui/styles/index.css";
import Large from "./lot4Large.svelte";

const etat = new Etat(stockageMemoire(dossierExemple("2027-01-05")), () => new Date("2027-01-05T10:12:00"));
await etat.ouvrir();
etat.saisie.ouvrir(2026, 12, "presences", "2026-12-09");
window.etat = etat;
mount(Large, { target: document.getElementById("app"), props: { etat } });
