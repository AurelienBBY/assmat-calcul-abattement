<script lang="ts">
  /** Refus (année déclarée) ou confirmation (mois clôturés) d'un réglage qui change des montants déjà arrêtés. */
  import { Bouton, Fenetre } from "../composants/index.ts";
  import { majuscule, montant } from "../formats.ts";
  import type { Demande } from "./demande.svelte.ts";
  import { plages } from "./effets.ts";
  import { enumerer } from "./enfant.ts";
  const { demande }: { demande: Demande } = $props();
  const e = $derived(demande.effet), confirmer = $derived(e?.etat === "a-confirmer" ? e : null), refus = $derived(e?.etat === "refuse" ? e.annees : []);
  const lignes = $derived(confirmer ? [
    ...(confirmer.avant.abattement !== confirmer.apres.abattement ? [{ nom: "Abattement", avant: confirmer.avant.abattement, apres: confirmer.apres.abattement }] : []),
    ...(confirmer.avant.repas !== confirmer.apres.repas ? [{ nom: "Repas à déclarer", avant: confirmer.avant.repas, apres: confirmer.apres.repas }] : [])
  ] : []);
</script>

{#snippet boutons()}
  {#if confirmer}
    <Bouton onclick={() => { demande.fermer(); }}>Annuler</Bouton>
    <Bouton genre="principal" onclick={() => { demande.confirmer(); }}>Appliquer le changement</Bouton>
  {:else}<Bouton genre="principal" onclick={() => { demande.fermer(); }}>Compris</Bouton>{/if}
{/snippet}

<Fenetre ouverte={e !== null} titre={confirmer ? "Des mois clôturés vont changer" : "Changement impossible"} onfermer={() => { demande.fermer(); }} pied={boutons}>
  {#if confirmer}
    <p>Ce changement recalcule {confirmer.mois.length > 1 ? `${confirmer.mois.length} mois clôturés` : "un mois clôturé"} : {enumerer(plages(confirmer.mois))}.</p>
    <table class="nombre">
      <thead><tr><th scope="col"><span class="lecteur">Montant</span></th><th scope="col">Avant</th><th scope="col">Après</th></tr></thead>
      <tbody>{#each lignes as l (l.nom)}<tr><th scope="row">{l.nom}</th><td>{montant(l.avant)}</td><td><b>{montant(l.apres)}</b></td></tr>{:else}<tr><td colspan="3">Le total de ces mois reste le même, mais sa répartition change.</td></tr>{/each}</tbody>
    </table>
    <p class="petit doux">Total de {confirmer.mois.length > 1 ? "ces mois" : "ce mois"}. {confirmer.mois.length > 1 ? "Ils restent clôturés" : "Il reste clôturé"}. Un document déjà imprimé ne correspondra plus.</p>
  {:else if refus.length}
    <p>{majuscule(refus.length > 1 ? `les années ${enumerer(refus.map(String))} sont déclarées` : `l'année ${refus[0]} est déclarée`)} : ce changement modifierait des montants déjà envoyés aux impôts.</p>
    <p><b>Rien n'a été changé.</b></p>
    <p>Choisir une date qui ne touche pas {refus.length > 1 ? "ces années" : "cette année"}. En cas d'erreur dans la déclaration, rouvrir d'abord l'année dans « Années ».</p>
  {/if}
</Fenetre>

<style>
  table{ width: 100%; border-collapse: collapse; }
  th, td{ padding: .5rem .3rem; border-bottom: 1px solid var(--trait); text-align: right; }
  th{ font-weight: 650; }
  th:first-child, td[colspan]{ text-align: left; }
</style>
