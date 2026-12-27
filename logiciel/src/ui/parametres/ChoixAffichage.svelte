<script lang="ts">
  import { Segment } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { changerReglages } from "./regler.ts";
  const { etat }: { etat: Etat } = $props();
  const r = $derived(etat.dossier.reglages);
</script>

<div class="choix">
  <Segment legende="Taille du texte" legendeVisible valeur={r.tailleTexte} onchange={(v) => changerReglages(etat, { tailleTexte: v })} options={[{ valeur: "normale", texte: "Normale" }, { valeur: "grande", texte: "Grande" }, { valeur: "tres-grande", texte: "Très grande" }]} />
  <Segment legende="Vue de la saisie" legendeVisible valeur={r.vueSaisie} onchange={(v) => changerReglages(etat, { vueSaisie: v })} options={[{ valeur: "semaine", texte: "Semaine par semaine" }, { valeur: "tableau", texte: "Tableau" }, { valeur: "jour", texte: "Jour par jour" }]} />
  <Segment legende="Animations" legendeVisible valeur={r.animations ? "oui" : "non"} onchange={(v) => changerReglages(etat, { animations: v === "oui" })} options={[{ valeur: "oui", texte: "Oui" }, { valeur: "non", texte: "Non" }]} />
</div>

<style>.choix{ display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }</style>
