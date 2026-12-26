<script lang="ts">
  import { ICONES, type NomIcone } from "./icones.ts";
  /** Toujours décorative : le nom lu à voix haute est celui du bouton ou du texte voisin. */
  let { nom, taille = "1.2em" }: { nom: NomIcone; taille?: string } = $props();
</script>

<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style:width={taille} style:height={taille}><path d={ICONES[nom]} /></svg>

<style>
  svg{ flex: none; display: block; }
</style>
