<script lang="ts">
  /** Ajouter ou corriger un montant du SMIC, sur un brouillon. */
  import { untrack } from "svelte";
  import type { SmicAjoute } from "../../core/modele.ts";
  import { bareme } from "../../core/smic.ts";
  import type { Centimes, DateIso } from "../../core/types.ts";
  import { Bouton, ChampMontant, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete, montant as euros } from "../formats.ts";
  import ChampDate from "../saisie/absences/ChampDate.svelte";
  import type { Demande } from "./demande.svelte.ts";
  import type { Faute } from "./enfant.ts";
  import { changerSmic, retirerAnnulation } from "./regler.ts";
  import { avecSmic, SMIC_MAX, SMIC_MIN } from "./smic.ts";
  import { viser } from "./viser.ts";
  /** `ligne` : montant à corriger ; `propose` : date proposée pour un ajout. */
  export type Ouverture = { readonly ligne: SmicAjoute } | { readonly propose: DateIso | null };
  const { etat, demande, ouverture, onfermer }: { etat: Etat; demande: Demande; ouverture: Ouverture | null; onfermer: () => void } = $props();
  const ligne = $derived(ouverture && "ligne" in ouverture ? ouverture.ligne : null);
  let du = $state.raw<DateIso | null>(null), montant = $state.raw<Centimes | null>(null), faute = $state.raw<Faute | null>(null), zone: HTMLElement | undefined = $state();
  $effect.pre(() => { const o = ouverture; if (o) untrack(() => { retirerAnnulation(etat); faute = null; du = "ligne" in o ? o.ligne.du : o.propose; montant = "ligne" in o ? o.ligne.montant : null; }); });
  function refuser(f: Faute): void { faute = f; void viser(zone, f.champ); }
  function enregistrer(): void {
    if (du === null) { refuser({ champ: "du", texte: "Indiquer la date." }); return; }
    if (!du.endsWith("-01")) { refuser({ champ: "du", texte: "Le SMIC change toujours le 1er d'un mois." }); return; }
    if (montant === null || montant < SMIC_MIN || montant > SMIC_MAX) { refuser({ champ: "montant", texte: "Indiquer le SMIC horaire brut, par exemple 12,51." }); return; }
    const x: SmicAjoute = { du, montant }, connu = bareme(etat.dossier.smicAjoutes).find((s) => s.du === x.du);
    if (connu?.montant === x.montant) { onfermer(); etat.message = { texte: "Ce montant est déjà celui du logiciel à cette date." }; return; }
    if (!ligne && connu) { refuser({ champ: "du", texte: `Un montant existe déjà à cette date : ${euros(connu.montant)}. Le corriger dans la liste.` }); return; }
    const liste = avecSmic(etat.dossier.smicAjoutes, x);
    demande.essayer({ ...etat.dossier, smicAjoutes: liste }, () => { onfermer(); changerSmic(etat, liste, `SMIC de ${euros(x.montant)} enregistré à partir du ${dateComplete(x.du)}.`); });
  }
  const erreur = (champ: string): string | undefined => (faute?.champ === champ ? faute.texte : undefined);
</script>

{#snippet boutons()}
  <Bouton onclick={onfermer}>Annuler</Bouton>
  <Bouton genre="principal" onclick={enregistrer}>Enregistrer</Bouton>
{/snippet}

<Fenetre ouverte={ouverture !== null} titre={ligne ? "Corriger un montant du SMIC" : "Ajouter un montant du SMIC"} {onfermer} pied={boutons}>
  <div class="zone" bind:this={zone} oninput={() => { faute = null; }}>
    {#if ligne}<p>SMIC horaire brut à partir du <b>{dateComplete(ligne.du)}</b>.</p>
    {:else}<div data-champ="du"><ChampDate etiquette="À partir du" valeur={du} onchange={(d) => { du = d; faute = null; }} repere={etat.contexte.aujourdhui} erreur={erreur("du")} /></div>{/if}
    <div data-champ="montant"><ChampMontant etiquette="SMIC horaire brut" valeur={montant} onchange={(m) => { montant = m; faute = null; }} erreur={erreur("montant")} aide="Il est publié sur service-public.fr et indiqué sur beaucoup de fiches de paie." /></div>
  </div>
</Fenetre>

<style>
  .zone{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; }
</style>
