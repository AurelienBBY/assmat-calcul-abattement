<script lang="ts">
  const { nom, actif, decrit, onchange }: { nom: string; actif: boolean; /** Identifiant du texte qui dit pourquoi il est retenu. */ decrit?: string | undefined; onchange: (actif: boolean) => void } = $props();
</script>

<button type="button" role="switch" aria-checked={actif} aria-label={nom} aria-describedby={decrit} onclick={(e) => { if (e.detail < 2) onchange(!actif); }}><i aria-hidden="true"></i><span aria-hidden="true">{actif ? "Activé" : "Désactivé"}</span></button>

<style>
  button{ display: inline-flex; align-items: center; gap: .55rem; min-height: var(--cible); padding: 0 .3rem; border: 0; border-radius: var(--r-rond); background: none; font-weight: 700; font-size: var(--t-petit); }
  i{ position: relative; flex: none; width: 3.1rem; height: 1.8rem; border: 2px solid var(--trait-champ); border-radius: var(--r-rond); background: var(--papier); transition: background-color .18s; }
  i::after{ content: ""; position: absolute; top: 50%; left: .25rem; width: 1.05rem; height: 1.05rem; border-radius: 50%; background: var(--trait-champ); transform: translateY(-50%); transition: left .18s, background-color .18s; }
  button:hover i{ background: var(--survol); }
  [aria-checked="true"] i, [aria-checked="true"]:hover i{ background: var(--encre); border-color: var(--encre); }
  [aria-checked="true"] i::after{ left: 1.55rem; background: var(--sur-encre); }
  @media (forced-colors: active){ i{ forced-color-adjust: none; background: Canvas; border-color: ButtonText; } i::after{ background: ButtonText; } [aria-checked="true"] i{ background: Highlight; border-color: Highlight; } [aria-checked="true"] i::after{ background: HighlightText; } }
</style>
