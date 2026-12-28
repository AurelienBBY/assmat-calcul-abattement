<script lang="ts" module>
  import type { Enfant } from "../../core/modele.ts";
  import type { DateIso } from "../../core/types.ts";
  export type Action = { readonly quoi: "ajout" } | { readonly quoi: "horaires" | "dates" | "depart" | "retour" | "suppression"; readonly enfant: Enfant }
    /** Retirer un changement d'horaires (date tapée de travers) : ceux d'avant continuent. */
    | { readonly quoi: "retrait"; readonly enfant: Enfant; readonly du: DateIso };
</script>

<script lang="ts">
  /** Ajouter un enfant, changer ses horaires ou ses dates, le supprimer. Sur un brouillon ; ce qui change dans les mois remplis est dit avant d'écrire. */
  import { untrack } from "svelte";
  import { ModificationRefusee, vivants } from "../../core/contexte.ts";
  import { changerDates, changerHoraires, horairesEnVigueur, reprendreAccueil, retirerHoraires, retirerPreremplies, supprimerEnfant } from "../../core/horaires.ts";
  import type { Id } from "../../core/types.ts";
  import { Bouton, ChampTexte, Fenetre } from "../composants/index.ts";
  import { dateComplete, de, majuscule, pluriel } from "../formats.ts";
  import type { Etat } from "../etat.svelte.ts";
  import ChampDate from "../saisie/absences/ChampDate.svelte";
  import type { Ensemble } from "../saisie/ouvert.svelte.ts";
  import { secondClic } from "../saisie/tableau/clic.ts";
  import { motsPonctuel } from "../../employeurs/mots.ts";
  import ChampsEnfant from "./ChampsEnfant.svelte";
  import ChampsHoraires from "./ChampsHoraires.svelte";
  import { effetsEnfant, phrases, plages, type Effets, type MoisFaux } from "./effets.ts";
  import { autresPrenoms, creerEnfant, enfantNeuf, enumerer, fauteDates, fauteEnfant, fautePrenom, fauteSemaine, saisieDe, semaineDe, semaineNeuve, type Faute, type SaisieEnfant, type SaisieSemaine } from "./enfant.ts";
  import { retirerAnnulation } from "./regler.ts";
  import { viser } from "./viser.ts";

  const { etat, action, onaction }: { etat: Etat; action: Action | null; onaction: (a: Action | null) => void } = $props();
  const fermer = (): void => { onaction(null); };
  const enfant = $derived(action && action.quoi !== "ajout" ? action.enfant : null), aujourdhui = $derived(etat.contexte.aujourdhui);

  let faute = $state.raw<Faute | null>(null), zone: HTMLElement | undefined = $state();
  let neuf = $state.raw<SaisieEnfant>(enfantNeuf());
  let prenom = $state(""), premier = $state.raw<DateIso | null>(null), dernier = $state.raw<DateIso | null>(null);
  let semaine = $state.raw<SaisieSemaine>(semaineNeuve()), du = $state.raw<DateIso | null>(null);
  /** Prêt à écrire, une fois lu ce qui change dans les mois déjà remplis. */
  let attente = $state.raw<{ readonly avant: Enfant; readonly apres: Enfant; readonly effets: Effets; readonly phrase: string; /** Mois clôturés qui ne correspondent plus : d'abord décider s'ils sont rouverts. */ readonly clos: readonly MoisFaux[] } | null>(null);
  $effect.pre(() => { const a = action; if (a) untrack(() => {
    retirerAnnulation(etat);
    faute = null; attente = null; neuf = enfantNeuf(); if (a.quoi === "ajout") return;
    const e = a.enfant, utile = (x: Enfant["horaires"][number] | null | undefined) => (x?.semaine.some((c) => c && (c.arrivee !== null || c.depart !== null)) ? x : undefined);
    const h = utile(horairesEnVigueur(e, a.quoi === "retour" && e.dernierJour ? e.dernierJour : aujourdhui)) ?? [...e.horaires].reverse().find(utile);
    prenom = e.prenom; premier = e.premierJour; dernier = e.dernierJour; du = null; semaine = h ? saisieDe(h.semaine) : semaineNeuve();
  }); });

  const premiers = $derived(!enfant?.horaires.some((h) => h.semaine.some((c) => c && (c.arrivee !== null || c.depart !== null))));
  /** Horaires prévus après la date choisie : ils prendront le relais. */
  const suivant = $derived(du ? enfant?.horaires.find((h) => h.du !== null && du !== null && h.du > du)?.du ?? null : null);
  const jours = $derived(enfant ? vivants(etat.dossier.mois).flatMap((m) => m.jours.filter((j) => j.presences.some((p) => p.qui.type === "enfant" && p.qui.enfant === enfant.id)).map(() => ({ annee: m.annee, mois: m.mois }))) : []);
  /** Ajouté par erreur : ses seuls jours sont préremplis, on peut les retirer avec lui. */
  const preremplis = $derived(enfant && action?.quoi === "suppression" && jours.length ? retirerPreremplies(enfant, etat.dossier.mois, etat.contexte) : null);
  const supprimable = $derived(!jours.length || preremplis !== null), parti = $derived(!!enfant?.dernierJour && enfant.dernierJour < aujourdhui);
  const TITRES = $derived({ ajout: "Ajouter un enfant", horaires: `Horaires ${de(enfant?.prenom ?? "")}`, dates: `Prénom et dates ${de(enfant?.prenom ?? "")}`, depart: `Dernier jour ${de(enfant?.prenom ?? "")}`, retour: `Reprendre l'accueil ${de(enfant?.prenom ?? "")}`, retrait: "Retirer ce changement d'horaires ?", suppression: !supprimable ? "Suppression impossible" : `Supprimer ${enfant?.prenom ?? ""} ?` });
  const titre = $derived(!action ? "" : attente?.clos.length ? "Des mois clôturés sont concernés" : attente ? (action.quoi === "ajout" ? `Ajouter ${attente.apres.prenom} aux mois déjà remplis ?` : "Ce qui va changer") : TITRES[action.quoi]);
  const quoi = $derived((n: number): string => { const s = n > 1 ? "s" : ""; return action?.quoi === "ajout" || action?.quoi === "retour" ? "d'accueil à ajouter" : action?.quoi === "retrait" ? (s ? "reprennent les horaires d'avant" : "reprend les horaires d'avant") : action?.quoi === "horaires" ? (s ? "prennent les nouveaux horaires" : "prend les nouveaux horaires") : action?.quoi === "depart" ? (s ? "ne seront plus comptés" : "ne sera plus compté") : s ? "changent" : "change"; });

  function refuser(f: Faute): null { faute = f; void viser(zone, f.champ); return null; }
  function preparer(): { readonly avant: Enfant; readonly apres: Enfant; readonly phrase: string } | null {
    if (!action) return null;
    const maintenant = etat.contexte.maintenant, enfants = etat.dossier.enfants;
    if (action.quoi === "ajout") {
      const f = fauteEnfant(neuf, autresPrenoms(enfants, null)); if (f) return refuser(f);
      const apres = creerEnfant(neuf, crypto.randomUUID() as Id, maintenant);
      return { avant: { ...apres, horaires: [] }, apres, phrase: `${apres.prenom} est dans la liste des enfants.` };
    }
    const e = action.enfant;
    if (action.quoi === "horaires") {
      const f = fauteSemaine(semaine, false); if (f) return refuser(f);
      if (!premiers && du === null) return refuser({ champ: "du", texte: "Indiquer la date du changement." });
      const apres = changerHoraires(e, premiers ? null : du, semaineDe(semaine), maintenant);
      return { avant: e, apres, phrase: `Horaires ${de(e.prenom)} changés${!premiers && du ? ` à partir du ${dateComplete(du)}` : ""}.` };
    }
    if (action.quoi === "retrait") {
      const { du: date } = action;
      return { avant: e, apres: retirerHoraires(e, date, maintenant), phrase: `${e.prenom} : changement du ${dateComplete(date)} retiré.` };
    }
    if (action.quoi === "retour") {
      if (du === null) return refuser({ champ: "du", texte: "Indiquer la date de reprise." });
      if (e.dernierJour !== null && du <= e.dernierJour) return refuser({ champ: "du", texte: `La reprise doit être après le ${dateComplete(e.dernierJour)}, son dernier jour d'accueil.` });
      const f = fauteSemaine(semaine, true); if (f) return refuser(f);
      return { avant: e, apres: reprendreAccueil(e, du, semaineDe(semaine), maintenant), phrase: `${e.prenom} revient à partir du ${dateComplete(du)}.` };
    }
    const depart = action.quoi === "depart";
    if (depart && dernier === null) return refuser({ champ: "dernier", texte: "Indiquer la date." });
    const f = (depart || prenom === e.prenom ? null : fautePrenom(prenom, autresPrenoms(enfants, e.id))) ?? fauteDates(premier, dernier); if (f) return refuser(f);
    const nom = prenom.trim();
    return { avant: e, apres: { ...changerDates(e, premier, dernier, maintenant), prenom: nom }, phrase: depart && dernier ? `Dernier jour ${de(nom)} : ${dateComplete(dernier)}.` : `${nom} : modifications enregistrées.` };
  }
  function continuer(e: MouseEvent): void {
    if (secondClic(e)) return;
    faute = null;
    const p = preparer(); if (!p) return;
    const effets = effetsDe(p.avant, p.apres, false), declarees = effets.verrouilles.filter((m) => m.verrou === "annee-declaree" && m.horsSejour), clos = effets.verrouilles.filter((m) => m.verrou === "mois-cloture");
    if (declarees.length) { refuser({ champ: p.apres.premierJour !== p.avant.premierJour ? "premier" : "dernier", texte: `${p.avant.prenom} a des présences en ${enumerer(plages(declarees))}, une année déclarée. Choisir une date qui les garde, ou rouvrir d'abord l'année dans « Années ».` }); return; }
    attente = { ...p, effets, clos }; if (!clos.length) resumer();
  }
  function effetsDe(avant: Enfant, apres: Enfant, rouvrir: boolean): Effets {
    const enfants = etat.dossier.enfants, ctx = { ...etat.contexte, enfants: enfants.some((x) => x.id === apres.id) ? enfants.map((x) => (x.id === apres.id ? apres : x)) : [...enfants, apres] };
    return effetsEnfant(etat.dossier.mois, ctx, avant, rouvrir);
  }
  function decider(e: MouseEvent, rouvrir: boolean): void {
    if (!attente || secondClic(e)) return;
    attente = { ...attente, clos: [], effets: rouvrir ? effetsDe(attente.avant, attente.apres, true) : { ...attente.effets, verrouilles: attente.effets.verrouilles.filter((m) => m.verrou === "annee-declaree") } };
    resumer();
  }
  /** Montre ce qui change ; rien à montrer : enregistre. */
  function resumer(): void { const x = attente; if (x && !x.effets.ouverts.length && !x.effets.verrouilles.length) ecrire({ enfants: [x.apres] }, x.phrase); }
  function ecrire(e: Ensemble, phrase: string): void { fermer(); etat.saisie.changerEnsemble(e, phrase); }
  function appliquer(e: MouseEvent, avecMois: boolean): void { if (attente && !secondClic(e)) ecrire({ enfants: [attente.apres], ...(avecMois ? { mois: attente.effets.mois } : {}) }, attente.phrase); }
  function supprimer(): void {
    if (!enfant) return;
    const mois = preremplis ?? [], sans = etat.dossier.mois.map((m) => mois.find((x) => x.annee === m.annee && x.mois === m.mois) ?? m);
    try { ecrire({ enfants: [supprimerEnfant(enfant, sans, etat.contexte.maintenant)], mois }, `${enfant.prenom} n'est plus dans la liste.`); } catch (e) { if (!(e instanceof ModificationRefusee)) throw e; fermer(); etat.message = { texte: "Cet enfant a des présences : indiquer plutôt son dernier jour d'accueil." }; }
  }
  const erreur = (champ: string): string | undefined => (faute?.champ === champ ? faute.texte : undefined);
</script>

{#snippet boutons()}
  {#if attente?.clos.length}
    {const un = $derived(attente?.clos.length === 1)}
    {#if attente.clos.some((m) => m.horsSejour)}<Bouton onclick={fermer}>Annuler</Bouton>{:else}<Bouton onclick={(e) => decider(e, false)}>{un ? "Laisser ce mois clôturé" : "Laisser ces mois clôturés"}</Bouton>{/if}
    <Bouton genre="principal" onclick={(e) => decider(e, true)}>{un ? "Rouvrir ce mois" : "Rouvrir ces mois"}</Bouton>
  {:else if attente}
    <Bouton onclick={(e) => { if (action?.quoi === "ajout") appliquer(e, false); else fermer(); }}>{action?.quoi === "ajout" ? "Ne pas changer ces mois" : "Annuler"}</Bouton>
    <Bouton genre="principal" onclick={(e) => appliquer(e, true)}>{action?.quoi === "ajout" ? "Ajouter à ces mois" : "Enregistrer"}</Bouton>
  {:else if action?.quoi === "suppression"}
    <Bouton onclick={fermer}>{!supprimable ? "Fermer" : "Annuler"}</Bouton>
    {#if supprimable}<Bouton genre="principal" onclick={supprimer}>Supprimer</Bouton>
    {:else if enfant && !parti}<Bouton genre="principal" onclick={() => onaction({ quoi: "depart", enfant })}>Indiquer le dernier jour</Bouton>{/if}
  {:else}
    <Bouton onclick={fermer}>Annuler</Bouton>
    <Bouton genre="principal" onclick={continuer}>{action?.quoi === "retrait" ? "Retirer" : action?.quoi === "retour" ? "Reprendre l'accueil" : "Enregistrer"}</Bouton>
  {/if}
{/snippet}

<Fenetre ouverte={action !== null} {titre} onfermer={fermer} onretour={attente ? () => { attente = null; } : undefined} pied={boutons}>
  <div class="zone" bind:this={zone} oninput={() => { faute = null; }}>
    {#if attente?.clos.length}
      {const un = $derived(attente?.clos.length === 1)}
      <p>{un ? "Ce mois clôturé ne correspond plus" : "Ces mois clôturés ne correspondent plus"} aux informations {de(attente.apres.prenom)} : <b>{majuscule(enumerer(plages(attente.clos)))}</b>.</p>
      <p>{un ? "Le rouvrir" : "Les rouvrir"} permet d'y appliquer le changement. Il faudra ensuite relire les présences, vérifier le salaire et clôturer de nouveau.</p>
      {#if !attente.clos.some((m) => m.horsSejour)}<p class="petit doux">{un ? "S'il reste clôturé" : "S'ils restent clôturés"}, l'abattement ne tiendra pas compte de ce changement et la déclaration pourra être fausse.</p>{/if}
    {:else if attente}
      {#if action?.quoi === "ajout"}<p>Des mois de cette période sont déjà remplis, sans {attente.apres.prenom}.</p>{/if}
      <ul>{#each phrases(attente.effets, quoi) as t (t)}<li>{t}</li>{/each}</ul>
      <p class="petit doux">Les mois encore vides seront préremplis avec ces informations.</p>
    {:else if action?.quoi === "ajout"}
      <ChampsEnfant weekend={etat.modules.permet("week-end")} valeur={neuf} onchange={(e) => { neuf = e; faute = null; }} repere={aujourdhui} {faute} />
      {#if etat.modules.permet("relais")}<p class="petit doux">Un enfant accueilli quelques jours {motsPonctuel(etat.dossier.ficheEmployeur).en} ne s'enregistre pas ici : il s'ajoute dans le mois concerné, avec « Ajouter ».</p>{/if}
    {:else if action?.quoi === "horaires"}
      {#if !premiers}
        <div data-champ="du"><ChampDate etiquette="À partir du" valeur={du} onchange={(d) => { du = d; faute = null; }} repere={aujourdhui} erreur={erreur("du")} premier /></div>
      {/if}
      <ChampsHoraires weekend={etat.modules.permet("week-end")} valeur={semaine} onchange={(s) => { semaine = s; faute = null; }} {faute} />
      {#if suivant}<p class="petit">D'autres horaires sont déjà prévus à partir du {dateComplete(suivant)} : ils restent valables.</p>{/if}
      {#if !premiers}<p class="petit doux">Avant cette date, rien ne change. Après, les jours notés à la main sont conservés.</p>{/if}
    {:else if action?.quoi === "dates"}
      <div data-champ="prenom"><ChampTexte etiquette="Prénom" valeur={prenom} onchange={(v) => { prenom = v; faute = null; }} longueurMax={100} erreur={erreur("prenom")} /></div>
      <div class="deux">
        <div data-champ="premier"><ChampDate etiquette="Premier jour d'accueil" valeur={premier} onchange={(d) => { premier = d; faute = null; }} repere={aujourdhui} erreur={erreur("premier")} /></div>
        <div data-champ="dernier"><ChampDate etiquette="Dernier jour (si connu)" valeur={dernier} onchange={(d) => { dernier = d; faute = null; }} repere={aujourdhui} erreur={erreur("dernier")} /></div>
      </div>
      {#if parti && dernier === null}<p>Sans dernier jour, l'accueil est considéré comme jamais interrompu. Après une interruption, utiliser plutôt « Reprendre l'accueil ».</p>{/if}
      <p class="petit doux">Les jours notés à la main sont conservés.</p>
    {:else if action?.quoi === "depart"}
      <div data-champ="dernier"><ChampDate etiquette="Dernier jour d'accueil" valeur={dernier} onchange={(d) => { dernier = d; faute = null; }} repere={aujourdhui} erreur={erreur("dernier")} premier /></div>
      <p class="petit doux">Après cette date, l'enfant n'est plus proposé à la saisie. Ses présences passées sont conservées. L'accueil peut reprendre plus tard.</p>
    {:else if action?.quoi === "retour"}
      <p>Dernier jour d'accueil {de(prenom)} : {enfant?.dernierJour ? dateComplete(enfant.dernierJour) : ""}. Rien n'est noté entre ce jour et la reprise.</p>
      <div data-champ="du"><ChampDate etiquette="À partir du" valeur={du} onchange={(d) => { du = d; faute = null; }} repere={aujourdhui} erreur={erreur("du")} premier /></div>
      <ChampsHoraires weekend={etat.modules.permet("week-end")} valeur={semaine} onchange={(s) => { semaine = s; faute = null; }} {faute} />
      {#if enfant && (enfant.salaireMajore.length || enfant.repasFournis.length)}<p class="petit doux">Le salaire majoré et les repas fournis gardent leurs périodes : les vérifier après la reprise.</p>{/if}
    {:else if action?.quoi === "retrait" && enfant}
      {#if retirerHoraires(enfant, action.du, "").dernierJour !== enfant.dernierJour}<p>Le retour du {dateComplete(action.du)} est annulé : {enfant.prenom} revient dans les enfants partis.</p>
      {:else}<p>Les horaires indiqués à partir du {dateComplete(action.du)} sont retirés. {enfant.prenom} garde ses horaires d'avant cette date.</p>{/if}
    {:else if action?.quoi === "suppression" && enfant}
      {const ou = $derived(enumerer(plages(jours.filter((m, i) => jours.findIndex((x) => x.annee === m.annee && x.mois === m.mois) === i))))}
      {#if preremplis}
        <p>{pluriel(jours.length, "jour prérempli", "jours préremplis")}, en {ou}, {jours.length > 1 ? "seront retirés" : "sera retiré"} avec {enfant.prenom}. Personne ne les a relus ni modifiés.</p>
        <p>Si l'enfant a vraiment été accueilli, choisir « Annuler » : ces jours comptent dans l'abattement.</p>
      {:else if jours.length}
        <p>{enfant.prenom} a {pluriel(jours.length, "jour")} de présence ou d'absence, en {ou}. Une partie a été relue, modifiée ou clôturée : ces jours comptent dans la déclaration.</p>
        {#if !parti}<p><b>Accueil terminé ?</b> Indiquer son dernier jour : {enfant.prenom} passera dans les enfants partis.</p>{/if}
        <p><b>Ajouté par erreur ?</b> Retirer ses jours dans la saisie de ces mois, en rouvrant ceux qui sont clôturés, puis revenir ici.</p>
      {:else}<p>Aucune présence n'est notée pour {enfant.prenom}. Son nom, ses dates et ses horaires seront retirés.</p>{/if}
    {/if}
  </div>
</Fenetre>

<style>
  .zone{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; }
  .deux{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: .9rem; align-items: start; }
  ul{ margin: 0; padding-left: 1.2rem; display: grid; gap: .4rem; }
</style>
