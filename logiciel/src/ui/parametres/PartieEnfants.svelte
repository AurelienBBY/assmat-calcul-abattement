<script lang="ts">
  import { vivants } from "../../core/contexte.ts";
  import type { Id } from "../../core/types.ts";
  import { Bouton } from "../composants/index.ts";
  import { pluriel } from "../formats.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { motsPonctuel } from "../../employeurs/mots.ts";
  import CarteEnfant from "./CarteEnfant.svelte";
  import type { Demande } from "./demande.svelte.ts";
  import ForfaitRepas from "./ForfaitRepas.svelte";
  import FenetreEnfant, { type Action } from "./FenetreEnfant.svelte";
  import FenetrePeriodes, { type Genre } from "./FenetrePeriodes.svelte";
  const { etat, demande }: { etat: Etat; demande: Demande } = $props();
  const enfants = $derived(vivants(etat.dossier.enfants)), partis = $derived(enfants.filter((e) => e.dernierJour !== null && e.dernierJour < etat.contexte.aujourdhui)), ici = $derived(enfants.filter((e) => !partis.includes(e)));
  let action = $state.raw<Action | null>(null), periodes = $state.raw<{ readonly id: Id; readonly genre: Genre } | null>(null);
</script>

<div class="rangee">
  <Bouton icone="plus" onclick={() => { action = { quoi: "ajout" }; }}>Ajouter un enfant</Bouton>
</div>
{#if ici.length}
  <div class="grille">{#each ici as e (e.id)}<CarteEnfant {etat} enfant={e} onaction={(a) => { action = a; }} onperiodes={(genre) => { periodes = { id: e.id, genre }; }} />{/each}</div>
{:else}<p>Aucun enfant accueilli en ce moment.</p>{/if}
{#if etat.modules.permet("relais")}<p class="petit doux">Un {motsPonctuel(etat.dossier.ficheEmployeur).titre.toLowerCase()} de quelques jours ne s'enregistre pas ici : il s'ajoute dans la saisie du mois, avec « Ajouter ».</p>{/if}
{#if partis.length}
  <details class="partis">
    <summary>{pluriel(partis.length, "enfant parti", "enfants partis")}</summary>
    <div class="grille">{#each partis as e (e.id)}<CarteEnfant {etat} enfant={e} onaction={(a) => { action = a; }} onperiodes={(genre) => { periodes = { id: e.id, genre }; }} />{/each}</div>
  </details>
{/if}
{#if etat.modules.permet("repas-fournis")}<ForfaitRepas {etat} {demande} />{/if}
<FenetreEnfant {etat} {action} onaction={(a) => { action = a; }} />
<FenetrePeriodes {etat} {demande} enfant={enfants.find((e) => e.id === periodes?.id) ?? null} genre={periodes?.genre ?? "repasFournis"} onfermer={() => { periodes = null; }} />

<style>
  .grille{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(25rem, 100%), 1fr)); gap: var(--e-4); align-items: start; }
  summary{ min-height: 44px; padding-block: .55rem; font-weight: 650; cursor: pointer; }
</style>
