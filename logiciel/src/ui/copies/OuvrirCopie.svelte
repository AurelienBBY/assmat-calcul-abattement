<script lang="ts">
  /** Bouton de l'écran d'arrêt : seulement quand une copie peut remplacer des données perdues ou illisibles. */
  import { Bouton } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
  const utile = $derived(etat.copies !== null && etat.blocage !== null && ["fichier-abime", "donnees-disparues", "autre"].includes(etat.blocage.code));
</script>

{#if utile}<Bouton icone="disquette" onclick={() => { etat.fenetre = "sauvegarde"; }}>Ouvrir une copie</Bouton>{/if}
