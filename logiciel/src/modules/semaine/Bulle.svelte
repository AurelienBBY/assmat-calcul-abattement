<script lang="ts">
  /** Heure à côté de la poignée : pendant le geste, puis avec − et + pour ajuster à la minute. */
  import { duree as ecrireDuree, heure } from "../../ui/formats.ts";
  import type { Minutes } from "../../core/types.ts";
  import { tirage } from "../../ui/saisie/jour/tirage.svelte.ts";

  interface Props {
    nom: string;
    /** Heure enregistrée ; null si elle manque encore. */
    valeur: Minutes | null;
    autre: Minutes | null;
    champ: "arrivee" | "depart";
    habituelle: Minutes | null;
    limites: readonly [number, number];
    onregler: (v: Minutes) => void;
  }
  const { nom, valeur, autre, champ, habituelle, limites, onregler }: Props = $props();
  const vue = $derived(tirage.enCours ? tirage.valeur : valeur);
  const duree = $derived(vue === null || autre === null ? null : champ === "depart" ? vue - autre : autre - vue);
  const bloque = (n: number): boolean => valeur === null || valeur + n < limites[0] || valeur + n > limites[1];
  const regler = (n: number): void => { if (valeur !== null && !bloque(n)) onregler((valeur + n) as Minutes); };
</script>

{#if vue !== null}
  <div class={["bulle", { direct: tirage.enCours, ilot: tirage.minute, minute: tirage.minute }]}>
    <span>{nom}</span>
    <div class="reglage">
      {#if !tirage.enCours}<button type="button" aria-label={`${nom} : 1 minute plus tôt`} aria-disabled={bloque(-1)} onclick={() => regler(-1)}>−</button>{/if}
      <b class="nombre" aria-live="polite">{heure(vue).replace(/h$/, "h00")}</b>
      {#if !tirage.enCours}<button type="button" aria-label={`${nom} : 1 minute plus tard`} aria-disabled={bloque(1)} onclick={() => regler(1)}>+</button>{/if}
    </div>
    <span>{tirage.enCours ? (tirage.minute ? "Réglage à la minute" : "Immobile un instant : à la minute") : [duree !== null && duree > 0 ? ecrireDuree(duree) : "", valeur === habituelle ? "habituel" : ""].filter(Boolean).join(" · ")}</span>
  </div>
{/if}

<style>
  .bulle{ width: 11.6rem; display: grid; gap: .2rem; justify-items: center; padding: .5rem .6rem; border: 1px solid transparent; border-radius: .85rem; background: var(--encre); color: var(--sur-encre); box-shadow: var(--ombre); text-align: center; pointer-events: auto; }
  .direct{ pointer-events: none; }
  .minute{ background: var(--ok); color: var(--papier); }
  span{ font-size: var(--t-note); line-height: 1.25; overflow-wrap: anywhere; }
  .reglage{ display: flex; align-items: center; gap: .35rem; }
  b{ min-width: 4.3rem; font-size: 1.45rem; line-height: 1.2; }
  button{ width: 2.6rem; min-width: 44px; height: max(44px, 2.6rem); border: 0; border-radius: .6rem; background: color-mix(in oklab, currentColor 18%, transparent); font-size: 1.4rem; font-weight: 700; }
  button:hover{ background: color-mix(in oklab, currentColor 32%, transparent); }
  button[aria-disabled="true"]{ opacity: .4; cursor: not-allowed; }
  button:focus-visible{ outline-color: currentColor; outline-offset: -4px; box-shadow: none; }
</style>
