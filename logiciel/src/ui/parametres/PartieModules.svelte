<script lang="ts">
  /** Entrée provisoire, pour essayer : la bibliothèque des modules (lot 15) prend sa place. */
  import { FAMILLES } from "../../modules/contrat.ts";
  import { Case } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import Place from "../modules/Place.svelte";
  const { etat }: { etat: Etat } = $props();
</script>

{#each etat.modules.liste as m (m.id)}
  {const actif = $derived(etat.modules.actif(m.id))}
  <section data-un-module={m.id} aria-label={m.nom}>
    <Case texte={m.nom} aide={`${m.presentation.resume} ${FAMILLES[m.famille].nom}.`} cochee={actif} onchange={(v) => { void (v ? etat.modules.activer(m.id) : etat.modules.desactiver(m.id)); }} />
    {#if actif}<div class="reglages"><Place {etat} ou="reglages" avec={{ etat }} seul={m.id} /></div>{/if}
  </section>
{/each}

<style>
  section{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .4rem; padding-bottom: .8rem; border-bottom: 1px solid var(--trait); }
  .reglages:empty{ display: none; }
  .reglages{ padding-left: 2.05rem; }
</style>
