<script lang="ts">
  /** Petit « ? » posé près de ce qu'un module affiche : ouvre sa page, sans quitter l'écran en cours. */
  import { peutQuitter } from "../composants/index.ts";
  import { pageModule } from "./page.svelte.ts";
  const { id, nom }: { id: string; nom: string } = $props();
</script>

<button type="button" class="aide-module" aria-haspopup="dialog" aria-label={`Aide : ${nom}`} title={`Aide : ${nom}`} onclick={() => { if (peutQuitter()) pageModule.ouvrir(id); }}><span aria-hidden="true">?</span></button>

<style>
  button{ flex: none; display: inline-grid; place-items: center; width: var(--cible); height: var(--cible); padding: 0; border: 0; border-radius: 50%; background: none; }
  span{ display: grid; place-content: center; width: 1.6rem; height: 1.6rem; border: 1px solid var(--trait-champ); border-radius: 50%; font-weight: 800; font-size: var(--t-petit); }
  button:hover span{ background: var(--survol); }
</style>
