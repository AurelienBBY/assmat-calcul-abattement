<script lang="ts">
  /** Tracés fixes, livrés avec le module et contrôlés par un essai : aucun texte saisi n'arrive ici. */
  const { traces, taille = "4.8rem" }: { traces: string; taille?: string } = $props();
</script>

<svg viewBox="0 0 78 78" aria-hidden="true" style:width={taille} style:height={taille}>{@html traces}</svg>

<style>svg{ display: block; flex: none; }</style>
