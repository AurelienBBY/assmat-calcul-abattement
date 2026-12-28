<script lang="ts">
  import { Bouton } from "../../ui/composants/index.ts";
  import { duree } from "../../ui/formats.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import FenetreHeures from "./FenetreHeures.svelte";
  import { heuresDe, regle } from "./lecture.ts";
  import SansRegle from "./SansRegle.svelte";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const r = $derived(regle(ouvert.etat));
  let detail = $state(false);
</script>

<p data-module="heures-sup"><span class="petit doux titre">Heures sup., pour information</span>
  {#if r}<b class="nombre">{duree(heuresDe(ouvert, r).duesMinutes)}</b><Bouton genre="discret" aria-haspopup="dialog" aria-label="Détail des heures supplémentaires" onclick={() => { detail = true; }}>Détail</Bouton>
  {:else}<SansRegle etat={ouvert.etat} />{/if}</p>
<FenetreHeures {ouvert} ouverte={detail} onfermer={() => { detail = false; }} />

<style>
  p { display: grid; grid-template-columns: auto auto; justify-content: start; align-items: center; column-gap: .75rem; }
  .titre { grid-column: 1 / -1; }
  b { font-size: 1.4rem; }
</style>
