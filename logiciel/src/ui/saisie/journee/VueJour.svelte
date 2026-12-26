<script lang="ts">
  /** Un petit calendrier à gauche, la journée choisie à droite. */
  import { tick } from "svelte";
  import { datesDuMois, jourSemaine } from "../../../core/calendrier.ts";
  import { moisEnCours, pointsACompleter } from "../../../core/mois.ts";
  import type { DateIso } from "../../../core/types.ts";
  import { Bouton, peutQuitter } from "../../composants/index.ts";
  import { dateLongue, pluriel } from "../../formats.ts";
  import FicheJour from "../jour/FicheJour.svelte";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { figer } from "../tableau/figer.svelte.ts";
  import FinPresences from "../tableau/FinPresences.svelte";
  import { creerColonnes, etatEnMots, MOTIFS, MOTIFS_ENFANT, type Colonne } from "../tableau/grille.ts";
  import MoisVide from "../tableau/MoisVide.svelte";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const mois = $derived(ouvert.mois), enfants = $derived(ouvert.etat.dossier.enfants), aujourdhui = $derived(ouvert.ctx.aujourdhui);
  const limite = $derived(moisEnCours({ annee: ouvert.annee, mois: ouvert.numero }, aujourdhui) ? aujourdhui : null);
  const calculer = creerColonnes();
  const tous = $derived(calculer(mois, datesDuMois(ouvert.annee, ouvert.numero), { enfants }, limite));
  const aCompleter = $derived(ouvert.verrou ? [] : [...new Set(pointsACompleter(mois, enfants, limite).map((p) => p.date))]);

  const reste = figer(() => aCompleter);

  /** Jour choisi dans une autre vue, sinon le premier à compléter, sinon aujourd'hui, sinon le premier jour d'accueil. */
  const date = $derived.by((): DateIso | null => {
    if (ouvert.jour?.startsWith(ouvert.cle)) return ouvert.jour;
    return aCompleter[0] ?? tous.find((c) => c.date === aujourdhui && c.etat !== "repos")?.date ?? tous.find((c) => c.etat === "ouvert")?.date ?? tous.find((c) => c.etat !== "repos")?.date ?? null;
  });
  $effect(() => { if (date && ouvert.jour !== date) ouvert.jour = date; });

  // Samedi et dimanche ne prennent de la place que s'ils portent une saisie, ou s'ils sont choisis.
  const semaineLongue = $derived(tous.some((c) => c.weekend && (c.etat !== "repos" || c.date === date)));
  const jours = $derived(tous.filter((c) => semaineLongue || !c.weekend)), titres = $derived(["lun", "mar", "mer", "jeu", "ven", ...(semaineLongue ? ["sam", "dim"] : [])]);
  const place = $derived(jours.findIndex((c) => c.date === date)), suivantACompleter = $derived(aCompleter.find((d) => date !== null && d > date) ?? aCompleter.find((d) => d !== date) ?? null);

  let calendrier: HTMLElement | undefined = $state(), journee: HTMLElement | undefined = $state();
  /** `foyer` : où va le clavier ensuite ; sinon il reste sur le bouton pressé. */
  async function choisir(d: DateIso | undefined, foyer?: "calendrier" | "journee"): Promise<void> {
    if (!d || !peutQuitter()) return;
    ouvert.jour = d; await tick();
    if (foyer === "calendrier") calendrier?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
    else if (foyer === "journee" || document.activeElement === document.body) journee?.focus({ preventScroll: true });
  }
  function clavier(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey || place < 0) return;
    const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -titres.length, ArrowDown: titres.length }[e.key];
    const but = e.key === "Home" ? jours[0] : e.key === "End" ? jours[jours.length - 1] : pas ? jours[place + pas] : undefined;
    if (pas || e.key === "Home" || e.key === "End") { e.preventDefault(); void choisir(but?.date, "calendrier"); }
  }
  const absents = (c: Colonne): string[] => [...new Set([...c.cellules.values()].flatMap((x) => (x.genre === "simple" && x.motif ? [MOTIFS_ENFANT[x.motif].code] : [])))];
  const note = (c: Colonne): string => (c.aCompleter ? "" : c.motif ? MOTIFS[c.motif].code : c.etat === "ferie" ? "férié" : absents(c).join(" ") || (c.modifie ? "modif." : ""));
  const genre = (c: Colonne): string => (c.aCompleter ? "manque" : c.motif ? "absente" : c.etat === "ferie" ? "ferie" : absents(c).length ? "enfant-absent" : c.modifie ? "modifie" : "");
</script>

{#if !mois.jours.length}<MoisVide {ouvert} />{:else}
<div class="vue">
  <div class="gauche">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions (les flèches passent d'un vrai bouton à l'autre) -->
    <div class={["calendrier nombre", { longue: semaineLongue }]} role="group" aria-label="Choisir un jour" bind:this={calendrier} onkeydown={clavier}>
      {#each titres as t (t)}<small aria-hidden="true">{t}</small>{/each}
      {#each jours as c, n (c.date)}
        <button type="button" class={genre(c)} style:grid-column-start={n === 0 ? jourSemaine(c.date) + 1 : undefined} tabindex={c.date === date ? 0 : -1} aria-pressed={c.date === date}
          aria-current={c.date === aujourdhui ? "date" : undefined} aria-label={[dateLongue(c.date), etatEnMots(c)].filter(Boolean).join(", ")} title={etatEnMots(c) || undefined} onclick={() => { void choisir(c.date); }}>
          <b>{c.numero}</b>{#if note(c)}<small>{note(c)}</small>{/if}
        </button>
      {/each}
    </div>
    <ul class="legende">
      <li><i class="manque"></i>À compléter</li><li><i class="modifie"></i>Modifié</li><li><i class="absente"></i>Ass. mat. absente</li><li><i class="enfant-absent"></i>Enfant absent</li>
    </ul>
    {#if reste.valeur.length}
      <div class="reste">
        <p>{pluriel(reste.valeur.length, "jour")} à compléter :</p>
        <div class="rangee">{#each reste.valeur as d (d)}<button type="button" aria-label={dateLongue(d)} aria-pressed={d === date} onclick={() => { void choisir(d); }}>le {Number(d.slice(8))}</button>{/each}</div>
      </div>
    {/if}
  </div>
  <div class="droite">
    <div class="rangee navigue">
      <Bouton icone="precedent" disabled={place <= 0} onclick={() => { void choisir(jours[place - 1]?.date); }}>Jour précédent</Bouton>
      <Bouton icone="suivant" disabled={place < 0 || place >= jours.length - 1} onclick={() => { void choisir(jours[place + 1]?.date); }}>Jour suivant</Bouton>
      {#if suivantACompleter}<Bouton genre="principal" onclick={() => { void choisir(suivantACompleter, "journee"); }}>Suivant à compléter : {dateLongue(suivantACompleter)}</Bouton>{/if}
    </div>
    {#if date}<section bind:this={journee} tabindex="-1" aria-label={`Journée du ${dateLongue(date)}`}><FicheJour {ouvert} {date} large /></section>{/if}
    {#if !reste.valeur.length}<FinPresences {ouvert} />{/if}
  </div>
</div>
{/if}

<style>
  .vue{ display: grid; gap: 1.4rem;
    /* Mêmes couleurs que le tableau, absentes de jetons.css. */
    --rayure: #dcd9e4; --absent: #d5dcfb; }
  @media (prefers-color-scheme: dark){ .vue{ --rayure: #574f6b; --absent: #38427a; } }
  .vue{ grid-template-columns: minmax(15.5rem, 17rem) minmax(0, 1fr); align-items: start; }
  .gauche, .droite{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .8rem; min-width: 0; }
  @media (max-width: 56rem){ .vue{ grid-template-columns: minmax(0, 1fr); } .gauche{ max-width: 24rem; } }
  .calendrier{ display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: .35rem; text-align: center; }
  .longue{ grid-template-columns: repeat(7, minmax(0, 1fr)); }
  small{ font-size: var(--t-note); line-height: 1; letter-spacing: -.02em; color: var(--doux); }
  .calendrier button{ display: grid; place-content: center; min-width: 0; min-height: var(--cible); padding: .1rem 0; border: 1px solid var(--trait-champ); border-radius: .6rem; background: var(--papier); line-height: 1.1; }
  .calendrier button b{ font-weight: 650; }
  .calendrier button small{ color: inherit; font-weight: 800; font-size: .78rem; }
  .calendrier button:hover{ border-color: var(--encre); box-shadow: inset 0 0 0 1px var(--encre); }
  .calendrier button[aria-pressed="true"]{ outline: 3px solid var(--encre); outline-offset: 2px; }
  .calendrier button:focus-visible{ outline: 4px solid var(--foyer); outline-offset: 2px; }
  .calendrier .manque{ border: 3px solid var(--alerte); color: var(--alerte); }
  .calendrier .modifie{ border: 2px solid var(--encre); }
  .enfant-absent{ background: var(--absent) !important; }
  .absente, .ferie{ background: repeating-linear-gradient(-45deg, var(--rayure) 0 5px, var(--papier) 5px 10px) !important; }
  .ferie{ background: repeating-linear-gradient(45deg, var(--rayure) 0 2px, var(--papier) 2px 8px) !important; }
  .calendrier :is(.absente, .ferie) :is(b, small){ justify-self: center; padding: 0 .2rem; border-radius: .25rem; background: var(--papier); }
  .legende{ list-style: none; display: flex; flex-wrap: wrap; gap: .3rem 1rem; margin: 0; padding: 0; font-size: var(--t-petit); color: var(--doux); }
  .legende li{ display: flex; align-items: center; gap: .4rem; }
  .legende i{ flex: none; width: 1.1rem; height: 1.1rem; border: 1px solid var(--trait-champ); border-radius: .25rem; }
  .legende .manque{ border: 3px solid var(--alerte); } .legende .modifie{ border: 2px solid var(--encre); }
  .reste{ display: grid; gap: .4rem; }
  .reste p{ color: var(--alerte); font-weight: 700; }
  .reste button{ min-width: 3.4rem; min-height: var(--cible); padding: .2rem .8rem; border: 1px solid var(--alerte); border-radius: var(--r-rond); background: var(--papier); color: var(--alerte); font-weight: 700; }
  .reste button:hover{ background: var(--surface-2); }
  .reste button[aria-pressed="true"]{ border-width: 3px; }
  section:focus-visible{ outline-offset: 4px; }
  @media (forced-colors: active){
    .absente, .ferie{ forced-color-adjust: none; --rayure: GrayText; --papier: Canvas; color: CanvasText; border-color: CanvasText; }
    .calendrier .manque, .legende .manque{ border-color: Highlight; }
    .enfant-absent{ border-style: dashed !important; }
    .calendrier button[aria-pressed="true"]{ outline-color: Highlight; }
  }
</style>
