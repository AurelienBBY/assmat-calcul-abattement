<script lang="ts">
  /**
   * Champ de texte et calendrier maison, plutôt que `input type="date"` : le champ natif change d'ordre (jour/mois) selon la langue de
   * Windows, n'a pas le même calendrier dans WebView2 et Safari, et rend une chaîne vide pour une date à moitié tapée, qui serait
   * alors prise pour « pas de date ». Ici, un texte incompris reste affiché, et la date lue est réécrite avec son jour de semaine.
   */
  import { tick } from "svelte";
  import { ajouterJours, bornesMois, datesDuMois, estWeekend, ferieLe, jourSemaine } from "../../../core/calendrier.ts";
  import type { DateIso } from "../../../core/types.ts";
  import Champ from "../../composants/Champ.svelte";
  import { BoutonRond, Icone } from "../../composants/index.ts";
  import { creerSaisie } from "../../composants/saisie.svelte.ts";
  import { dateComplete, dateLongue, majuscule, moisAnnee } from "../../formats.ts";
  import { ecrireDate, lireDateSaisie } from "./dates.ts";

  interface Props {
    etiquette: string;
    valeur: DateIso | null;
    onchange: (d: DateIso | null) => void;
    /** Pour l'année quand elle n'est pas tapée, et pour le mois montré par le calendrier. */
    repere: DateIso;
    erreur?: string | undefined;
    premier?: boolean;
  }
  let { etiquette, valeur, onchange, repere, erreur, premier = false }: Props = $props();
  const s = creerSaisie<DateIso>(() => ({ valeur: () => valeur, lire: (t) => lireDateSaisie(t, repere), ecrire: ecrireDate, onchange, onincompris: undefined }));
  let entree: HTMLInputElement | undefined = $state(), bouton: HTMLButtonElement | undefined = $state(), grille: HTMLElement | undefined = $state();
  $effect(() => { void valeur; s.suivre(document.activeElement === entree && s.enCours); });

  const id = $props.id();
  let ouvert = $state(false), vise = $state.raw<DateIso>("2000-01-01" as DateIso);
  const annee = $derived(Number(vise.slice(0, 4))), mois = $derived(Number(vise.slice(5, 7))), jours = $derived(datesDuMois(annee, mois));
  async function viser(d: DateIso): Promise<void> { vise = d; await tick(); grille?.querySelector<HTMLElement>("[tabindex='0']")?.focus(); }
  function changerMois(d: DateIso, sens: 1 | -1): DateIso {
    const n = Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1 + sens, b = bornesMois(Math.floor(n / 12), (n % 12) + 1), voulu = `${b.premier.slice(0, 8)}${d.slice(8)}` as DateIso;
    return voulu > b.dernier ? b.dernier : voulu;
  }
  async function basculer(): Promise<void> {
    if (ouvert) { ouvert = false; return; }
    if (!s.valider()) { entree?.focus(); return; }
    ouvert = true; await viser(valeur ?? repere);
    grille?.scrollIntoView({ block: "center" }); // sinon le pied de la fenêtre peut le couvrir
  }
  function choisir(d: DateIso): void { ouvert = false; onchange(d); bouton?.focus(); }
  function clavier(e: KeyboardEvent): void {
    if (e.key === "Escape") { e.preventDefault(); ouvert = false; bouton?.focus(); return; } // ferme le calendrier, pas la fenêtre
    if (!(e.target instanceof Element) || !grille?.contains(e.target)) return;
    const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], vers = pas ? ajouterJours(vise, pas) : e.key === "PageUp" ? changerMois(vise, -1) : e.key === "PageDown" ? changerMois(vise, 1) : null;
    if (vers) { e.preventDefault(); void viser(vers); }
  }
</script>

<div class="date">
  <Champ {etiquette} erreur={s.signale ? "Date non comprise. Exemple : 03/02/2027." : erreur} onretablir={s.signale ? () => { s.annuler(); entree?.focus(); } : undefined}>
    {#snippet children(lien)}
      <div class={["cadre", { faux: lien["aria-invalid"] }]}>
        <input {...lien} aria-describedby={[lien["aria-describedby"], `${id}-lu`].filter(Boolean).join(" ")} bind:this={entree} data-premier={premier || undefined} data-incompris={s.incompris || undefined} type="text" inputmode="numeric" autocomplete="off" class="nombre" placeholder="jj/mm/aaaa"
          value={s.texte} onfocus={(e) => e.currentTarget.select()} oninput={(e) => s.frapper(e.currentTarget.value)} onblur={() => s.valider()} onkeydown={(e) => s.clavier(e)} />
        <button type="button" bind:this={bouton} aria-label={`${etiquette} : ouvrir le calendrier`} title="Calendrier" aria-expanded={ouvert} onclick={() => { void basculer(); }}><Icone nom="annees" /></button>
      </div>
    {/snippet}
  </Champ>
  <p id={`${id}-lu`} class="lu petit doux" aria-live="polite">{valeur && !s.enCours ? majuscule(dateLongue(valeur)) : ""}</p>
  {#if ouvert}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions (les flèches passent d'un vrai bouton à l'autre) -->
    <div class="calendrier" role="group" aria-label={`${etiquette}, calendrier`} onkeydown={clavier}>
      <div class="tete">
        <BoutonRond nom="Mois précédent" icone="precedent" onclick={() => { vise = changerMois(vise, -1); }} />
        <b role="status">{majuscule(moisAnnee(annee, mois))}</b>
        <BoutonRond nom="Mois suivant" icone="suivant" onclick={() => { vise = changerMois(vise, 1); }} />
      </div>
      <div class="grille nombre" bind:this={grille}>
        {#each ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"] as t (t)}<small aria-hidden="true">{t}</small>{/each}
        {#each jours as d, n (d)}
          <button type="button" class={{ repos: estWeekend(d) || ferieLe(d) }} style:grid-column-start={n === 0 ? jourSemaine(d) + 1 : undefined} tabindex={d === vise ? 0 : -1} aria-pressed={d === valeur}
            title={ferieLe(d) ?? undefined} aria-label={`${dateLongue(d).split(" ")[0]} ${dateComplete(d)}${ferieLe(d) ? `, férié, ${ferieLe(d)}` : ""}`} onclick={() => choisir(d)}>{Number(d.slice(8))}</button>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .date{ display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: .25rem; min-width: 0; }
  .lu{ min-height: 1.45em; } /* place réservée : la fenêtre ne bouge pas quand on quitte le champ */
  .cadre{ display: flex; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); }
  .cadre:focus-within{ outline: 3px solid var(--foyer); outline-offset: 2px; }
  .faux{ border: 2px solid var(--alerte); }
  input{ flex: 1; min-width: 0; min-height: var(--cible); padding: .45rem .75rem; border: 0; border-radius: inherit; background: transparent; }
  input:focus-visible{ outline: none; box-shadow: none; }
  input::placeholder{ color: var(--doux); opacity: 1; }
  .cadre button{ flex: none; display: grid; place-items: center; width: var(--cible); padding: 0; border: 0; border-radius: var(--r-petit); background: transparent; }
  button:hover{ background: var(--survol); }
  .cadre button:focus-visible{ outline-offset: -4px; box-shadow: none; }
  .calendrier{ display: grid; gap: .4rem; padding: .6rem; border: 1px solid var(--trait-champ); border-radius: var(--r-moyen); background: var(--surface); }
  .tete{ display: flex; align-items: center; justify-content: space-between; gap: .4rem; text-align: center; }
  .grille{ display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; text-align: center; }
  small{ color: var(--doux); font-size: var(--t-note); }
  .grille button{ min-height: 2.3rem; padding: 0; border: 1px solid transparent; border-radius: .5rem; background: var(--papier); font-weight: 650; }
  .grille button.repos{ background: var(--surface-2); color: var(--doux); }
  .grille button:hover{ background: var(--survol); color: var(--encre); }
  .grille button[aria-pressed="true"]{ background: var(--encre); color: var(--sur-encre); }
  @media (forced-colors: active){ .grille button[aria-pressed="true"]{ forced-color-adjust: none; background: Highlight; color: HighlightText; } }
</style>
