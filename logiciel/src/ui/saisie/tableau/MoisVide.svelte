<script lang="ts">
  import { joursPreremplis } from "../../../core/mois.ts";
  import { Bouton } from "../../composants/index.ts";
  import { nomMois } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const possible = $derived(!ouvert.verrou && joursPreremplis(ouvert.annee, ouvert.numero, ouvert.enfants, ouvert.ctx.absences).length > 0);
</script>

<div>
  <p><b>Aucune saisie pour {nomMois(ouvert.numero)}.</b></p>
  {#if possible}
    <p class="doux">Le mois peut être prérempli avec les horaires habituels, hors jours fériés et absences enregistrées.</p>
    <Bouton genre="principal" onclick={() => ouvert.preremplir()}>Préremplir le mois</Bouton>
  {:else if !ouvert.verrou}<p class="doux">Aucun enfant n'est attendu ce mois-ci. Les enfants et leurs horaires habituels s'indiquent dans les Paramètres.</p>{/if}
</div>

<style>
  div{ display: grid; justify-items: start; gap: .6rem; padding: 1rem 0; }
</style>
