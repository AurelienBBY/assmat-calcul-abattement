<script lang="ts">
  import { tableau, type MessageBref } from "./messages.svelte.ts";
  /** Usage interne : Message et Fenetre. Les deux zones d'annonce existent avant tout message, sinon il ne serait pas lu. */
  let { fenetre }: { fenetre?: string | undefined } = $props();
  const active = $derived(tableau.fenetres.at(-1) === fenetre);

  let avant: Element | null = null;
  function entrer(e: FocusEvent & { currentTarget: HTMLElement }): void {
    tableau.retenu = true;
    if (e.relatedTarget instanceof Element && !e.currentTarget.contains(e.relatedTarget)) avant = e.relatedTarget;
  }
  function fermer(m: MessageBref, faire?: () => void): void {
    tableau.fermer(m);
    if (avant instanceof HTMLElement && avant.isConnected) avant.focus({ preventScroll: true });
    faire?.();
  }
</script>

{#snippet bloc(m: MessageBref)}
  {#key m}
    <div class={["message", m.genre]}>
      <span>{m.texte}</span>
      {#if m.action}<button type="button" onclick={() => fermer(m, m.action?.faire)}>{m.action.texte}</button>{/if}
      {#if m.genre === "erreur"}<button type="button" onclick={() => fermer(m)}>Fermer</button>{/if}
    </div>
  {/key}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions (le survol ne fait que retenir le message) -->
<div class="zone" onpointerenter={() => { tableau.retenu = true; }} onpointerleave={() => { tableau.retenu = false; }} onfocusin={entrer} onfocusout={() => { tableau.retenu = false; }}>
  <div role="alert">{#if active && tableau.erreur}{@render bloc(tableau.erreur)}{/if}</div>
  <div role="status">{#if active && tableau.info}{@render bloc(tableau.info)}{/if}</div>
</div>

<style>
  .zone{ position: fixed; z-index: 50; left: 50%; bottom: 1.4rem; transform: translateX(-50%); display: grid; justify-items: center; width: max-content; max-width: calc(100vw - 2rem); }
  .message{ display: flex; align-items: center; gap: var(--e-2); min-height: 3rem; margin-top: .5rem; padding: .3rem .5rem .3rem 1.05rem; border: 2px solid transparent; border-radius: var(--r-moyen); background: var(--encre); color: var(--sur-encre); box-shadow: var(--ombre); font-size: .95rem; animation: arrive .3s var(--courbe); }
  .erreur{ background: var(--papier); color: var(--alerte); border-color: var(--alerte); font-weight: 700; }
  .message span{ min-width: 0; padding-right: .5rem; }
  button{ flex: none; min-height: 44px; padding: 0 .8rem; border: 0; border-radius: var(--r-petit); background: transparent; color: inherit; font-weight: 800; text-decoration: underline; text-underline-offset: .2em; }
  button:hover{ background: color-mix(in oklab, currentColor 12%, transparent); }
  button:focus-visible{ outline-color: currentColor; outline-offset: -4px; box-shadow: none; }
  @keyframes arrive{ from{ opacity: 0; transform: translateY(1rem); } }
</style>
