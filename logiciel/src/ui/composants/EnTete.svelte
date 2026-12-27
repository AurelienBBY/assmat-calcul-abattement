<script lang="ts">
  import { glisser, PAGES, type Page } from "../affichage.ts";
  import BoutonRond from "./BoutonRond.svelte";
  import Icone from "./Icone.svelte";
  import Logo from "./Logo.svelte";

  interface Props {
    page: Page;
    onaller: (page: Page) => void;
    onsauvegarde: () => void;
    onaffichage: () => void;
    onaide: () => void;
    /** Faux pendant la première ouverture : ni pages, ni copie à faire. */
    menu?: boolean;
    /** Point à côté d'une entrée du menu, avec son explication lue à voix haute. */
    signalPage?: { readonly page: Page; readonly texte: string } | undefined;
    signalSauvegarde?: string | undefined;
  }
  let { page, onaller, onsauvegarde, onaffichage, onaide, menu = true, signalPage, signalSauvegarde }: Props = $props();
  const NOMS: Record<Page, string> = { accueil: "Accueil", saisie: "Saisie", annees: "Années", parametres: "Paramètres" };

  let nav: HTMLElement | undefined = $state();
  let place: HTMLElement | null = null;
  $effect(() => {
    void page;
    const vers = nav?.querySelector<HTMLElement>("[aria-current]") ?? null;
    glisser(place, vers);
    place = vers;
  });
</script>

<header class="ilot" data-tauri-drag-region="deep">
  <div class="interieur">
    <span class="marque"><Logo tour={page} />AB’assmat</span>
    {#if menu}
      <nav aria-label="Menu principal" bind:this={nav}>
        {#each PAGES as p (p)}
          <button type="button" aria-current={p === page ? "page" : undefined} onclick={() => onaller(p)}>
            <span class="icone"><Icone nom={p} /></span>{NOMS[p]}
            {#if signalPage?.page === p}<i aria-hidden="true"></i><span class="lecteur">, {signalPage.texte}</span>{/if}
          </button>
        {/each}
      </nav>
    {/if}
    <div class="actions">
      {#if menu}<BoutonRond nom="Sauvegarde" icone="disquette" signal={signalSauvegarde} onclick={onsauvegarde} />{/if}
      <BoutonRond nom="Affichage : taille du texte, animations" texte="Aa" onclick={onaffichage} />
      <BoutonRond nom="Aide" texte="?" onclick={onaide} />
    </div>
  </div>
</header>

<style>
  header{ position: sticky; top: 0; z-index: 20; background: var(--teinte); container-type: inline-size; }
  .interieur{ display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .95rem; padding: .7rem max(1.2rem, calc((100% - var(--largeur)) / 2)); }
  /* Place des boutons de la fenêtre : à gauche sur Mac, à droite ailleurs. En pixels, comme eux. */
  :global([data-cadre="mac"]) .interieur{ padding-left: max(92px, calc((100% - var(--largeur)) / 2)); }
  :global([data-cadre="boutons"]) .interieur{ padding-right: max(150px, calc((100% - var(--largeur)) / 2)); }
  :global([data-cadre]) header{ user-select: none; -webkit-user-select: none; }
  .marque{ display: inline-flex; align-items: center; gap: .4rem; margin-right: auto; font-family: var(--police-titre); font-weight: 800; font-size: 1.24rem; }
  nav{ display: flex; flex-wrap: wrap; gap: .15rem; position: relative; isolation: isolate; }
  nav button{ position: relative; display: inline-flex; align-items: center; gap: .4rem; min-height: var(--cible); padding: .4rem .85rem; border: 0; border-radius: var(--r-rond); background: transparent; color: var(--encre); font-family: var(--police-titre); font-weight: 650; transition: background-color .18s, color .18s; }
  nav button:hover{ background: rgb(255 255 255 / .3); }
  nav button[aria-current]{ background: var(--plein); color: var(--sur-plein); }
  nav button::before{ content: ""; position: absolute; inset: 0; border-radius: inherit; z-index: -1; }
  nav button[aria-current]:global(.glisse){ background: transparent; transition: none; }
  nav button:global(.glisse)::before{ background: var(--plein); }
  .icone{ transition: transform .22s var(--rebond); }
  nav button:hover .icone{ transform: rotate(-9deg) scale(1.12); }
  i{ position: absolute; top: 0; right: .15rem; width: .75rem; height: .75rem; border-radius: 50%; background: var(--alerte); border: 2px solid var(--papier); }
  .actions{ display: flex; gap: .4rem; }
  /* Fenêtre étroite ou très grand texte : le menu passe sur sa propre ligne. */
  @container (max-width: 52rem){
    nav{ order: 1; flex: 1 0 100%; justify-content: space-between; }
    .interieur{ padding-block: .5rem; }
  }
  @container (max-width: 34rem){ .icone{ display: none; } nav button{ padding-inline: .6rem; } }
  /* Fenêtre basse : l'en-tête ne mange pas la place. */
  @media (max-height: 560px){ :global(html:not([data-cadre])) header{ position: static; } }
  @media (forced-colors: active){ nav button[aria-current]{ forced-color-adjust: none; background: Highlight; color: HighlightText; } }
</style>
