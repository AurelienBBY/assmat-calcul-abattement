<script lang="ts">
  /** Une semaine d'un coup d'œil : barres à tirer, fiche du jour à côté, relecture semaine après semaine. */
  import { tick } from "svelte";
  import { jourSemaine } from "../../core/calendrier.ts";
  import type { Creneau } from "../../core/modele.ts";
  import { nombreDeJours, pointsACompleter, relireSemaine, validerPresences, type EtatSemaine } from "../../core/mois.ts";
  import type { DateIso } from "../../core/types.ts";
  import { mouvementPermis } from "../../ui/affichage.ts";
  import { Bouton, peutQuitter } from "../../ui/composants/index.ts";
  import { pluriel } from "../../ui/formats.ts";
  import FicheJour from "../../ui/saisie/jour/FicheJour.svelte";
  import { bouleverser } from "../../ui/saisie/jour/clics.ts";
  import { arrets, creneauxDe, echelle, etatAffiche, jourAVoir, jourParDefaut, limites, poserHeure, type Bord } from "../../ui/saisie/jour/outils.ts";
  import { tirage } from "../../ui/saisie/jour/tirage.svelte.ts";
  import type { MessageBref } from "../../ui/composants/index.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import MoisVide from "../../ui/saisie/tableau/MoisVide.svelte";
  import BarreSemaines from "./BarreSemaines.svelte";
  import ColonneJour from "./ColonneJour.svelte";
  import { enCours, periode } from "./textes.ts";
  import { semainesAffichees } from "../../ui/saisie/jour/semaines.ts";
  import { heuresDe, tracer, type Barre } from "./trace.ts";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  let vue: HTMLElement | undefined = $state(), sens = $state<"avant" | "apres" | null>(null);

  const semaines = $derived(semainesAffichees(ouvert)), plein = $derived(ouvert.etat.modules.permet("week-end") ? 7 : 5);
  const jour = $derived(ouvert.jour && semaines.some((s) => s.dates.some((d) => d === ouvert.jour)) ? ouvert.jour : jourParDefaut(ouvert));
  // Fixé dès qu'il est connu : sinon il changerait tout seul au fil des corrections.
  $effect(() => { if (jour && ouvert.jour !== jour) ouvert.jour = jour; });
  const semaine = $derived(semaines.find((s) => s.dates.some((d) => d === jour)));
  const jours = $derived((semaine?.dates ?? []).map((d) => tracer(ouvert, d))), notes = $derived(ouvert.etat.modules.notes(ouvert).map((n) => n.notes));
  const e = $derived(echelle(heuresDe(ouvert, jours))), heures = $derived((e.a - e.de) / 60);
  /** Premier mois : les jours d'avant le 1er gardent leur place. */
  const decalage = $derived(jours[0] && semaine?.lundi !== jours[0].date && jours.length < plein ? Math.min(jourSemaine(jours[0].date), Math.max(6, plein) - jours.length) : 0);
  /** Un jour très rempli prend plus de largeur : ses barres restent lisibles. */
  const largeurs = $derived([...Array<number>(decalage).fill(1), ...jours.map((j) => Math.max(1, (j.colonnes.length + (j.aCote ? 1 : 0)) / 3)), ...Array<number>(Math.max(0, plein - jours.length - decalage)).fill(1)].map((n) => `minmax(0, ${n.toFixed(2)}fr)`).join(" "));
  const resume = $derived.by(() => {
    if (!semaine) return "";
    if (semaine.sansRelecture) return "Aucun accueil ces jours-là : rien à relire.";
    const debut = semaine.relue ? "Semaine relue. " : enCours(semaine, ouvert.ctx.aujourdhui) ? "Semaine en cours. " : "";
    if (semaine.aVenir && !debut) return "Semaine à venir, préremplie avec les horaires habituels.";
    if (jours.every((j) => j.etat.genre === "ferme")) return `${debut}Aucun accueil cette semaine.`;
    const n = nombreDeJours(semaine.points), autres = jours.filter((j) => j.etat.genre === "modifie").length;
    const l = [n ? `${pluriel(n, "jour")} à compléter` : "", autres ? `${pluriel(autres, "jour")} ${autres > 1 ? "différents" : "différent"} de l'habitude` : ""].filter(Boolean).join(", ") || "Tout correspond aux horaires habituels";
    return `${debut}${l}.`;
  });
  const pasCommence = $derived(`${ouvert.cle}-01` > ouvert.ctx.aujourdhui);
  const derniere = $derived(semaines.every((s) => s.relue || s === semaine));

  const lundi = $derived(semaine?.lundi);
  $effect(() => { void lundi; return () => tirage.fermer(); });

  // « Il reste un jour à compléter » n'a plus de sens une fois la semaine complétée ou quittée.
  let refus = $state.raw<{ readonly message: MessageBref; readonly lundi: DateIso | undefined } | null>(null);
  const incomplete = $derived(refus !== null && pointsACompleter(ouvert.mois, ouvert.enfants, null).some((x) => semaine?.dates.includes(x.date)));
  $effect(() => { if (!refus || (refus.lundi === lundi && incomplete)) return; if (ouvert.etat.message === refus.message) ouvert.etat.message = null; refus = null; });
  // « Préremplir le mois » a disparu avec le mois vide : le clavier repart du titre.
  let etaitVide = false;
  $effect(() => { const vide = !ouvert.mois.jours.length; if (etaitVide && !vide && document.activeElement === document.body) cibler("[data-semaine]"); etaitVide = vide; });

  const cibler = (q: string): boolean => { const el = vue?.querySelector<HTMLElement>(q); el?.focus({ preventScroll: true }); return Boolean(el); };
  function ouvrir(s: EtatSemaine, date?: DateIso): void {
    sens = !semaine || s.lundi === semaine.lundi ? null : s.lundi > semaine.lundi ? "apres" : "avant";
    ouvert.jour = date ?? jourAVoir(ouvert, s.dates) ?? null;
  }
  async function choisir(d: DateIso, ev: MouseEvent): Promise<void> {
    if (!peutQuitter()) return;
    tirage.fermer();
    const deja = d === jour; ouvert.jour = d;
    await tick();
    if (ev.detail === 0) { if (deja) cibler("[data-titre]"); return; }
    // La fiche est sous la semaine quand la place manque : l'amener à l'écran.
    const f = vue?.querySelector(".place-fiche"), t = vue?.querySelector(".tableau");
    if (f && t && f.getBoundingClientRect().top >= t.getBoundingClientRect().bottom) f.scrollIntoView({ block: "start", behavior: mouvementPermis() ? "smooth" : "auto" });
  }
  async function touche(d: DateIso, ev: KeyboardEvent): Promise<void> {
    const l = semaine?.dates ?? [], i = l.indexOf(d);
    if (ev.key === "Tab" && !ev.shiftKey) {
      const premier = vue && arrets(vue.querySelector(".place-fiche") ?? vue)[0];
      if (premier) { ev.preventDefault(); tirage.fermer(); premier.focus(); }
      return;
    }
    const vers = ev.key === "ArrowRight" ? l[i + 1] : ev.key === "ArrowLeft" ? l[i - 1] : ev.key === "Home" ? l[0] : ev.key === "End" ? l.at(-1) : undefined;
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(ev.key)) return;
    ev.preventDefault();
    if (!vers || vers === d || !peutQuitter()) return;
    ouvert.jour = vers; await tick(); cibler(`[data-jour="${vers}"] > button`);
  }
  function tirer(ev: PointerEvent & { currentTarget: HTMLElement }, date: DateIso, b: Barre, champ: keyof Creneau): void {
    if (ev.button || !ev.isPrimary) return;
    if (ev.pointerType === "touch" && date !== jour) return; // au doigt, le premier appui choisit le jour
    const piste = ev.currentTarget.closest(".corps"); if (!piste) return;
    ev.preventDefault();
    if (!peutQuitter()) return;
    const bord: Bord = { date, ligne: b.ligne, rang: b.rang, champ }, depuis = b.ou[champ === "arrivee" ? 0 : 1];
    const l = creneauxDe(ouvert.mois.jours.find((j) => j.date === date) ?? null, b.ligne, ouvert.etat.dossier.enfants), [min, max] = limites(l, b.rang, champ, depuis), manque = l[b.rang]?.[champ] == null;
    const foyer = date !== jour && document.activeElement?.closest(".fiche");
    ouvert.jour = date;
    if (foyer) void tick().then(() => cibler(`[data-jour="${date}"] > button`)); // le champ de l'autre jour a disparu
    tirage.debuter(ev, { bord, depuis, limites: [Math.max(min, e.de), Math.min(max, e.a)], manque, axe: "y", minutesParPixel: (e.a - e.de) / piste.getBoundingClientRect().height,
      fin: (v) => { if (v !== null) poserHeure(ouvert, bord, v); else if (manque) tirage.fermer(); } });
  }

  async function relire(): Promise<void> {
    if (!semaine || !peutQuitter()) return;
    bouleverser();
    tirage.fermer();
    const r = relireSemaine(ouvert.mois, ouvert.ctx, semaine.lundi);
    if (r.etat === "refuse") { ouvert.etat.message = { texte: r.raison === "semaine-a-venir" ? (pasCommence ? "Relecture possible une fois le mois commencé." : "Relecture possible après le dernier accueil de la semaine.") : "Aucune présence n'est notée ce mois-ci." }; return; }
    if (r.etat === "a-completer") { await completer(r.points[0]?.date, `Il reste ${pluriel(nombreDeJours(r.points), "jour")} à compléter dans cette semaine.`); return; }
    ouvert.changer(() => r.mois);
    const suite = r.prochaine && semaines.find((s) => s.lundi === r.prochaine);
    if (suite) { ouvrir(suite); await tick(); cibler("[data-semaine]"); window.scrollTo(0, 0); return; }
    const reste = pointsACompleter(ouvert.mois, ouvert.enfants, null);
    if (reste.length) { await completer(reste[0]?.date, `Il reste ${pluriel(nombreDeJours(reste), "jour")} à compléter.`); return; }
    if (!ouvert.mois.presencesValidees) ouvert.changer((m, ctx) => { const v = validerPresences(m, ctx); return v.etat === "validees" ? v.mois : m; });
    if (!ouvert.mois.presencesValidees) return;
    ouvert.etat.message = { texte: "Présences validées. Étape suivante : le salaire." };
    ouvert.etape = "salaire";
  }
  /** Mène à ce qui manque : la proposition habituelle, sinon l'heure à saisir ou à corriger. */
  async function completer(date: DateIso | undefined, texte: string): Promise<void> {
    if (date) { ouvert.jour = date; await tick(); }
    const message: MessageBref = { texte };
    ouvert.etat.message = message; refus = { message, lundi };
    if (!cibler(".place-fiche button[data-arret]") && !cibler(".place-fiche [aria-invalid]") && !cibler(".place-fiche input[placeholder='?']")) cibler("[data-titre]");
    vue?.querySelector(".place-fiche .manque")?.scrollIntoView({ block: "nearest" });
  }
  function arreter(): void {
    if (!semaine || !peutQuitter()) return;
    const texte = `Tout est enregistré. Reprise prévue : semaine ${periode(semaine.dates)}.`;
    ouvert.etat.aller("accueil"); ouvert.etat.message = { texte };
  }
</script>

<svelte:window onpointerdown={(ev) => { if (tirage.bord && !tirage.enCours && !(ev.target instanceof Element && ev.target.closest(".place, .message"))) tirage.fermer(); }}
  onkeydown={(ev) => { if (ev.key === "Escape" && tirage.bord && !tirage.enCours && !ev.defaultPrevented) { const ici = document.activeElement?.closest(".place"); tirage.fermer(); if (ici && jour) void tick().then(() => cibler(`[data-jour="${jour}"] > button`)); } }} />

{#if !ouvert.mois.jours.length}<MoisVide {ouvert} />
{:else if semaine && jour}
  <div class="vue" bind:this={vue}>
    <BarreSemaines {semaines} courante={semaine.lundi} aujourdhui={ouvert.ctx.aujourdhui} genre={(d) => etatAffiche(ouvert, d).genre} onchoisir={(s) => { if (peutQuitter()) ouvrir(s); }} />
    <div class="deux">
      <section class="tableau" aria-label="Tableau de la semaine">
        <div class="titre"><h2 tabindex="-1" data-semaine>Semaine {periode(semaine.dates)}</h2><p class="doux">{resume}</p></div>
        {#key semaine.lundi}
          <div class="grille nombre" role="group" aria-label="Jours de la semaine" data-sens={sens} style:--n={heures} style:--jours={largeurs}>
            <div class="axe" aria-hidden="true">{#each { length: heures + 1 }, i (i)}{#if i % 2 === 0}<span style:top={`${(i / heures) * 100}%`}>{e.de / 60 + i}h</span>{/if}{/each}</div>
            {#each { length: decalage }, i (i)}<div class="hors" aria-hidden="true"></div>{/each}
            {#each jours as trace, i (trace.date)}
              <ColonneJour {ouvert} {trace} {e} notes={notes.flatMap((n) => n.get(trace.date) ?? [])} choisi={trace.date === jour} aGauche={i + decalage >= Math.max(plein, jours.length + decalage) - 2} onchoisir={(ev) => { void choisir(trace.date, ev); }} ontouche={(ev) => { void touche(trace.date, ev); }} ontirer={(ev, b, c) => tirer(ev, trace.date, b, c)} />
            {/each}
          </div>
        {/key}
        <ul class="legende">
          <li><i class="us"></i>Horaire habituel</li><li><i class="ma"></i>À compléter</li><li><i class="pa"></i>Pas d'accueil</li>
          <li class="aide souris">{ouvert.verrou ? "" : "Tirer le haut ou le bas d'une barre pour changer l'heure"}</li>
          <li class="aide clavier" id="aide-clavier">Tab : aux heures du jour. Entrée : à toute la fiche. Flèches : autre jour.</li>
        </ul>
      </section>
      <div class="place-fiche"><FicheJour {ouvert} date={jour} /></div>
      {#if !ouvert.verrou}
        <div class="fin">
          {#if semaine.sansRelecture}<span></span>
          {:else if semaine.aVenir}<p class="doux">{pasCommence ? "Relecture possible une fois le mois commencé." : "Relecture possible après le dernier accueil de la semaine."}</p>
          {:else}<Bouton genre="principal" gros onclick={() => { void relire(); }}>{derniere ? "Conforme, terminer les présences" : "Conforme, semaine suivante"}</Bouton>{/if}
          <Bouton onclick={arreter}>Arrêter ici</Bouton>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .vue{ container: semaine / inline-size; display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
  .deux{ display: grid; grid-template-columns: minmax(0, 1fr) 24.6rem; grid-template-areas: "tableau fiche" "fin fiche"; grid-template-rows: auto 1fr; gap: .85rem 1.3rem; align-items: start; }
  .tableau{ grid-area: tableau; display: grid; grid-template-columns: minmax(0, 1fr); gap: .7rem; min-width: 0; }
  .place-fiche{ grid-area: fiche; min-width: 0; scroll-margin-top: .5rem; }
  .fin{ grid-area: fin; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem; }
  .titre{ display: grid; gap: .1rem; }
  h2{ font-size: 1.47rem; }
  h2:focus:not(:focus-visible){ outline: none; }
  .grille{ --heure: clamp(1.65rem, calc(23.3rem / var(--n)), 2.24rem); display: grid; grid-template-columns: 2.1rem var(--jours); gap: .35rem; user-select: none; -webkit-user-select: none; }
  .axe{ position: relative; margin-top: 4.35rem; height: calc(var(--n) * var(--heure)); }
  .axe span{ position: absolute; right: .2rem; transform: translateY(-50%); font-size: .825rem; color: var(--doux); }
  .hors{ border: 1.5px dashed var(--trait); border-radius: .85rem; }
  [data-sens="apres"] > :global(.jour){ animation: de-droite .36s var(--courbe) backwards; }
  [data-sens="avant"] > :global(.jour){ animation: de-gauche .36s var(--courbe) backwards; }
  .legende{ list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .3rem 1rem; font-size: var(--t-note); color: var(--doux); }
  li{ display: inline-flex; align-items: center; gap: .4rem; }
  i{ width: 1.05rem; height: 1.05rem; border-radius: .3rem; }
  .us{ border: 2px dashed var(--doux); }
  .ma{ background: var(--papier); border: 3px solid var(--alerte); }
  .pa{ background: repeating-linear-gradient(45deg, color-mix(in oklab, var(--encre) 16%, var(--papier)) 0 4px, var(--papier) 4px 8px); border: 1px solid var(--doux); }
  .aide{ font-weight: 600; }
  .aide.clavier, .tableau:has(:focus-visible) .aide.souris{ display: none; }
  .tableau:has(:focus-visible) .aide.clavier{ display: inline-flex; }
  @container semaine (max-width: 61rem){ .deux{ grid-template-columns: minmax(0, 1fr); grid-template-areas: "tableau" "fin" "fiche"; grid-template-rows: none; } }
  @container semaine (max-width: 47rem){ .grille{ gap: .2rem; } }
</style>
