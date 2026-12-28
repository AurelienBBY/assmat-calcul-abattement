<script lang="ts">
  /** À part de l'abattement : ces heures n'entrent dans aucun montant. */
  import { Bouton, Carte } from "../../ui/composants/index.ts";
  import { duree } from "../../ui/formats.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import FenetreHeures from "./FenetreHeures.svelte";
  import { heuresDe, regle, reglagesDe } from "./lecture.ts";
  import { nomDe } from "./regles.ts";
  import SansRegle from "./SansRegle.svelte";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const r = $derived(regle(ouvert.etat)), h = $derived(r && heuresDe(ouvert, r));
  let detail = $state(false);
</script>

<Carte titre="Heures supplémentaires">
  <div data-module="heures-sup">
    {#if h}
      <p><b class="nombre">{duree(h.duesMinutes)}</b> {#if h.duesMinutes || h.incomplets.length}<Bouton genre="discret" aria-haspopup="dialog" aria-label="Détail des heures supplémentaires" onclick={() => { detail = true; }}>Détail</Bouton>{/if}</p>
      <p class="petit doux texte">Règle : {nomDe(reglagesDe(ouvert.etat))}. À comparer avec la fiche de paie. Aucun effet sur l'abattement ni sur la déclaration.</p>
    {:else}<p><SansRegle etat={ouvert.etat} /></p>{/if}
  </div>
</Carte>
<FenetreHeures {ouvert} ouverte={detail} onfermer={() => { detail = false; }} />

<style>
  p { display: flex; flex-wrap: wrap; align-items: center; gap: 0 .75rem; }
  .texte { display: block; }
  b { font-size: 1.4rem; }
</style>
