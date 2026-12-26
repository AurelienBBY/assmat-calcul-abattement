/** Le vrai App ouvert sur l'exemple, avec des pannes à la demande et le compte des adresses « blob: » encore vivantes. */
import { mount } from "svelte";
import * as bilan from "../src/core/bilan.ts";
import { reglagesAnnee } from "../src/core/contexte.ts";
import { bareme } from "../src/core/smic.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { ErreurStockage } from "../src/stockage/contrat.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import App from "../src/ui/App.svelte";
import { Etat } from "../src/ui/etat.svelte.ts";
import "../src/ui/styles/index.css";

const vivantes = new Set(), creer = URL.createObjectURL.bind(URL), liberer = URL.revokeObjectURL.bind(URL);
URL.createObjectURL = (b) => { const u = creer(b); vivantes.add(u); return u; };
URL.revokeObjectURL = (u) => { vivantes.delete(u); liberer(u); };

const jour = new URLSearchParams(location.search).get("date") ?? "2027-01-05", vrai = stockageMemoire(dossierExemple(jour));
/** `pannes` : noms des commandes qui échoueront une fois ; `retards` : attente en ms avant chaque écriture de ce nom. */
const essai = { pannes: [], retards: {}, vivantes, vrai, etat: null };
const stockage = Object.fromEntries(Object.entries(vrai).map(([nom, f]) => [nom, async (...a) => {
  if (essai.retards[nom]) await new Promise((r) => { setTimeout(r, essai.retards[nom]); });
  const i = essai.pannes.indexOf(nom);
  if (i >= 0) { essai.pannes.splice(i, 1); throw new ErreurStockage("disque-plein", "Le disque est plein."); }
  return f(...a);
}]));
let tic = 0;
const etat = essai.etat = new Etat(stockage, () => new Date(new Date(`${jour}T10:12:00`).getTime() + tic++));
/** Bilan demandé directement à src/core, sans passer par les écrans. */
essai.bilan = (a, m) => { const d = etat.dossier; return bilan.bilanMois(d.mois.find((x) => x.annee === a && x.mois === m), reglagesAnnee(d.annees, a, ""), d.enfants, bareme(d.smicAjoutes)); };
essai.annee = (a) => { const d = etat.dossier; return bilan.bilanAnnee(d.mois, reglagesAnnee(d.annees, a, ""), etat.contexte, bareme(d.smicAjoutes), true); };
window.essai = essai;
mount(App, { target: document.getElementById("app"), props: { etat } });
