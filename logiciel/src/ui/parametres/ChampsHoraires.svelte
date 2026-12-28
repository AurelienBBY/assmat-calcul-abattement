<script lang="ts">
  /** Horaires habituels : des jours et un horaire commun, ou un horaire par jour. */
  import type { Creneau } from "../../core/modele.ts";
  import type { Minutes } from "../../core/types.ts";
  import { Bouton, Case, ChampHeure } from "../composants/index.ts";
  import { majuscule } from "../formats.ts";
  import { basculer, JOURS, type Faute, type SaisieSemaine } from "./enfant.ts";
  /** `weekend` : samedi et dimanche proposés. Déjà remplis, ils sont toujours là. */
  const { valeur, onchange, weekend, faute = null }: { valeur: SaisieSemaine; onchange: (s: SaisieSemaine) => void; weekend: boolean; faute?: Faute | null } = $props();
  const nombre = $derived(weekend || [5, 6].some((i) => valeur.jours[i] || (valeur.parJour[i]?.arrivee ?? valeur.parJour[i]?.depart ?? null) !== null) ? 7 : 5);
  const id = $props.id(), HUIT = 480 as Minutes, DIX_SEPT = 1020 as Minutes;
  const jour = (i: number, c: Partial<Creneau>): void => { onchange({ ...valeur, parJour: valeur.parJour.map((x, k) => (k === i ? { ...x, ...c } : x)) }); };
  const erreur = (champ: string): string | undefined => (faute?.champ === champ ? faute.texte : undefined);
</script>

<div class="bloc" role="group" aria-labelledby={id}>
  <b {id}>Horaires habituels</b>
  {#if valeur.differents}
    <div class="parjour">
      {#each valeur.parJour.slice(0, nombre) as c, i (i)}
        {const nom = $derived(JOURS[i] ?? "")}
        <div class="ligne">
          <b>{majuscule(nom)}</b>
          <div data-champ={`arrivee-${i}`}><ChampHeure etiquette={`Arrivée du ${nom}`} etiquetteCachee valeur={c.arrivee} habituelle={HUIT} onchange={(v) => jour(i, { arrivee: v })} erreur={erreur(`arrivee-${i}`)} /></div>
          <span aria-hidden="true">à</span>
          <div data-champ={`depart-${i}`}><ChampHeure etiquette={`Départ du ${nom}`} etiquetteCachee valeur={c.depart} habituelle={DIX_SEPT} onchange={(v) => jour(i, { depart: v })} erreur={erreur(`depart-${i}`)} /></div>
          <Bouton genre="discret" aria-label={`Pas d'accueil le ${nom}`} disabled={c.arrivee === null && c.depart === null} onclick={(e) => { jour(i, { arrivee: null, depart: null }); e.currentTarget.closest(".ligne")?.querySelector("input")?.focus(); }}>Vider</Bouton>
        </div>
      {/each}
    </div>
    <p class="petit doux">Laisser vides les jours sans accueil.</p>
  {:else}
    <div class="jours" style:--n={nombre} role="group" aria-label="Jours d'accueil" data-champ="jours">
      {#each JOURS.slice(0, nombre) as nom, i (nom)}
        <button type="button" aria-pressed={valeur.jours[i] ?? false} aria-label={majuscule(nom)} onclick={() => onchange({ ...valeur, jours: valeur.jours.map((x, k) => (k === i ? !x : x)) })}>{majuscule(nom.slice(0, 3))}</button>
      {/each}
    </div>
    {#if valeur.jours.some(Boolean)}
      <div class="heures">
        <div data-champ="arrivee"><ChampHeure etiquette="Arrivée" valeur={valeur.commun.arrivee} habituelle={HUIT} onchange={(v) => onchange({ ...valeur, commun: { ...valeur.commun, arrivee: v } })} /></div>
        <div data-champ="depart"><ChampHeure etiquette="Départ" valeur={valeur.commun.depart} habituelle={DIX_SEPT} onchange={(v) => onchange({ ...valeur, commun: { ...valeur.commun, depart: v } })} /></div>
      </div>
    {:else}<p class="petit doux">Aucun jour choisi : les mois ne sont pas préremplis pour cet enfant. Ses présences s'ajoutent jour par jour.</p>{/if}
    <p class="alerte" role="alert">{erreur("jours") ?? erreur("arrivee") ?? erreur("depart") ?? ""}</p>
  {/if}
  <Case texte="Horaires différents selon les jours" cochee={valeur.differents} onchange={(v) => onchange(basculer(valeur, v))} />
</div>

<style>
  .bloc, .parjour{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .6rem; min-width: 0; }
  .jours{ display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: .4rem; }
  .jours button{ min-height: var(--cible); padding: .2rem; border: 2px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); font-weight: 700; transition: background-color .18s, color .18s; }
  .jours button:hover{ background: var(--survol); }
  .jours button[aria-pressed="true"]{ background: var(--encre); color: var(--sur-encre); border-color: var(--encre); }
  .heures{ display: flex; flex-wrap: wrap; gap: .6rem 1.4rem; }
  .ligne{ display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .6rem; }
  .ligne > b{ width: 5.4rem; }
  .alerte{ color: var(--alerte); font-weight: 700; }
  .alerte:empty{ display: none; }
  @media (forced-colors: active){ .jours button[aria-pressed="true"]{ forced-color-adjust: none; background: Highlight; color: HighlightText; } }
</style>
