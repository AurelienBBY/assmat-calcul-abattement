<script lang="ts">
  /** Photos restées dans l'ancien outil, par choix : à redire, elles restent à ajouter. */
  import type { RepriseEnCours } from "./reprise.svelte.ts";
  const { r }: { r: RepriseEnCours } = $props();
  const annees = $derived(r.sansPhotos("sans"));
</script>

{#if annees.length}<p>Photos de {annees.join(", ")} : elles manquent dans les fichiers choisis. Les ajouter plus tard à la main, page Saisie, ou refaire la reprise avec leurs fichiers.</p>{/if}

<style>
  p { color: var(--alerte); font-weight: 700; }
</style>
