<script lang="ts">
  /** Arrivée et départ d'un horaire (ou début et fin d'une réunion). */
  import type { Creneau } from "../../../core/modele.ts";
  import type { Minutes } from "../../../core/types.ts";
  import { ChampHeure } from "../../composants/index.ts";
  import { cleBord, type Bord } from "./outils.ts";
  import { tirage } from "./tirage.svelte.ts";

  interface Props {
    nom: string;
    bord: Omit<Bord, "champ">;
    creneau: Creneau;
    /** Heures proposées par − et + quand le champ est vide. */
    habituel: Creneau | null;
    mots?: readonly [string, string];
    erreur?: string | undefined;
    /** Une ligne facultative encore vide n'est pas signalée comme manquante. */
    facultatif?: boolean;
    onheure: (champ: keyof Creneau, v: Minutes | null) => void;
  }
  const { nom, bord, creneau, habituel, mots = ["Arrivée", "Départ"], erreur, facultatif = false, onheure }: Props = $props();
  const attendue = $derived(!facultatif || creneau.arrivee !== null || creneau.depart !== null);
</script>

{#snippet champ(c: keyof Creneau, mot: string)}
  <div class="un" data-arret data-champ={`${bord.ligne}|${bord.rang}|${c}`}>
    <span class="mot" aria-hidden="true">{mot}</span>
    <ChampHeure etiquette={`${nom}, ${mot.toLowerCase()}`} etiquetteCachee {attendue} valeur={tirage.heure(cleBord({ ...bord, champ: c }), creneau[c])}
      habituelle={habituel?.[c] ?? null} erreur={c === "depart" ? erreur : undefined} onchange={(v) => onheure(c, v)} />
  </div>
{/snippet}
<div class="heures">
  {@render champ("arrivee", mots[0])}
  <i aria-hidden="true">→</i>
  {@render champ("depart", mots[1])}
</div>

<style>
  .heures{ display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: .35rem .3rem; min-width: 0; }
  .un{ max-width: 10.5rem; }
  .mot{ display: block; margin-bottom: .2rem; text-align: center; font-size: var(--t-note); color: var(--doux); }
  i{ font-style: normal; color: var(--doux); padding-top: 2.1rem; }
  @container fiche (max-width: 22rem){ i{ display: none; } .heures{ justify-content: center; gap: .6rem; } }
</style>
