<script lang="ts" module>
  export interface MessageBref {
    readonly texte: string;
    /** Exemple : { texte: "Annuler", faire } */
    readonly action?: { readonly texte: string; readonly faire: () => void };
  }
</script>

<script lang="ts">
  /** Un nouvel objet `message` remplace le précédent et relance le délai. Garder ce composant toujours en place : c'est lui que lit le lecteur d'écran. */
  let { message, onfini }: { message: MessageBref | null; onfini: () => void } = $props();
  let retenu = $state(false);

  // Le délai repart de zéro quand la souris ou le clavier quitte le message.
  $effect(() => {
    if (!message || retenu) return;
    const attente = message.action ? 8000 : Math.max(4000, message.texte.length * 65);
    const minuterie = setTimeout(onfini, attente);
    return () => clearTimeout(minuterie);
  });
  function agir(): void { const action = message?.action; onfini(); action?.faire(); }
  $effect(() => { if (!message) retenu = false; });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (le survol ne fait que retenir le message) -->
<div class="zone" onpointerenter={() => { retenu = true; }} onpointerleave={() => { retenu = false; }} onfocusin={() => { retenu = true; }} onfocusout={() => { retenu = false; }}>
  <div role="status">
    {#if message}
      {#key message}
        <div class="message">
          <span>{message.texte}</span>
          {#if message.action}<button type="button" onclick={agir}>{message.action.texte}</button>{/if}
        </div>
      {/key}
    {/if}
  </div>
</div>

<style>
  .zone{ position: fixed; z-index: 50; left: 50%; bottom: 1.4rem; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 2rem); }
  .message{ display: flex; align-items: center; gap: var(--e-3); min-height: 3rem; padding: .3rem .5rem .3rem 1.05rem; border-radius: var(--r-moyen); background: var(--encre); color: var(--sur-encre); box-shadow: var(--ombre); font-size: .95rem; animation: arrive .3s var(--courbe); }
  .message span{ padding-right: .5rem; }
  button{ flex: none; min-height: 44px; padding: 0 .8rem; border: 0; border-radius: var(--r-petit); background: transparent; color: inherit; font-weight: 800; text-decoration: underline; text-underline-offset: .2em; }
  button:hover{ background: color-mix(in oklab, currentColor 16%, transparent); }
  button:focus-visible{ outline-color: currentColor; outline-offset: -4px; box-shadow: none; }
  @keyframes arrive{ from{ opacity: 0; transform: translateY(1rem); } }
</style>
