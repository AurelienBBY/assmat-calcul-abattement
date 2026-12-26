<script lang="ts">
  import { tick, untrack, type Snippet } from "svelte";
  import { mouvementPermis, PAGES, type Page } from "../affichage.ts";

  /**
   * Fondu enchaîné quand `cle` change : une copie figée de l'ancien contenu reste posée au-dessus du nouveau
   * et s'efface. Jamais de vide entre les deux, donc jamais d'éclat blanc.
   * - avec `page` : contenu principal (<main>), qui remonte en haut de l'écran ;
   * - sans `page` : une partie de page (exemple : sous le train, qui lui reste en place).
   */
  let { cle, page, children }: { cle: string; page?: Page | undefined; children: Snippet } = $props();

  let zone: HTMLElement | undefined = $state();
  let sens = $state<"droite" | "gauche" | null>(null);
  let avant: { cle: string; page: Page | undefined } | null = null;
  let copie: HTMLElement | null = null;

  function figer(el: HTMLElement): void {
    copie?.remove();
    const r = el.getBoundingClientRect(), boite = document.createElement("div"), double = el.cloneNode(true) as HTMLElement;
    // Sans cela, la copie prendrait les étiquettes et décocherait les vrais boutons radio.
    for (const x of [double, ...double.querySelectorAll("[id], [name], [aria-live], [role=status], [data-incompris]")]) for (const a of ["id", "name", "data-incompris", "aria-live", "role"]) x.removeAttribute(a);
    boite.className = "fantome";
    boite.inert = true;
    boite.setAttribute("aria-hidden", "true");
    if (page) boite.dataset["page"] = el.dataset["page"];
    const s = boite.style;
    s.position = "fixed"; s.zIndex = "5"; s.pointerEvents = "none"; s.overflow = "hidden"; s.top = `${r.top}px`; s.left = `${r.left}px`; s.width = `${r.width}px`;
    if (page) { s.bottom = "0"; s.background = "var(--fond)"; s.color = "var(--encre)"; } else s.height = `${r.height}px`;
    boite.append(double);
    document.body.append(boite);
    copie = boite;
    const a = boite.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: "ease-out", fill: "forwards" });
    const fin = (): void => { boite.remove(); if (copie === boite) copie = null; };
    a.onfinish = fin;
    a.oncancel = fin;
  }

  // Avant la mise à jour de l'écran : l'ancien contenu est encore là.
  $effect.pre(() => {
    const neuf = { cle, page };
    untrack(() => {
      const vieux = avant, el = zone;
      avant = neuf;
      if (!vieux || !el || (vieux.cle === neuf.cle && vieux.page === neuf.page)) return;
      const foyer = el.contains(document.activeElement);
      if (mouvementPermis()) figer(el);
      sens = page && vieux.page && page !== vieux.page ? (PAGES.indexOf(page) > PAGES.indexOf(vieux.page) ? "droite" : "gauche") : null;
      void tick().then(() => {
        if (page) window.scrollTo(0, 0);
        // Le bouton qui avait le foyer a disparu : le clavier repart du titre.
        if (foyer && document.activeElement === document.body) {
          const titre = el.querySelector<HTMLElement>("h1, h2");
          if (titre) { titre.tabIndex = -1; titre.focus({ preventScroll: true }); }
        }
      });
    });
  });
  $effect(() => () => copie?.remove());
</script>

<svelte:element this={page ? "main" : "div"} bind:this={zone} class="zone" data-page={page} data-sens={sens}>
  {@render children()}
</svelte:element>

<style>
  .zone{ display: block; min-width: 0; }
  main.zone{ min-height: 60vh; }
  .zone > :global(.contenu > *){ animation: monte .42s var(--courbe) backwards; }
  .zone > :global(.contenu > :nth-child(2)){ animation-delay: 55ms; }
  .zone > :global(.contenu > :nth-child(n + 3)){ animation-delay: 110ms; }
  .zone[data-sens="droite"] > :global(.contenu > *){ animation-name: de-droite; }
  .zone[data-sens="gauche"] > :global(.contenu > *){ animation-name: de-gauche; }
</style>
