<script lang="ts">
  /**
   * Boutons de la fenêtre et bande pour la déplacer. Présente aussi dans chaque boîte de dialogue : le reste de la page y est bloqué,
   * et la fenêtre doit pouvoir être réduite, déplacée ou fermée à tout moment, comme avec la barre du système.
   */
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { onMount } from "svelte";
  import { cadrePose } from "../cadre.ts";
  /** `sur` : l'en-tête (qui sert déjà à déplacer la fenêtre), une page sans en-tête, ou le fond sombre d'une boîte de dialogue. */
  const { sur }: { sur: "en-tete" | "page" | "dialogue" } = $props();
  const cadre = cadrePose(), branchee = "__TAURI_INTERNALS__" in window;
  let agrandie = $state(false);
  onMount(() => {
    if (cadre !== "boutons" || !branchee) return;
    const f = getCurrentWindow(), lire = (): void => { f.isMaximized().then((v) => { agrandie = v; }, () => {}); };
    lire(); window.addEventListener("resize", lire);
    return () => { window.removeEventListener("resize", lire); };
  });
  /** `close` passe par la demande de fermeture : la dernière saisie est enregistrée avant. */
  const agir = (geste: "minimize" | "toggleMaximize" | "close") => (): void => { if (branchee) getCurrentWindow()[geste]().catch(() => {}); };
</script>

{#if cadre}
  {#if sur !== "en-tete"}<div class="bande" data-tauri-drag-region></div>{/if}
  {#if cadre === "boutons"}
    <!-- Hors du parcours au clavier, comme les boutons du système : Alt + F4 et Windows + flèches font la même chose. -->
    <div class={["boutons", { ilot: sur === "en-tete", dialogue: sur === "dialogue" }]} role="group" aria-label="Fenêtre">
      <button type="button" tabindex="-1" aria-label="Réduire" title="Réduire" onclick={agir("minimize")}><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0 5.5h10" /></svg></button>
      <button type="button" tabindex="-1" aria-label={agrandie ? "Rétablir" : "Agrandir"} title={agrandie ? "Rétablir" : "Agrandir"} onclick={agir("toggleMaximize")}>
        <svg viewBox="0 0 10 10" aria-hidden="true">{#if agrandie}<path d="M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" />{:else}<path d="M.5.5h9v9h-9z" />{/if}</svg>
      </button>
      <button type="button" tabindex="-1" class="fermer" aria-label="Fermer le logiciel" title="Fermer" onclick={agir("close")}><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0 0l10 10M10 0L0 10" /></svg></button>
    </div>
  {/if}
{/if}

<style>
  /* En pixels : ces éléments suivent les réglages du système, pas la taille du texte du logiciel. */
  .bande{ position: fixed; inset: 0 0 auto; height: 34px; z-index: 39; }
  .boutons{ position: fixed; top: 0; right: 0; z-index: 40; display: flex; color: var(--encre); }
  /* Après l'ouverture animée de la boîte, qui déplacerait les boutons avec elle. */
  .dialogue{ color: #fff; animation: vient .01s .26s both; }
  button{ display: grid; place-content: center; width: 46px; height: 34px; padding: 0; border: 0; border-radius: 0; background: transparent; color: inherit; transition: background-color .12s; }
  button:hover{ background: color-mix(in srgb, currentColor 14%, transparent); }
  button:active{ background: color-mix(in srgb, currentColor 22%, transparent); }
  .fermer:hover, .fermer:active{ background: #c42b1c; color: #fff; }
  svg{ width: 10px; height: 10px; fill: none; stroke: currentColor; stroke-width: 1; overflow: visible; }
  @keyframes vient{ from{ visibility: hidden; } to{ visibility: visible; } }
  @media (forced-colors: active){ .boutons{ background: Canvas; color: CanvasText; } button:hover{ background: Highlight; color: HighlightText; } }
</style>
