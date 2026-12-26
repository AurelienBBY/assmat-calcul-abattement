<script lang="ts">
  /**
   * « Ajouter » : absence, accueil relais ou réunion. Tout se prépare sur un brouillon ; seul « Enregistrer » écrit.
   * Les règles et les refus viennent de `src/core/absences.ts`.
   */
  import { tick, untrack } from "svelte";
  import { bilanRtt, poserAbsence, poserAbsenceEnfant, poserRelais } from "../../../core/absences.ts";
  import { anneeDe, bornesMois, joursOuvres, moisDe } from "../../../core/calendrier.ts";
  import { jourDu, moisVide, verrou, vivants } from "../../../core/contexte.ts";
  import { horairesARevoir } from "../../../core/controles.ts";
  import { presencesHabituelles } from "../../../core/horaires.ts";
  import { ajouterReunion } from "../../../core/jour.ts";
  import type { AbsencePrevue, MotifEnfant } from "../../../core/modele.ts";
  import { preremplir } from "../../../core/mois.ts";
  import type { DateIso, Id, Minutes } from "../../../core/types.ts";
  import { Bouton, ChampHeure, ChampTexte, Fenetre, Icone, Segment } from "../../composants/index.ts";
  import { dateLongue, pluriel } from "../../formats.ts";
  import type { Ensemble, MoisOuvert } from "../ouvert.svelte.ts";
  import { MOTIFS, MOTIFS_ENFANT, texteCreneau, titreJour } from "../tableau/grille.ts";
  import { secondClic } from "../tableau/clic.ts";
  import ChampDate from "./ChampDate.svelte";
  import ListeAbsences from "./ListeAbsences.svelte";
  import { expliquer, type Faute } from "./refus.ts";

  const { ouvert, ouverte, onfermer }: { ouvert: MoisOuvert; ouverte: boolean; onfermer: () => void } = $props();
  type Etape = "choix" | "absence" | "enfant" | "relais" | "reunion" | "confirmer" | "liste";
  type Motif = AbsencePrevue["motif"];
  const TITRES: Record<Etape, string> = { choix: "Ajouter", absence: "Absence de l'assistante maternelle", enfant: "Absence d'un enfant", relais: "Accueil relais", reunion: "Réunion", confirmer: "Effacer ces présences ?", liste: "Absences de l'année" };

  let etape = $state<Etape>("choix"), faute = $state.raw<Faute | null>(null), zone: HTMLElement | undefined = $state();
  // --- Brouillon
  let du = $state.raw<DateIso | null>(null), au = $state.raw<DateIso | null>(null), motif = $state<Motif>("conges");
  let enfant = $state.raw<Id | null>(null), motifEnfant = $state<Exclude<MotifEnfant, "inconnu">>("malade");
  let prenom = $state(""), arrivee = $state.raw<Minutes | null>(null), depart = $state.raw<Minutes | null>(null);
  let enAttente = $state.raw<{ readonly ecrire: Ensemble; readonly phrase: string; readonly effacees: readonly DateIso[]; readonly depuis: "absence" | "enfant" } | null>(null);

  const dossier = $derived(ouvert.etat.dossier), premier = $derived(bornesMois(ouvert.annee, ouvert.numero).premier), fin = $derived(au ?? du);
  const enfants = $derived(ouvert.enfants.filter((e) => e.dernierJour === null || e.dernierJour >= premier));
  const rtt = $derived(ouverte && etape === "absence" ? bilanRtt(dossier.mois, ouvert.ctx, du ? anneeDe(du) : ouvert.annee) : null);
  const motifs = $derived((["conges", "arret", "formation", "rtt", "autre"] as const).filter((m) => m !== "rtt" || rtt || motif === "rtt").map((m) => ({ valeur: m, texte: m === "autre" ? "Autre" : MOTIFS[m].nom })));
  const jours = $derived(du && fin && du <= fin ? joursOuvres(du, fin).length : null);
  const prenomEnfant = $derived(enfants.find((e) => e.id === enfant)?.prenom);

  // Chaque ouverture repart de rien : un brouillon abandonné ne revient pas.
  $effect.pre(() => { if (ouverte) untrack(() => { etape = "choix"; vider(); }); });
  function vider(): void {
    // En vue « Jour par jour », le jour affiché est sûrement celui que l'on veut noter.
    const jour = dossier.reglages.vueSaisie === "jour" ? ouvert.jour : null;
    du = jour; au = null; motif = "conges"; enfant = enfants[0]?.id ?? null; motifEnfant = "malade"; prenom = ""; faute = null; enAttente = null;
    arrivee = 540 as Minutes; depart = 1020 as Minutes;
  }
  /** La fenêtre vient de changer de contenu ou de se fermer : le second clic d'un double clic tomberait sur un autre bouton, ou sur le fond, qui la ferme. */
  let change = -Infinity;
  function ecarter(e: MouseEvent): void { if (secondClic(e) && performance.now() - change < 600) { e.preventDefault(); e.stopPropagation(); } }
  async function aller(e: Etape): Promise<void> {
    if (e !== "confirmer" && etape !== "confirmer") vider();
    if (e === "reunion") arrivee = depart = null;
    etape = e; faute = null; change = performance.now(); await tick();
    zone?.querySelector<HTMLElement>("input:checked, input[type=text], button")?.focus();
  }

  // ---------------------------------------------------------------- Enregistrer
  async function refuser(f: Faute): Promise<void> {
    faute = null; await tick(); // la même phrase deux fois de suite doit être relue à voix haute
    faute = f; await tick();
    if (f.champ) zone?.querySelector<HTMLElement>(`[data-champ="${f.champ}"] input`)?.focus();
  }
  function ecrire(e: Ensemble, phrase: string): void {
    const cible = du;
    change = performance.now(); onfermer();
    ouvert.changerEnsemble(e, phrase);
    if (cible?.startsWith(ouvert.cle)) ouvert.jour = cible;
  }
  const enregistres = (n: number): string => `${pluriel(n, "jour")} ${n > 1 ? "enregistrés" : "enregistré"}.`;
  function enregistrer(e: MouseEvent): void {
    if (secondClic(e)) return; // « Effacer et enregistrer » prend la place d'« Enregistrer »
    if (etape === "confirmer" && enAttente) { ecrire(enAttente.ecrire, enAttente.phrase); return; }
    if (!du || !fin) { void refuser({ champ: "du", texte: "Indiquer la date." }); return; }
    const ctx = ouvert.ctx, mois = dossier.mois;
    if (etape === "absence") {
      const r = poserAbsence(mois, ctx, { id: crypto.randomUUID() as Id, du, au: fin, motif, modifieLe: ctx.maintenant, supprimeLe: null });
      if (r.etat === "refuse") { void refuser(expliquer(r, { rtt: rtt?.droit })); return; }
      const remplis = new Set(vivants(mois).filter((m) => m.jours.length).map((m) => `${m.annee}-${m.mois}`)), plusTard = r.dates.some((d) => !remplis.has(`${anneeDe(d)}-${moisDe(d)}`));
      const phrase = `${MOTIFS[motif].nom} : ${enregistres(r.dates.length)}${plusTard ? " Les mois à venir seront remplis avec cette absence." : ""}`, neuf: Ensemble = { mois: r.mois, absences: [r.absence] };
      if (r.saisiesEffacees.length) { enAttente = { ecrire: neuf, phrase, effacees: r.saisiesEffacees, depuis: "absence" }; void aller("confirmer"); } else ecrire(neuf, phrase);
    } else if (etape === "enfant") {
      if (!enfant) return;
      const r = poserAbsenceEnfant(mois, ctx, { enfant, du, au: fin, motif: motifEnfant });
      if (r.etat === "refuse") { void refuser(expliquer(r, { prenom: prenomEnfant })); return; }
      const phrase = `${prenomEnfant ?? "Enfant"}, ${MOTIFS_ENFANT[motifEnfant].nom} : ${enregistres(r.jours)}`;
      if (r.saisiesEffacees.length) { enAttente = { ecrire: { mois: r.mois }, phrase, effacees: r.saisiesEffacees, depuis: "enfant" }; void aller("confirmer"); } else ecrire({ mois: r.mois }, phrase);
    } else if (etape === "relais") {
      const r = poserRelais(mois, ctx, { prenom, du, au: fin, creneau: { arrivee, depart } });
      if (r.etat === "refuse") { void refuser(r.raison === "horaire-invalide" && (arrivee === null || depart === null) ? { champ: "depart", texte: "Indiquer l'heure d'arrivée et l'heure de départ." } : expliquer(r, { prenom })); return; }
      const reste = [r.exclus ? ` ${pluriel(r.exclus, "jour")} sans accueil ${r.exclus > 1 ? "exclus" : "exclu"}.` : "", r.dejaNotes ? ` ${pluriel(r.dejaNotes, "jour")} déjà ${r.dejaNotes > 1 ? "notés, inchangés" : "noté, inchangé"}.` : ""].join("");
      ecrire({ mois: r.mois }, `${prenom.trim()} ajouté sur ${pluriel(r.jours, "jour")}.${reste}`);
    } else if (etape === "reunion") noterReunion(du);
  }
  /** Le jour peut être dans un autre mois que celui affiché : `ouvert.changer` ne suffit pas. */
  function noterReunion(date: DateIso): void {
    const ctx = ouvert.ctx, c = { arrivee, depart };
    if (arrivee === null || depart === null) { void refuser({ champ: "depart", texte: "Indiquer l'heure de début et l'heure de fin." }); return; }
    if (horairesARevoir({ date, sansAccueil: null, confirme: false, presences: [], reunions: [c] }).length) { void refuser({ champ: "depart", texte: "L'heure de fin doit être après l'heure de début." }); return; }
    const connu = vivants(dossier.mois).find((m) => m.annee === anneeDe(date) && m.mois === moisDe(date)) ?? moisVide(anneeDe(date), moisDe(date), ctx.maintenant), v = verrou(connu, ctx.annees);
    if (v) { void refuser(expliquer({ etat: "refuse", raison: "verrouille", date, verrou: v })); return; }
    const m = preremplir(connu, ctx), j = jourDu(m, date);
    if (j?.sansAccueil) { void refuser({ champ: "du", texte: "L'assistante maternelle est notée absente ce jour-là. Retirer d'abord cette absence." }); return; }
    // Une réunion seule ferait passer pour complète une journée dont les présences ont été oubliées.
    if (!j && presencesHabituelles(date, ctx.enfants).length) { void refuser({ champ: "du", texte: "Les présences de ce jour ne sont pas encore saisies. Les compléter d'abord." }); return; }
    ecrire({ mois: [ajouterReunion(m, ctx, date, c)] }, `Réunion ajoutée le ${dateLongue(date)}, ${texteCreneau(c)}.`);
  }
  const erreurDe = (champ: Faute["champ"]): string | undefined => (faute?.champ === champ ? faute?.texte : undefined);
  /** Ce qui serait effacé ce jour-là. */
  function contenu(d: DateIso): string {
    const m = vivants(dossier.mois).find((x) => x.annee === anneeDe(d) && x.mois === moisDe(d)), j = m && jourDu(m, d); if (!j) return "";
    const presences = j.presences.map((p) => { const q = p.qui, nom = q.type === "relais" ? q.prenom || "Relais" : dossier.enfants.find((e) => e.id === q.enfant)?.prenom ?? "Enfant"; return `${nom} ${p.absent ? MOTIFS_ENFANT[p.motif].nom : p.creneaux.map(texteCreneau).join(" et ")}`; });
    return [...presences, ...j.reunions.map((c) => `réunion ${texteCreneau(c)}`)].join(", ") || "aucune présence";
  }
</script>

{#snippet dates(plusieurs: boolean)}
  <div class="deux">
    <div data-champ="du"><ChampDate etiquette={plusieurs ? "Jour, ou premier jour" : "Jour"} valeur={du} onchange={(d) => { du = d; faute = null; }} repere={premier} erreur={erreurDe("du")} /></div>
    {#if plusieurs}<div data-champ="au"><ChampDate etiquette="Dernier jour (si plusieurs)" valeur={au} onchange={(d) => { au = d; faute = null; }} repere={du ?? premier} erreur={erreurDe("au")} /></div>{/if}
  </div>
{/snippet}
{#snippet heures(debut: string, finHeure: string)}
  <div class="heures">
    <ChampHeure etiquette={debut} valeur={arrivee} onchange={(v) => { arrivee = v; faute = null; }} />
    <div data-champ="depart"><ChampHeure etiquette={finHeure} valeur={depart} onchange={(v) => { depart = v; faute = null; }} /></div>
  </div>
  <p class="alerte" role="alert">{erreurDe("depart") ?? ""}</p>
{/snippet}
{#snippet choix(e: Etape, titre: string, detail: string)}
  <button type="button" class="choix" onclick={() => { void aller(e); }}><span><b>{titre}</b><span class="petit doux">{detail}</span></span><Icone nom="suivant" /></button>
{/snippet}
{#snippet boutons()}
  <Bouton onclick={onfermer}>Annuler</Bouton>
  <Bouton genre="principal" onclick={enregistrer}>{etape === "confirmer" ? "Effacer et enregistrer l'absence" : "Enregistrer"}</Bouton>
{/snippet}

<svelte:window onclickcapture={ecarter} />
<Fenetre {ouverte} titre={TITRES[etape]} {onfermer} onretour={etape === "choix" ? undefined : () => { void aller(etape === "confirmer" ? enAttente?.depuis ?? "choix" : "choix"); }} pied={etape === "choix" || etape === "liste" ? undefined : boutons}>
  <!-- L'erreur s'efface dès la frappe, jamais en quittant le champ : la fenêtre changerait de hauteur sous la souris et le clic sur « Enregistrer » serait perdu. -->
  <div class="zone" bind:this={zone} oninput={() => { faute = null; }}>
    {#if etape === "choix"}
      {@render choix("absence", "Absence de l'assistante maternelle", "Congés, arrêt maladie, formation, RTT : aucun accueil ces jours-là")}
      {#if enfants.length}{@render choix("enfant", "Absence d'un enfant", "Malade ou en congé, un jour ou plusieurs")}{/if}
      {@render choix("relais", "Accueil relais", "Enfant accueilli quelques jours")}
      {@render choix("reunion", "Réunion", "En semaine ou un samedi")}
      {@render choix("liste", "Absences de l'année", "Voir ou retirer les absences de l'assistante maternelle")}
    {:else if etape === "absence"}
      <Segment legende="Motif" legendeVisible valeur={motif} options={motifs} onchange={(m) => { motif = m; faute = null; }} />
      {#if motif === "rtt" && rtt}
        <p class={{ alerte: rtt.restants !== null && rtt.restants < (jours ?? 0) }}>
          {rtt.restants === null ? `RTT ${du ? anneeDe(du) : ouvert.annee} : ${pluriel(rtt.poses, "jour")} déjà ${rtt.poses > 1 ? "posés" : "posé"}.` : `RTT ${du ? anneeDe(du) : ouvert.annee} : il reste ${pluriel(rtt.restants, "jour")} sur ${rtt.droit.jours}.`}
          {#if rtt.restants !== null && rtt.restants < (jours ?? 0)}Cette période en demande {jours}.{/if}
        </p>
      {/if}
      {@render dates(true)}
      <p class="petit doux">{jours ? `${pluriel(jours, "jour")} sans accueil. ` : ""}Les week-ends et les jours fériés sont ignorés.</p>
    {:else if etape === "enfant"}
      <Segment legende="Enfant" legendeVisible valeur={enfant ?? ""} options={enfants.map((e) => ({ valeur: e.id as string, texte: e.prenom }))} onchange={(v) => { enfant = v as Id; faute = null; }} />
      <Segment legende="Motif" legendeVisible valeur={motifEnfant} options={[{ valeur: "malade", texte: "Malade" }, { valeur: "conges", texte: "En congé" }, { valeur: "autre", texte: "Autre" }]} onchange={(m) => { motifEnfant = m; }} />
      {@render dates(true)}
      <p class="petit doux">Seuls les jours où l'enfant est attendu sont notés. Ses horaires de ces jours-là sont remplacés par l'absence.</p>
    {:else if etape === "relais"}
      <div data-champ="prenom"><ChampTexte etiquette="Prénom" valeur={prenom} onchange={(v) => { prenom = v; faute = null; }} longueurMax={100} erreur={erreurDe("prenom")} /></div>
      {@render dates(true)}
      {@render heures("Arrivée", "Départ")}
      <p class="petit doux">Tous les jours ouvrés de la période sont remplis. L'enfant n'est pas ajouté à la liste des enfants.</p>
    {:else if etape === "reunion"}
      {@render dates(false)}
      {@render heures("Début", "Fin")}
      <p class="petit doux">Une réunion un samedi compte entièrement en heures supplémentaires.</p>
    {:else if etape === "confirmer" && enAttente}
      <p>Ces jours contiennent des présences notées à la main. L'absence {enAttente.depuis === "enfant" ? `de ${prenomEnfant ?? "l'enfant"} remplacerait ses horaires` : "les effacerait"} :</p>
      <ul>{#each enAttente.effacees as d (d)}<li><b>{titreJour(d)}</b> : {contenu(d)}</li>{/each}</ul>
      <p class="petit doux">« Retour » permet de choisir d'autres dates.</p>
    {:else if etape === "liste"}<ListeAbsences {ouvert} />{/if}
    {#if etape !== "choix" && etape !== "liste"}<p class="alerte" role="alert">{faute && faute.champ === null ? faute.texte : ""}</p>{/if}
  </div>
</Fenetre>

<style>
  .zone{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; }
  .choix{ display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 4rem; padding: .6rem 1rem; border: 1px solid var(--trait-champ); border-radius: var(--r-moyen); background: var(--surface); text-align: left; }
  .choix:hover{ background: var(--survol); }
  .choix > span{ display: grid; min-width: 0; }
  .deux{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: .9rem; align-items: start; }
  .heures{ display: flex; flex-wrap: wrap; gap: .6rem 1.4rem; }
  .alerte{ color: var(--alerte); font-weight: 700; }
  ul{ margin: 0; padding-left: 1.2rem; display: grid; gap: .3rem; max-height: 40vh; overflow-y: auto; }
</style>
