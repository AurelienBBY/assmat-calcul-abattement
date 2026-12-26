<script lang="ts" module>
  export type CleEtape = "presences" | "salaire" | "bilan";
  export interface Etape { readonly cle: CleEtape; readonly detail: string; readonly etat: "a-faire" | "alerte" | "faite" }
</script>

<script lang="ts">
  import { animer, glisser } from "../affichage.ts";
  import Icone from "./Icone.svelte";

  let { etapes, courante, onchoisir }: { etapes: readonly Etape[]; courante: CleEtape; onchoisir: (cle: CleEtape) => void } = $props();
  const NOMS: Record<CleEtape, string> = { presences: "Présences", salaire: "Salaire", bilan: "Bilan" };

  let liste: HTMLElement | undefined = $state();
  let place: HTMLElement | null = null;
  $effect(() => {
    void courante;
    const vers = liste?.querySelector<HTMLElement>("[aria-current]") ?? null;
    glisser(place, vers);
    place = vers;
  });
  // La coche saute au moment où l'étape se termine, pas à l'arrivée sur la page.
  let avant: ReadonlySet<CleEtape> | null = null;
  $effect(() => {
    const faites = new Set(etapes.filter((e) => e.etat === "faite").map((e) => e.cle));
    if (avant) for (const [k, e] of etapes.entries()) if (faites.has(e.cle) && !avant.has(e.cle))
      animer(liste?.querySelectorAll(".rang")[k], [{ transform: "scale(.5)" }, { transform: "scale(1.18)", offset: 0.6 }, { transform: "none" }], { duration: 500 });
    avant = faites;
  });
</script>

<ol aria-label="Étapes du mois" bind:this={liste}>
  {#each etapes as e, k (e.cle)}
    <li>
      <button type="button" aria-current={e.cle === courante ? "step" : undefined} onclick={() => onchoisir(e.cle)}>
        <span class={["rang", { faite: e.etat === "faite" }]} aria-hidden="true">{#if e.etat === "faite"}<Icone nom="valide" />{:else}{k + 1}{/if}</span>
        <span class="textes"><b>{NOMS[e.cle]}</b> <span class={{ alerte: e.etat === "alerte" }}>{e.detail}</span></span>
      </button>
    </li>
  {/each}
</ol>

<style>
  ol{ list-style: none; margin: 0; padding: 0; display: flex; gap: 1.3rem; flex: 1 1 33rem; max-width: 45rem; min-width: 0; position: relative; isolation: isolate; }
  li{ flex: 1; position: relative; min-width: 0; }
  li + li::before{ content: ""; position: absolute; left: -.95rem; top: 50%; width: .53rem; height: .53rem; border: solid var(--encre); border-width: 3px 3px 0 0; transform: translateY(-50%) rotate(45deg); }
  button{ position: relative; width: 100%; height: 100%; min-height: 3.53rem; padding: .4rem .8rem; border: 0; border-radius: var(--r-moyen); background: rgb(255 255 255 / .34); color: var(--encre); text-align: left; display: flex; align-items: center; gap: .65rem; transition: background-color .18s, box-shadow .18s; }
  button:hover:not([aria-current]){ background: rgb(255 255 255 / .6); }
  [aria-current]{ background: var(--papier); }
  [aria-current]:not(:focus-visible){ box-shadow: 0 0 0 3px var(--encre); }
  button::before{ content: ""; position: absolute; inset: 0; border-radius: inherit; z-index: -1; }
  [aria-current]:global(.glisse){ background: transparent; box-shadow: none; transition: none; }
  button:global(.glisse)::before{ background: var(--papier); box-shadow: 0 0 0 3px var(--encre); }
  .rang{ flex: none; width: 1.9rem; height: 1.9rem; border-radius: 50%; display: grid; place-content: center; background: var(--encre); color: var(--sur-encre); font-weight: 800; }
  .faite{ background: var(--ok); }
  .textes{ display: grid; line-height: 1.2; min-width: 0; }
  b{ font-size: var(--t-moyen); }
  .textes span{ font-size: var(--t-note); overflow-wrap: break-word; }
  .alerte{ color: #7d0c2b; font-weight: 700; }
  @container (max-width: 42rem){
    ol{ gap: .45rem; flex-basis: 100%; }
    li + li::before{ display: none; }
    button{ flex-direction: column; justify-content: center; gap: .2rem; padding: .5rem .25rem; text-align: center; }
    .rang{ width: 1.6rem; height: 1.6rem; }
  }
  @media (forced-colors: active){ button{ border: 1px solid; } [aria-current]{ forced-color-adjust: none; background: Highlight; color: HighlightText; } [aria-current] .alerte{ color: inherit; } }
</style>
