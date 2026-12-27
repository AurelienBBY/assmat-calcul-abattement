/** Le vrai App. `?vide` : rien n'est saisi ; sinon l'exemple. `essai.pannes` : noms des commandes qui échoueront une fois. */
import { mount } from "svelte";
import * as absences from "../src/core/absences.ts";
import * as annee from "../src/core/annee.ts";
import * as bilan from "../src/core/bilan.ts";
import { reglagesAnnee } from "../src/core/contexte.ts";
import * as horaires from "../src/core/horaires.ts";
import { bareme } from "../src/core/smic.ts";
import { dossierVide } from "../src/core/modele.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { ErreurStockage } from "../src/stockage/contrat.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import App from "../src/ui/App.svelte";
import { Etat } from "../src/ui/etat.svelte.ts";
import "../src/ui/styles/index.css";

const q = new URLSearchParams(location.search), jour = q.get("date") ?? "2027-01-05", vrai = stockageMemoire(q.has("vide") ? dossierVide() : dossierExemple(jour));
const essai = { pannes: [], vrai, core: { ...absences, ...annee, ...bilan, ...horaires } };
const stockage = Object.fromEntries(Object.entries(vrai).map(([nom, f]) => [nom, async (...a) => {
  const i = essai.pannes.indexOf(nom);
  if (i >= 0) { essai.pannes.splice(i, 1); throw new ErreurStockage("disque-plein", "Le disque est plein."); }
  return f(...a);
}]));
let tic = 0;
const etat = window.etat = essai.etat = new Etat(stockage, () => new Date(new Date(`${jour}T10:12:00`).getTime() + tic++));
essai.abattement = (a, m) => { const d = etat.dossier; return bilan.bilanMois(d.mois.find((x) => x.annee === a && x.mois === m), reglagesAnnee(d.annees, a, ""), d.enfants, bareme(d.smicAjoutes)).abattement; };
window.essai = essai;
mount(App, { target: document.getElementById("app"), props: { etat } });
