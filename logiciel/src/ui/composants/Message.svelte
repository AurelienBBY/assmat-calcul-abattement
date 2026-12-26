<script lang="ts">
  import { untrack } from "svelte";
  import { tableau, type MessageBref } from "./messages.svelte.ts";
  import ZoneMessages from "./ZoneMessages.svelte";
  /**
   * À poser une fois, toujours en place. Un nouvel objet `message` remplace le précédent, mais jamais une erreur encore affichée.
   * `onfini` n'est appelé que si le message terminé est toujours celui de l'appelant.
   */
  let { message, onfini }: { message: MessageBref | null; onfini: () => void } = $props();

  $effect.pre(() => { const m = message; untrack(() => tableau.poser(m)); });
  $effect(() => {
    tableau.onfini = (m) => { if (m === message) onfini(); };
    return () => { tableau.onfini = () => {}; tableau.info = tableau.erreur = null; };
  });
  // Le délai repart de zéro quand la souris ou le clavier quitte le message.
  $effect(() => {
    const m = tableau.info;
    if (!m || tableau.retenu) return;
    const minuterie = setTimeout(() => tableau.fermer(m), m.action ? 8000 : Math.max(4000, m.texte.length * 65));
    return () => clearTimeout(minuterie);
  });
</script>

<ZoneMessages />
