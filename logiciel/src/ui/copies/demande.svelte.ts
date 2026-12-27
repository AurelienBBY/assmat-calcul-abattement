/** Copie ouverte par double-clic. Elle est contrôlée, puis montrée dans la fenêtre « Sauvegarde », qui demande confirmation. */
import { photosManquantes } from "../../bascule/photos.ts";
import type { CopieOuverte } from "../../stockage/copies.ts";
import type { Etat } from "../etat.svelte.ts";
import { pluriel } from "../formats.ts";
import { lireStockage, phraseErreur } from "./outils.ts";

class Demande {
  controle = $state(false);
  copie = $state.raw<CopieOuverte | null>(null);
  erreur = $state("");
  /** Plusieurs fichiers ouverts coup sur coup : seul le dernier est montré, et c'est dit. */
  plusieurs = $state(false);
  oublier(): void { this.copie = null; this.erreur = ""; this.plusieurs = false; }
}
export const demande = new Demande();

/** À appeler une fois au démarrage. Rend de quoi arrêter. */
export function suivreDemandes(etat: Etat): () => void {
  const arreterSignal = signalerRepriseInterrompue(etat), copies = etat.copies; if (!copies) return arreterSignal;
  let enCours: Promise<void> = Promise.resolve();
  const voir = async (annoncer: boolean): Promise<void> => {
    let ouverte = false;
    const montrer = (): void => { if (!ouverte) { ouverte = etat.fenetre !== "sauvegarde"; demande.controle = true; etat.fenetre = "sauvegarde"; } };
    // Au démarrage, il n'y a en général pas de fichier : la fenêtre n'apparaît que si le contrôle dure.
    const minuterie = annoncer ? undefined : setTimeout(montrer, 400);
    if (annoncer) montrer();
    let copie: CopieOuverte | null = null, erreur = "", nombre = 0;
    for (;;) {
      try { const c = await copies.demandee(); if (!c) break; copie = c; erreur = ""; } catch (e) { copie = null; erreur = phraseErreur(e); }
      nombre++;
    }
    clearTimeout(minuterie); demande.controle = false;
    if (nombre) { montrer(); demande.controle = false; demande.plusieurs = nombre > 1; demande.copie = copie; demande.erreur = erreur; }
    else if (ouverte && !demande.copie && !demande.erreur) etat.fenetre = null;
  };
  const demander = (annoncer: boolean): void => { enCours = enCours.then(() => voir(annoncer)); };
  const arreter = copies.surDemande(() => { demander(true); });
  demander(false);
  return () => { arreter(); arreterSignal(); };
}

/** Logiciel arrêté au milieu des photos d'une reprise : le dire à l'ouverture suivante, avec le moyen d'y remédier. */
function signalerRepriseInterrompue(etat: Etat): () => void {
  let fait = false;
  return $effect.root(() => {
    $effect(() => {
      if (etat.phase !== "pret" || fait) return;
      fait = true;
      void lireStockage(etat, (s) => s.lirePhotosReprises()).then((l) => {
        const n = photosManquantes(l).length;
        if (n) etat.message = { genre: "erreur", texte: `La reprise de l'ancien outil s'est arrêtée avant la fin : ${pluriel(n, "photo manque", "photos manquent")}.`, action: { texte: "Reprendre", faire: () => { etat.fenetre = "reprise"; } } };
      }, () => undefined);
    });
  });
}
