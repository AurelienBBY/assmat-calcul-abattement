<script lang="ts">
  /** Tout ce qui est noté un jour donné. `ouvert.jour` est le jour choisi : la fiche le change pour passer au jour voisin. */
  import { tick } from "svelte";
  import { abattementJour } from "../../../core/abattement.ts";
  import { retirerAbsences } from "../../../core/absences.ts";
  import { ferieLe, jourSemaine } from "../../../core/calendrier.ts";
  import { jourDu, type Contexte } from "../../../core/contexte.ts";
  import { alertes, defautDe } from "../../../core/controles.ts";
  import { estAccueilli, horaireHabituel, presencesHabituelles } from "../../../core/horaires.ts";
  import { ajouterEnfant, ajouterRelais, journeeHabituelle, noterSansAccueil } from "../../../core/jour.ts";
  import type { Creneau, Enfant, Mois, MotifSansAccueil, Presence } from "../../../core/modele.ts";
  import type { DateIso, Id } from "../../../core/types.ts";
  import { Bouton, BoutonRond, peutQuitter } from "../../composants/index.ts";
  import { dateLongue, heure, majuscule, montant } from "../../formats.ts";
  import type { HorairesModule } from "../../../modules/ecrans.ts";
  import Place from "../../modules/Place.svelte";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import CarteEnfant from "./CarteEnfant.svelte";
  import { suivreCles } from "./cles.ts";
  import { bouleverser } from "./clics.ts";
  import { motsPonctuel } from "../../../employeurs/mots.ts";
  import Heures from "./Heures.svelte";
  import { semainesAffichees } from "./semaines.ts";
  import { arrets, aUnArret, couleurEnfant, datesDuMoisOuvert, etatAffiche, lignes, MOTIFS } from "./outils.ts";

  /** `large` : plein écran (vue jour par jour), avec la frise horizontale. Sinon colonne de droite de la semaine. */
  const { ouvert, date, large = false }: { ouvert: MoisOuvert; date: DateIso; large?: boolean } = $props();
  const NOMS_JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;
  const mots = $derived(motsPonctuel(ouvert.etat.dossier.ficheEmployeur));
  let fiche: HTMLElement | undefined = $state();

  const enfants = $derived(ouvert.etat.dossier.enfants), jour = $derived(jourDu(ouvert.mois, date)), lecture = $derived(ouvert.verrou !== null);
  const accueil = $derived(jour?.sansAccueil === null ? jour : null), ferie = $derived(ferieLe(date));
  const etat = $derived(etatAffiche(ouvert, date));
  const l = $derived(accueil ? lignes(accueil, enfants) : []);
  const clesPresences = suivreCles<Presence>(), clePresence = $derived(clesPresences(accueil?.presences ?? []));
  /** Horaires des modules actifs (les réunions), avec les clés de leurs lignes. */
  const suivis = new Map<string, ReturnType<typeof suivreCles<Creneau>>>(), clesDe = (id: string, l: readonly Creneau[]): readonly number[] => { const f = suivis.get(id) ?? suivreCles<Creneau>(); suivis.set(id, f); return f(l); };
  const horaires = $derived(ouvert.etat.modules.horaires.map((h) => { const creneaux = accueil ? h.lire(accueil) : []; return { ...h, creneaux, cles: clesDe(h.id, creneaux) }; }));
  const notes = $derived(ouvert.etat.modules.notes(ouvert).map((n) => ({ id: n.id, titre: n.titre, texte: n.notes.get(date)?.fiche ?? n.sans })));
  const autres = $derived(ouvert.enfants.filter((e) => estAccueilli(e, date) && !l.some((x) => x.enfant?.id === e.id)));
  const avertir = $derived(accueil ? alertes(accueil, ouvert.etat.dossier.reglages.enfantsMax) : []);
  const total = $derived(accueil ? abattementJour(accueil, ouvert.reglages, enfants, ouvert.bareme) : null);
  /** Quelqu'un peut être attendu ce jour-là, même férié : « Journée habituelle » a un effet. */
  const typique = $derived(presencesHabituelles(date, enfants, true).length > 0);
  /** Rien n'est noté alors qu'un enfant est attendu. */
  const oublie = $derived(!jour && presencesHabituelles(date, enfants).length > 0);
  const motifs: readonly (readonly [MotifSansAccueil, string])[] = [["conges", "Congés"], ["arret", "Arrêt maladie"], ["rtt", "RTT"], ["autre", "Autre"]];
  const dates = $derived(datesDuMoisOuvert(ouvert)), avant = $derived(dates.findLast((d) => d < date)), apres = $derived(dates.find((d) => d > date));

  // --- Foyer : il reste où il est ; si l'élément a disparu, il va à l'endroit prévu, sinon au titre.
  const titre = (): void => fiche?.querySelector<HTMLElement>("[data-titre]")?.focus({ preventScroll: true });
  async function foyer(vers?: string): Promise<void> {
    await tick();
    const el = vers ? fiche?.querySelector<HTMLElement>(vers) : null;
    if (el) el.focus({ preventScroll: true });
    else if (vers || document.activeElement === document.body) titre();
  }

  // --- Clavier. Parcours rapide : Tab va d'une heure à l'autre puis au jour suivant. Il s'arrête dès que l'on passe par une
  // autre commande de la fiche (Entrée sur un jour mène au titre) : Tab les prend alors toutes, dans l'ordre.
  let rapide = false;
  const dansArret = (el: EventTarget | null): boolean => el instanceof Element && el.closest("[data-arret]") !== null;
  function entrer(e: FocusEvent): void {
    if (e.target instanceof HTMLElement && e.target.hasAttribute("data-bout")) return;
    if (!dansArret(e.target)) rapide = false;
    else if (!(e.relatedTarget instanceof Node) || !fiche?.contains(e.relatedTarget)) rapide = true;
  }
  async function clavier(e: KeyboardEvent): Promise<void> {
    if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey || !rapide || !fiche || !(e.target instanceof HTMLElement)) return;
    const arret = e.target.closest("[data-arret]");
    if (!arret || (e.target instanceof HTMLButtonElement && e.target !== arret && e.target.tabIndex >= 0)) return;
    if (!peutQuitter(fiche)) return; // l'erreur vient d'apparaître : Tab mène à « Annuler la frappe »
    const sens = e.shiftKey ? -1 : 1, liste = arrets(fiche), ici = liste.findIndex((x) => arret.contains(x)), suivant = ici < 0 ? undefined : liste[ici + sens];
    if (suivant) { e.preventDefault(); suivant.focus(); return; }
    const dansSemaine = large ? dates : semainesAffichees(ouvert).find((s) => s.dates.includes(date))?.dates ?? [];
    const voisin = sens > 0 ? dansSemaine.find((d) => d > date && aUnArret(ouvert, d)) : dansSemaine.findLast((d) => d < date && aUnArret(ouvert, d));
    // Plus de jour : le foyer sort de la fiche, comme si elle finissait ici.
    if (!voisin) { fiche.querySelector<HTMLElement>(`[data-bout="${sens}"]`)?.focus({ preventScroll: true }); return; }
    e.preventDefault();
    ouvert.jour = voisin;
    await tick();
    arrets(fiche).at(sens > 0 ? 0 : -1)?.focus();
    rapide = true;
  }

  function aller(d: DateIso | undefined): void {
    if (!d || !peutQuitter()) return;
    ouvert.jour = d;
    void foyer();
    // Au premier et au dernier jour, le bouton pressé devient inactif.
    void tick().then(() => { if (document.activeElement instanceof HTMLButtonElement && document.activeElement.disabled) titre(); });
  }
  /** Avant toute action qui retire, remplace ou déplace des champs : un texte incompris y serait perdu. */
  const pret = (): boolean => { if (!peutQuitter()) return false; bouleverser(); return true; };
  /** Sur un jour oublié, l'ajout seul ferait passer la journée pour complète : les présences habituelles sont notées avec. */
  function completer(quoi: string, f: (m: Mois, ctx: Contexte) => Mois): void {
    const avec = oublie;
    ouvert.changer((m, ctx) => f(avec ? journeeHabituelle(m, ctx, date) : m, ctx), avec ? `${quoi}, avec les présences habituelles de ce jour.` : undefined);
  }
  function habituelle(): void {
    if (!pret()) return;
    if (jour && jour.sansAccueil !== null) {
      const r = retirerAbsences(ouvert.etat.dossier.mois, ouvert.ctx, [date], () => crypto.randomUUID() as Id);
      ouvert.changerEnsemble({ mois: r.mois, absences: r.absences }, `${majuscule(dateLongue(date))} : accueil rétabli.`);
    } else ouvert.changer((m, ctx) => journeeHabituelle(m, ctx, date, true));
    void foyer("[data-arret] input");
  }
  function sansAccueil(motif: MotifSansAccueil): void {
    if (!pret()) return;
    ouvert.changer((m, ctx) => noterSansAccueil(m, ctx, date, motif), `${majuscule(dateLongue(date))} : ${motif === "rtt" ? MOTIFS.rtt : MOTIFS[motif].toLowerCase()}.`);
    void foyer("[data-titre]"); // et non « Rétablir » : un second appui sur Entrée annulerait tout
  }
  function ajouter(e: Enfant): void { if (!pret()) return; ouvert.changer((m, ctx) => ajouterEnfant(m, ctx, date, e.id)); void foyer(`[data-champ="e:${e.id}|0|arrivee"] input`); }
  function relais(): void { if (!pret()) return; const n = l.filter((x) => x.cible.type === "relais").length; completer(`${mots.titre} ajouté`, (m, ctx) => ajouterRelais(m, ctx, date, "")); void foyer(`[data-prenom="r:${n}"] input`); }
  type Horaires = HorairesModule & { readonly id: string; readonly creneaux: readonly Creneau[] };
  function ajouterHoraire(h: Horaires): void { if (!pret()) return; const n = h.creneaux.length; completer(h.phrases.ajoute, (m, ctx) => h.ajouter(m, ctx, date)); void foyer(`[data-champ="${h.id}|${n}|arrivee"] input`); }
  function retirerHoraire(h: Horaires, rang: number, r: Creneau): void { if (!pret()) return; ouvert.changer((m, ctx) => h.retirer(m, ctx, date, rang), r.arrivee === null && r.depart === null ? undefined : `${h.phrases.retire}.`); void foyer("[data-titre]"); }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (suit le foyer des champs qu'elle contient) -->
<section class={["fiche", { large }]} aria-label="Jour choisi" bind:this={fiche} onfocusin={entrer} onkeydown={clavier} onpointerdown={(e) => { if (dansArret(e.target)) rapide = true; }}>
  <span tabindex="-1" data-bout="-1"></span>
  <div class="haut">
    <BoutonRond nom="Jour précédent" icone="precedent" disabled={!avant} onclick={() => aller(avant)} />
    <div class="titre" aria-live="polite"><h2 tabindex="-1" data-titre>{majuscule(dateLongue(date))}</h2> <span class={["etat", etat.genre]}>{ferie && !accueil && jour?.sansAccueil == null ? `Férié : ${ferie}` : etat.texte}</span></div>
    <BoutonRond nom="Jour suivant" icone="suivant" disabled={!apres} onclick={() => aller(apres)} />
  </div>
  {#key date}
    {#if !accueil}
      <div class={["vide", { manque: etat.genre === "a-completer" }]}>
        <b>{etat.genre === "a-completer" ? "Rien n'est noté ce jour-là" : etat.genre === "a-venir" ? "Rien de prévu" : jour?.sansAccueil != null ? `Pas d'accueil : ${jour.sansAccueil === "rtt" ? "RTT" : MOTIFS[jour.sansAccueil].toLowerCase()}` : ferie ? "Pas d'accueil : jour férié" : "Aucun accueil habituel ce jour-là"}</b>
        <p class="doux">{etat.genre === "a-completer" ? "La fiche de présence indique-t-elle un accueil\u00a0?" : "Aucun abattement ne compte pour cette journée."}</p>
        {#if !lecture}
          {#if jour?.sansAccueil != null}<Bouton onclick={habituelle}>Rétablir l'accueil</Bouton>
          {:else if typique}<Bouton genre={etat.genre === "a-completer" ? "principal" : "simple"} data-arret={etat.genre === "a-completer" || undefined} onclick={habituelle}>{ferie ? "Saisir une journée travaillée" : "Journée habituelle"}</Bouton>{/if}
        {/if}
      </div>
    {:else}
      {#if !l.length && !horaires.some((h) => h.creneaux.length)}<p class="vide">Aucune présence notée.</p>{/if}
      {#if l.length}<div class="enfants">{#each l as ligne, i (clePresence[i])}<CarteEnfant {ouvert} jour={accueil} {ligne} {large} onfoyer={(v) => { void foyer(v); }} />{/each}</div>{/if}
    {/if}
    {#if !lecture && jour?.sansAccueil == null && (accueil || !typique)}
      {#each autres as e (e.id)}
        <div class="autre" style:--couleur={couleurEnfant(enfants, e.id)}>
          <span><b>{e.prenom}</b> : {horaireHabituel(e, date) ? "aucune présence notée" : `pas d'accueil le ${NOMS_JOURS[jourSemaine(date)] ?? "jour"}`}</span>
          <Bouton genre="discret" aria-label={`Ajouter ${e.prenom} ce jour-là`} onclick={() => ajouter(e)}>Ajouter</Bouton>
        </div>
      {/each}
    {/if}
    {#if accueil}
      {#each horaires as h (h.id)}{#each h.creneaux as r, rang (h.cles[rang])}
        {const defaut = $derived(defautDe(r))}
        <section class={["reunion", { manque: defaut }]} aria-label={h.nom}>
          <div class="ligne"><h3>{h.nom}</h3>{#if !lecture}<Bouton genre="discret" aria-label={h.phrases.retirer} onclick={() => retirerHoraire(h, rang, r)}>Retirer</Bouton>{/if}</div>
          {#if lecture}<p class="nombre fort">{r.arrivee === null ? "?" : heure(r.arrivee)} – {r.depart === null ? "?" : heure(r.depart)}</p>
          {:else}<Heures nom={h.nom} bord={{ date, ligne: h.id, rang }} creneau={r} habituel={h.propose} mots={h.bornes} erreur={defaut === "depart-avant-arrivee" ? h.phrases.inverse : undefined}
            onheure={(champ, v) => ouvert.changer((m, ctx) => h.changer(m, ctx, date, rang, champ, v))} />{/if}
        </section>
      {/each}{/each}
      <Place etat={ouvert.etat} ou="jour" avec={{ ouvert, date }} />
      <div role="status" class="alertes">
        {#each avertir as a (a.type === "trop-d-enfants" ? a.type : `r${a.rang}`)}
          <p>{a.type === "trop-d-enfants" ? `${a.nombre} enfants présents en même temps : ${ouvert.etat.dossier.reglages.enfantsMax ?? ""} au maximum. Vérifier les horaires.` : `Le prénom d'un enfant ${mots.en} manque.`}</p>
        {/each}
      </div>
      <dl class="nombre">
        <div><dt>Abattement du jour</dt><dd>{total === null ? "" : montant(total)}</dd></div>
        {#each notes as n (n.id)}<div><dt>{n.titre} (information)</dt><dd>{n.texte}</dd></div>{/each}
      </dl>
    {/if}
    {#if !lecture && jour?.sansAccueil == null}
      <div class="ajouts">
        <div role="group" aria-label="Ajouter à cette journée"><span aria-hidden="true">Ajouter</span>{#each horaires as h (h.id)}<Bouton onclick={() => ajouterHoraire(h)}>{h.nom}</Bouton>{/each}{#if ouvert.etat.modules.permet("relais")}<Bouton onclick={relais}>{mots.bouton}</Bouton>{/if}</div>
        {#if accueil || !ferie}
          <div role="group" aria-label="Pas d'accueil ce jour-là"><span aria-hidden="true">Pas d'accueil</span>{#each motifs as [m, t] (m)}<Bouton onclick={() => sansAccueil(m)}>{t}</Bouton>{/each}</div>
        {/if}
      </div>
    {/if}
  {/key}
  <span tabindex="-1" data-bout="1"></span>
</section>

<style>
  .fiche{ container: fiche / inline-size; background: var(--surface-2); border-radius: 1.2rem; padding: .8rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: .65rem; align-content: start; min-width: 0; }
  .fiche.large{ background: transparent; padding: 0; }
  [data-bout]{ position: absolute; outline: none; box-shadow: none; }
  .haut{ display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .5rem; align-items: center; text-align: center; }
  h2{ font-size: 1.24rem; }
  h2:focus:not(:focus-visible){ outline: none; }
  .etat{ font-size: .88rem; font-weight: 700; color: var(--doux); }
  .etat.a-completer{ color: var(--alerte); }
  .etat.modifie{ color: var(--encre); }
  .enfants{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr)); gap: .6rem; align-items: start; }
  .large .enfants{ grid-template-columns: minmax(0, 1fr); }
  .vide{ background: var(--papier); border: 3px solid transparent; border-radius: 1rem; padding: 1.1rem .9rem; display: grid; gap: .5rem; justify-items: center; text-align: center; }
  .vide b{ font-size: 1.12rem; }
  .manque{ border-color: var(--alerte); }
  .autre{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 .6rem; padding: .1rem .3rem .1rem .8rem; border-radius: .75rem; border: 2px dashed color-mix(in oklab, var(--couleur) 70%, var(--doux)); }
  .reunion{ background: var(--papier); border-radius: 1rem; padding: .3rem .65rem .6rem; border: 3px solid transparent; }
  .reunion.manque{ border-color: var(--alerte); }
  .reunion > :global(.heures){ max-width: 21.5rem; }
  .ligne{ display: flex; align-items: center; justify-content: space-between; }
  .fort{ font-weight: 800; }
  .alertes:not(:has(p)){ position: absolute; }
  .alertes{ display: grid; gap: .4rem; }
  .alertes p{ padding: .5rem .8rem; border-radius: .75rem; background: var(--papier); color: var(--alerte); font-weight: 700; }
  dl{ margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); gap: .5rem; }
  dl div{ background: var(--papier); border-radius: .75rem; padding: .45rem .8rem; }
  .large dl{ max-width: 27rem; }
  .large dl div{ background: var(--surface-2); }
  dt{ font-size: var(--t-note); color: var(--doux); }
  dd{ margin: 0; font-weight: 800; font-size: 1.12rem; }
  .ajouts{ display: grid; gap: .5rem; }
  .ajouts div{ display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
  .ajouts span{ width: 100%; font-weight: 700; font-size: .9rem; }
  .ajouts :global(.bouton){ background: var(--papier); padding-inline: .8rem; }
  .ajouts :global(.bouton:hover){ background: var(--survol); }
  @container fiche (min-width: 37rem){ .ajouts{ grid-template-columns: auto 1fr; gap: 1.4rem; } }
  @media (forced-colors: active){ .fiche:not(.large), .vide, .reunion, dl div{ border: 1px solid; } .vide.manque, .reunion.manque{ border-width: 4px; } }
</style>
