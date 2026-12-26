<script lang="ts" module>
  /** L'état est toujours écrit : la couleur ne fait que l'appuyer. */
  const ETATS = {
    cloture: { texte: "Clôturé", ton: "ok" },
    declare: { texte: "Déclarée", ton: "ok" },
    "en-cours": { texte: "En cours", ton: "neutre" },
    "a-completer": { texte: "À compléter", ton: "alerte" },
    "a-cloturer": { texte: "À clôturer", ton: "alerte" },
    "a-venir": { texte: "À venir", ton: "neutre" },
    vide: { texte: "Vide", ton: "neutre" },
    info: { texte: "Information", ton: "neutre" },
  } as const;
  export type EtatEtiquette = keyof typeof ETATS;
</script>

<script lang="ts">
  let { etat, texte }: { etat: EtatEtiquette; texte?: string | undefined } = $props();
</script>

<span class={ETATS[etat].ton}>{texte ?? ETATS[etat].texte}</span>

<style>
  span{ display: inline-flex; align-items: center; justify-self: start; width: max-content; max-width: 100%; border: 1px solid currentColor; border-radius: var(--r-rond); padding: .18rem .65rem; font-size: var(--t-note); font-weight: 700; font-family: var(--police); letter-spacing: 0; line-height: 1.3; }
  .ok{ background: var(--ok-fond); color: var(--ok); }
  .neutre{ background: var(--surface-2); color: var(--doux); }
  .alerte{ background: var(--papier); color: var(--alerte); }
</style>
