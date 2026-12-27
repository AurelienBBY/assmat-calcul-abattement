/** Le vrai App, avec la mémoire et une clé USB imaginaire. `?donnees=exemple|vide`, `?lecture=code` : base illisible jusqu'à une restauration. */
import { mount, unmount } from "svelte";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { ErreurStockage } from "../src/stockage/contrat.ts";
import { copiesMemoire } from "../src/stockage/copies-memoire.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import App from "../src/ui/App.svelte";
import { suivreDemandes } from "../src/ui/copies/demande.svelte.ts";
import { Etat } from "../src/ui/etat.svelte.ts";
import "../src/ui/styles/index.css";

const q = new URLSearchParams(location.search), jour = "2027-01-05", horloge = () => new Date(`${jour}T10:12:00`);
// Un nom d'enfant hors de l'exemple : la reprise le traite comme de vraies données.
const reel = (d) => JSON.parse(JSON.stringify(d).replaceAll("exemple-", "enfant-"));
const vrai = q.get("donnees") === "vide" ? stockageMemoire() : stockageMemoire(q.get("donnees") === "exemple" ? dossierExemple(jour) : reel(dossierExemple(jour)));
/** `pannes` : noms des commandes qui échoueront une fois. `retard` : durée des copies, en ms. */
const essai = { /** Réponse imposée à « Préparer le dossier ». */ dossierAncien: null, arret: null, relancer: null, vrai, pannes: [], retard: 0, lecture: q.get("lecture"), etat: null, copies: null };
const avecPannes = (o) => Object.fromEntries(Object.entries(o).map(([nom, f]) => [nom, typeof f !== "function" || nom === "surDemande" ? f : async (...a) => {
  if (nom === "preparerDossierAncien" && essai.dossierAncien) return essai.dossierAncien(...a);
  if (essai.arret === nom) await new Promise(() => undefined); // logiciel coupé net
  if (o !== vrai && essai.retard) await new Promise((r) => { setTimeout(r, essai.retard); });
  const i = essai.pannes.indexOf(nom); if (i >= 0) { essai.pannes.splice(i, 1); throw new ErreurStockage("disque-plein", "Il n'y a pas assez de place à cet endroit."); }
  if (essai.lecture && nom === "lireDossier") throw new ErreurStockage(essai.lecture, "Le fichier de vos données est abîmé.");
  const r = await f(...a); if (nom === "restaurer") essai.lecture = null; return r;
}]));
const memoire = essai.copies = copiesMemoire(vrai, () => new Date());
const lancer = () => essai.etat = new Etat(avecPannes(vrai), horloge, q.has("sans-copies") ? null : avecPannes(memoire));
const etat = lancer();
const arrivee = q.get("double-clic");
if (arrivee) { await memoire.gestes.choisir("Copie.abbmat"); await memoire.faire(); await memoire.gestes.doubleCliquer(arrivee); }
let arreter = suivreDemandes(etat);
window.essai = essai;
let app = mount(App, { target: document.getElementById("app"), props: { etat } });
/** Fermé puis rouvert : mêmes données, logiciel neuf. */
essai.relancer = () => { essai.arret = null; arreter(); void unmount(app); const e = lancer(); arreter = suivreDemandes(e); app = mount(App, { target: document.getElementById("app"), props: { etat: e } }); };
// Le bouton que l'écran d'arrêt recevra dans App.svelte.
