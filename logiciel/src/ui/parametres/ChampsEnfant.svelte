<script lang="ts">
  /** Prénom, dates et horaires d'un nouvel enfant. */
  import type { DateIso } from "../../core/types.ts";
  import { ChampTexte } from "../composants/index.ts";
  import ChampDate from "../saisie/absences/ChampDate.svelte";
  import ChampsHoraires from "./ChampsHoraires.svelte";
  import type { Faute, SaisieEnfant } from "./enfant.ts";
  const { valeur, onchange, repere, weekend, faute = null }: { valeur: SaisieEnfant; onchange: (e: SaisieEnfant) => void; repere: DateIso; weekend: boolean; faute?: Faute | null } = $props();
  const erreur = (champ: string): string | undefined => (faute?.champ === champ ? faute.texte : undefined);
</script>

<div data-champ="prenom"><ChampTexte etiquette="Prénom" valeur={valeur.prenom} onchange={(v) => onchange({ ...valeur, prenom: v })} longueurMax={100} erreur={erreur("prenom")} /></div>
<div class="deux">
  <div data-champ="premier"><ChampDate etiquette="Premier jour d'accueil" valeur={valeur.premierJour} onchange={(d) => onchange({ ...valeur, premierJour: d })} {repere} erreur={erreur("premier")} /></div>
  <div data-champ="dernier"><ChampDate etiquette="Dernier jour (si connu)" valeur={valeur.dernierJour} onchange={(d) => onchange({ ...valeur, dernierJour: d })} {repere} erreur={erreur("dernier")} /></div>
</div>
<p class="petit doux">Les dates sont facultatives. Sans premier jour, l'enfant est considéré comme déjà accueilli.</p>
<ChampsHoraires {weekend} valeur={valeur.semaine} onchange={(semaine) => onchange({ ...valeur, semaine })} {faute} />

<style>
  .deux{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: .9rem; align-items: start; }
</style>
