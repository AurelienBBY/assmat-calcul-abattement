<script lang="ts">
  import { onMount, tick } from "svelte";
  import { Bouton, BoutonRond } from "../../ui/composants/index.ts";

  /** Zoom : boutons, touches + − 0, Ctrl et molette. Déplacement : glisser, flèches, barres de défilement. */
  interface Props { url: string; nom: string; onretour: () => void; onpivoter?: (() => void) | undefined }
  const { url, nom, onretour, onpivoter }: Props = $props();
  const MIN = 1, MAX = 5, PAS = 1.4;
  let zoom = $state(MIN), tire = $state(false), cadre: HTMLElement | undefined = $state();
  onMount(() => cadre?.focus({ preventScroll: true }));

  /** Le point visé (le centre par défaut) reste au même endroit. */
  async function zoomer(vers: number, x = (cadre?.clientWidth ?? 0) / 2, y = (cadre?.clientHeight ?? 0) / 2): Promise<void> {
    const c = cadre; if (!c) return;
    const neuf = Math.min(MAX, Math.max(MIN, vers)), k = neuf / zoom, gauche = (c.scrollLeft + x) * k - x, haut = (c.scrollTop + y) * k - y;
    zoom = neuf;
    await tick();
    c.scrollLeft = gauche; c.scrollTop = haut;
  }
  function clavier(e: KeyboardEvent): void {
    if (e.key === "Escape") { e.preventDefault(); onretour(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") void zoomer(zoom * PAS); else if (e.key === "-") void zoomer(zoom / PAS); else if (e.key === "0") void zoomer(MIN); else return;
    e.preventDefault();
  }
  function molette(e: WheelEvent & { currentTarget: HTMLElement }): void {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    void zoomer(zoom * Math.exp(-e.deltaY * 0.002), e.clientX - r.left, e.clientY - r.top);
  }
  function saisir(e: PointerEvent & { currentTarget: HTMLElement }): void {
    if (e.button || e.pointerType === "touch") return;
    // Les barres de défilement gardent leur geste.
    const c = e.currentTarget, r = c.getBoundingClientRect(); if (e.clientX - r.left > c.clientWidth || e.clientY - r.top > c.clientHeight) return;
    c.setPointerCapture(e.pointerId); tire = true;
  }
  const glisser = (e: PointerEvent & { currentTarget: HTMLElement }): void => { if (tire) { e.currentTarget.scrollLeft -= e.movementX; e.currentTarget.scrollTop -= e.movementY; } };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (les touches valent pour toute la vue) -->
<div class="vue" onkeydown={clavier}>
  <div class="rangee">
    <BoutonRond nom="Réduire" icone="moins" aria-disabled={zoom <= MIN} onclick={() => { void zoomer(zoom / PAS); }} />
    <span class="nombre taux" role="status">{Math.round(zoom * 100)} %</span>
    <BoutonRond nom="Agrandir" icone="plus" aria-disabled={zoom >= MAX} onclick={() => { void zoomer(zoom * PAS); }} />
    {#if onpivoter}<Bouton onclick={onpivoter}>Pivoter</Bouton>{/if}
    <span class="petit doux">Glisser la photo ou utiliser les flèches pour la déplacer.</span>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (zone défilante : le clavier doit pouvoir y entrer) -->
  <div class={["cadre", { tire }]} bind:this={cadre} tabindex="0" role="group" aria-label={`${nom}, agrandi`} onwheel={molette} onpointerdown={saisir} onpointermove={glisser} onpointerup={() => { tire = false; }} onpointercancel={() => { tire = false; }}>
    <img src={url} alt={nom} draggable="false" style:width={`${zoom * 100}%`} />
  </div>
</div>

<style>
  .vue { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-3); }
  .taux { min-width: 3.6em; text-align: center; font-weight: 700; }
  .cadre { height: min(62vh, 44rem); overflow: auto; overscroll-behavior: contain; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--surface-2); cursor: grab; }
  .tire { cursor: grabbing; }
  img { display: block; max-width: none; margin-inline: auto; user-select: none; }
</style>
