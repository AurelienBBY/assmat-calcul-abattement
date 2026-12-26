<script lang="ts">
  import { animer } from "../affichage.ts";
  /** L'aiguille fait un tour quand `tour` change (à chaque changement de page). */
  let { tour }: { tour?: unknown } = $props();
  let aiguille: SVGPathElement | undefined = $state();
  let premier = true;
  $effect(() => {
    void tour;
    if (premier) { premier = false; return; }
    animer(aiguille, [{ transform: "rotate(-360deg)" }, { transform: "none" }], { duration: 900, easing: "cubic-bezier(.4,0,.2,1)" });
  });
</script>

<svg viewBox="0 0 128 128" aria-hidden="true">
  <path d="M50 28c0-9 6-9 7-14 1-6 13-6 14 0 1 5 7 5 7 14z" fill="#fff" />
  <path d="M41 42h46c8 6 11 14 11 23v35c0 11-7 18-18 18H48c-11 0-18-7-18-18V65c0-9 3-17 11-23z" fill="#fff" />
  <path class="lait" d="M30 77c11-7 23-7 34 0s23 7 34 0v23c0 11-7 18-18 18H48c-11 0-18-7-18-18z" />
  <rect x="36" y="27" width="56" height="16" rx="6" fill="#201b2e" />
  <path d="M64 60v22" stroke="#201b2e" stroke-width="9" stroke-linecap="round" />
  <path class="aiguille" bind:this={aiguille} d="M64 82l15 9" stroke="#201b2e" stroke-width="9" stroke-linecap="round" />
</svg>

<style>
  svg{ width: 2.7rem; height: 2.7rem; flex: none; }
  .lait{ fill: #ffc93c; transition: fill .4s; }
  :global([data-page="annees"]) .lait{ fill: #ff7a5c; }
  .aiguille{ transform-box: view-box; transform-origin: 64px 82px; }
</style>
