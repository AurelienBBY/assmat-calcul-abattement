<script lang="ts">
  import type { Snippet } from "svelte";
  import { vivant, type Page } from "../affichage.ts";
  import Decor from "./Decor.svelte";

  /** Bandeau coloré en haut de chaque page. La zone `.contenu` qui le suit remonte dessus, sauf à l'accueil. */
  interface Props {
    page: Page;
    /** Titre de niveau 1 ; `titreCache` le garde pour le lecteur d'écran seulement (Saisie). */
    titre: string;
    titreCache?: boolean;
    /** Accueil : « Bonsoir Sylvie » et la phrase qui suit. */
    salut?: string | undefined;
    phrase?: string | undefined;
    soir?: boolean;
    /** Années : les douze mois, vrai = clôturé. */
    clotures?: readonly boolean[];
    children?: Snippet | undefined;
  }
  let { page, titre, titreCache = false, salut, phrase, soir = false, clotures = [], children }: Props = $props();
</script>

<div class={["bandeau ilot", { "is-accueil": page === "accueil", saisie: page === "saisie" }]} {@attach vivant}>
  <div class="interieur">
    <div class="textes">
      {#if salut || phrase}<p class="salut">{#if salut}<b>{salut}</b>{/if}{#if phrase}<span>{phrase}</span>{/if}</p>{/if}
      <h1 class={{ lecteur: titreCache }} tabindex="-1">{titre}</h1>
      {#if children}<div class="suite">{@render children()}</div>{/if}
    </div>
    {#if page !== "saisie"}<div class="dessin"><Decor {page} {soir} {clotures} /></div>{/if}
  </div>
</div>

<style>
  .bandeau{ background: var(--teinte); container-type: inline-size; overflow: hidden; }
  .interieur{ position: relative; padding: 1.9rem max(1.2rem, calc((100% - var(--largeur)) / 2)) 4.3rem; }
  .textes{ position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0, 1fr); gap: .95rem; }
  .dessin{ position: absolute; right: max(1.2rem, calc((100% - var(--largeur)) / 2)); bottom: 0; height: 100%; pointer-events: none; }
  h1{ font-size: var(--t-page); line-height: 1; overflow-wrap: break-word; }
  h1:focus:not(:focus-visible){ outline: none; }
  .salut{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .1rem; }
  .salut b{ font-family: var(--police-titre); font-size: 1.4rem; line-height: 1.2; }
  .suite{ display: grid; justify-items: start; gap: .95rem; }

  .saisie .interieur{ padding-top: .95rem; padding-bottom: 3.3rem; }
  .saisie .suite{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .7rem 1.3rem; }

  .is-accueil .interieur{ display: grid; align-items: center; min-height: 18.6rem; padding-block: 1.75rem 2rem; }
  .is-accueil .textes{ width: 54%; }
  .is-accueil h1{ font-size: clamp(2.24rem, 4.6cqi, 3.65rem); }
  .is-accueil .dessin{ right: 0; }

  @container (max-width: 50rem){ .dessin{ display: none; } }
  @container (max-width: 60rem){
    .is-accueil .dessin{ display: none; }
    .is-accueil .interieur{ min-height: 0; }
    .is-accueil .textes{ width: auto; }
  }
  @media print{ .dessin{ display: none; } }
</style>
