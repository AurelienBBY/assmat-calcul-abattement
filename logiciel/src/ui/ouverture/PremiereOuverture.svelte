<script lang="ts">
  /** Affichée à la place de l'accueil tant que rien n'est saisi. Trois entrées, puis des étapes courtes. Seul le prénom est obligatoire ; aucune autre page ne s'ouvre avant la fin. */
  import { tick, untrack } from "svelte";
  import type { Id } from "../../core/types.ts";
  import { dossierExemple } from "../../exemple/exemple.ts";
  import { Bouton, Carte, ChampTexte, Icone, TitrePage, peutQuitter, type NomIcone } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { dateComplete, majuscule, moisAnnee, pluriel } from "../formats.ts";
  import { ficheDe } from "../../employeurs/liste.ts";
  import { FAMILLES, type Module } from "../../modules/contrat.ts";
  import { imageDe, imageTableau } from "../bibliotheque/images.ts";
  import ChoixEmployeur from "../parametres/ChoixEmployeur.svelte";
  import Option from "../parametres/Option.svelte";
  import ChampsEnfant from "../parametres/ChampsEnfant.svelte";
  import ChoixAffichage from "../parametres/ChoixAffichage.svelte";
  import { commenceEnfant, enfantNeuf, fauteEnfant, semaineDe, texteDates, texteSemaine, type Faute, type SaisieEnfant } from "../parametres/enfant.ts";
  import { viser } from "../parametres/viser.ts";
  import { ecransDe, MODULES } from "../../modules/registre.ts";
  import { bouleverser } from "../saisie/jour/clics.ts";
  import { brouillonVide, ETAPES, garderBrouillon, lireBrouillon, moisPossibles, oublierBrouillon, type Brouillon, type EtapeOuverture } from "./brouillon.ts";
  import { signalerBrouillon } from "./signaler.svelte.ts";
  import { choisirEmployeur, reglagesOuverts, vueChoisie } from "./reponses.ts";
  import { departDe, dossierOuvert } from "./terminer.ts";

  const { etat }: { etat: Etat } = $props();
  const TITRES: Record<EtapeOuverture, string> = { identite: "Assistante maternelle", employeur: "Employeur", situation: "Votre situation", enfants: "Enfants accueillis", depart: "Mois de départ", affichage: "Affichage", verification: "Vérification" };
  const garde = lireBrouillon();
  let b = $state.raw<Brouillon>(garde ?? brouillonVide()), faute = $state.raw<Faute | null>(null), zone: HTMLElement | undefined = $state(), autreMois = $state(false);
  /** Affiché une fois, quand on revient au milieu. */
  let revenu = $state(garde !== null && garde.etape !== null), verifier = $state(false);
  const etape = $derived(b.etape), rang = $derived(etape ? ETAPES.indexOf(etape) : -1);
  const aujourdhui = $derived(etat.contexte.aujourdhui), depart = $derived(departDe(b, aujourdhui)), choix = $derived(moisPossibles(aujourdhui));
  const ceMois = $derived(aujourdhui.slice(0, 7)), janvier = $derived(`${Number(aujourdhui.slice(0, 4)) - 1}-01`), nomDe = (m: string): string => moisAnnee(Number(m.slice(0, 4)), Number(m.slice(5)));
  const duree = $derived(choix.filter((m) => m >= depart).length);
  const premiers = $derived(b.enfants.length > 0 && b.enfants.every((e) => e.premierJour !== null && e.premierJour.slice(0, 7) > depart));
  const formulaire = $derived(b.enCours ?? (b.enfants.length ? null : { enfant: enfantNeuf(), rang: null }));

  /** À la fermeture, `etat.terminer` valide d'abord le champ en cours : il est donc gardé aussi. */
  function poser(x: Partial<Brouillon>): void { b = { ...b, ...x }; garderBrouillon(b); }
  function poserEnfant(enfant: SaisieEnfant): void { faute = null; poser({ enCours: { enfant, rang: b.enCours?.rang ?? null } }); }

  async function aller(e: EtapeOuverture | null): Promise<void> {
    bouleverser(); faute = null; revenu = false; poser({ etape: e }); if (e === "depart") autreMois = depart !== ceMois && depart !== janvier;
    await tick(); window.scrollTo(0, 0); document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }
  const suivante = (): EtapeOuverture => (verifier ? "verification" : ETAPES[rang + 1] ?? "verification");
  function avancer(): void { const s = suivante(); verifier = false; void aller(s); }
  function reculer(): void { if (!peutQuitter()) return; verifier = false; void aller(ETAPES[rang - 1] ?? null); }
  /** Modifier depuis la vérification, puis y revenir. */
  function corriger(e: EtapeOuverture): void { void aller(e); verifier = true; }

  function garderEnfant(): boolean {
    if (!formulaire) return true;
    const { enfant, rang: place } = formulaire, f = fauteEnfant(enfant, b.enfants.filter((_, i) => i !== place).map((e) => e.prenom));
    if (f) { faute = f; void viser(zone, f.champ); return false; }
    const propre = { ...enfant, prenom: enfant.prenom.trim() };
    poser({ enfants: place === null ? [...b.enfants, propre] : b.enfants.map((e, i) => (i === place ? propre : e)), enCours: null }); faute = null;
    return true;
  }
  async function ajouter(): Promise<void> { bouleverser(); if (!peutQuitter() || !garderEnfant()) return; await tick(); zone?.querySelector<HTMLElement>("[data-autre] button")?.focus(); }
  async function ouvrirEnfant(place: number | null): Promise<void> {
    bouleverser(); faute = null; const e = place === null ? enfantNeuf() : b.enfants[place]; if (!e) return;
    poser({ enCours: { enfant: e, rang: place } }); await viser(zone, "prenom");
  }
  async function retirer(place: number): Promise<void> { bouleverser(); poser({ enfants: b.enfants.filter((_, i) => i !== place), enCours: null }); await tick(); zone?.querySelector<HTMLElement>("[data-autre] button, [data-champ=prenom] input")?.focus(); }

  function continuer(): void {
    if (!peutQuitter()) return;
    if (etape === "verification") { void terminer(); return; }
    if (etape === "identite" && !b.prenom.trim()) { demanderPrenom(); return; }
    // Un formulaire ouvert mais resté vide n'est pas une erreur.
    if (etape === "enfants") { if (formulaire && (commenceEnfant(formulaire.enfant) || formulaire.rang !== null)) { if (!garderEnfant()) return; } else poser({ enCours: null }); }
    avancer();
  }
  function demanderPrenom(): void { faute = { champ: "prenom", texte: "Indiquer le prénom." }; void viser(zone, "prenom"); }
  /** Passer garde ce qui est tapé, sans le contrôler : un enfant commencé reste à finir et n'est pas enregistré. */
  function passer(): void { if (peutQuitter()) avancer(); }
  /** Un enfant à moitié rempli quand on a passé l'étape. */
  const oublie = $derived(b.enCours && commenceEnfant(b.enCours.enfant) && b.enCours.rang === null ? b.enCours.enfant.prenom.trim() || "sans prénom" : null);

  let encours = false;
  async function terminer(): Promise<void> {
    bouleverser();
    if (!b.prenom.trim()) { await aller("identite"); demanderPrenom(); return; } // brouillon d'une version où le prénom pouvait manquer
    const { dossier, mois } = dossierOuvert(b, etat.dossier, reglagesOuverts(b, etat.dossier, MODULES), etat.contexte, () => crypto.randomUUID() as Id), premier = mois[0];
    // L'écran avance tout de suite ; le brouillon n'est effacé qu'une fois tout sur l'ordinateur, sinon on y revient.
    encours = true;
    const fini = etat.remplacer(dossier);
    if (!b.enfants.length) etat.aller("accueil"); else if (premier) etat.versMois(premier.annee, premier.mois); else etat.versMois(Number(aujourdhui.slice(0, 4)), Number(aujourdhui.slice(5, 7)));
    if (await fini) { oublierBrouillon(); etat.message = { texte: b.enfants.length ? "Tout est prêt." : "Enregistré. L'accueil dit ce qu'il reste à indiquer." }; } else garderBrouillon(b); // les données sont de nouveau vides : la première ouverture est revenue
  }
  /** Le brouillon reste de côté : il revient quand on quitte l'exemple. */
  function essayer(): void { bouleverser(); encours = true; void etat.remplacer({ ...dossierExemple(aujourdhui), reglages: etat.dossier.reglages }); etat.aller("accueil"); }
  // Après une reprise ou une copie, ce qui était tapé attend dans les Paramètres (`EnAttente`). `etat` pris à part : une fois l'écran démonté, ses propriétés ne se lisent plus.
  const e = untrack(() => etat);
  $effect(() => () => { if (!encours) signalerBrouillon(e); });
  function clavier(e: KeyboardEvent): void {
    if (e.key !== "Enter" || e.defaultPrevented || !(e.target instanceof HTMLInputElement) || e.target.type !== "text") return;
    e.preventDefault(); if (etape === "enfants" && formulaire && commenceEnfant(formulaire.enfant)) void ajouter(); else continuer();
  }
  const identite = $derived(`${b.prenom} ${b.nom}`.trim() || "Non indiqué");
  // --- Modules : cochés ici, activés à la fin seulement.
  const situations = MODULES.filter((m) => m.famille === "situation"), vues = MODULES.filter((m) => m.famille === "saisie");
  /** Faire venir des données d'ailleurs est déjà proposé sur le premier écran. */
  const utiles = MODULES.filter((m) => m.famille !== "situation" && m.famille !== "saisie" && !ecransDe(m.id).ouverture);
  const fiche = $derived(ficheDe(b.employe.choix)), proposes = $derived(fiche !== null && fiche.modules.some((x) => utiles.some((m) => m.id === x.id)));
  const cocher = (id: string, oui: boolean): void => poser({ modules: oui ? [...b.modules.filter((x) => x !== id), id] : b.modules.filter((x) => x !== id) });
  /** Le samedi et le dimanche se proposent dès que la case est cochée, avant même la fin. */
  const permis = $derived(b.modules.flatMap((id) => ecransDe(id).permet ?? [])), weekend = $derived(permis.includes("week-end"));
  const premiereVue = $derived(vues.find((m) => m.id === vueChoisie(b, MODULES))?.nom ?? null);
  const nomsDe = (l: readonly Module[]): string[] => l.filter((m) => b.modules.includes(m.id)).map((m) => m.nom);
  const employeur = $derived.by(() => { const quoi = fiche?.nom ?? (b.employe.choix === null ? "" : b.employe.type === "parents" ? "Des parents" : "Autre employeur"), nom = b.employeur.trim(); return [...new Set([nom, quoi].filter(Boolean))].join(", ") || "Non indiqué"; });
  const TAILLES = { normale: "normale", grande: "grande", "tres-grande": "très grande" } as const;
  /** Entrées des modules qui font venir des données d'ailleurs : elles n'ont de sens que maintenant, donc proposées même éteintes. */
  const entrees = MODULES.flatMap((m) => { const o = ecransDe(m.id).ouverture; return o ? [{ ...o, id: m.id }] : []; });
</script>

{#snippet chemin(icone: NomIcone, titre: string, detail: string, action: () => void, premier = false)}
  <button type="button" class={["chemin", { premier }]} onclick={action}><Icone nom={icone} taille="1.6rem" /><span><b>{titre}</b><span>{detail}</span></span><Icone nom="suivant" /></button>
{/snippet}
{#snippet ligne(titre: string, valeurs: readonly string[], e: EtapeOuverture)}
  <div class="ligne"><div><span class="petit doux">{titre}</span>{#each valeurs as v, i (i)}<b>{v}</b>{/each}</div><Bouton genre="discret" aria-label={`Modifier : ${titre}`} onclick={() => corriger(e)}>Modifier</Bouton></div>
{/snippet}
{#snippet mois(valeur: string, titre: string, detail: string, choisi: boolean, action: () => void)}
  <label class="option"><input type="radio" name="depart" value={valeur} checked={choisi} onchange={action} /><span><b>{titre}</b><span class="petit doux">{detail}</span></span></label>
{/snippet}

{#if etape === null}
  <TitrePage page="accueil" titre="Bienvenue dans AB’assmat" phrase="Présences, abattement et déclaration d'impôts. Tout reste sur cet ordinateur." />
  <div class="contenu">
    <div class="colonne">
      {@render chemin("ajouter", garde || b.enfants.length || b.prenom ? "Continuer" : "Commencer", "Quelques questions courtes. Seul le prénom est obligatoire.", () => { void aller("identite"); }, true)}
      {#each entrees as x (x.id)}{@render chemin(x.icone, x.titre, x.detail, () => { etat.fenetre = `module:${x.id}`; })}{/each}
      {@render chemin("disquette", "Ouvrir une copie", "Depuis un autre ordinateur ou une clé USB.", () => { etat.fenetre = "sauvegarde"; })}
      <div><Bouton genre="discret" onclick={essayer}>Essayer avec un exemple</Bouton></div>
      <p class="petit doux">Version d'essai : garder l'ancien outil et ses copies, elle ne le remplace pas encore.</p>
    </div>
  </div>
{:else}
  <TitrePage page="parametres" titre={TITRES[etape]}>
    <p class="rang">Étape {rang + 1} sur {ETAPES.length}</p>
    <div class="avance" aria-hidden="true">{#each ETAPES as e, i (e)}<span class={{ faite: i <= rang }}></span>{/each}</div>
  </TitrePage>
  <!-- svelte-ignore a11y_no_static_element_interactions (Entrée dans un champ : comme « Continuer ») -->
  <!-- L'erreur s'efface dès la frappe, jamais en quittant le champ : la page bougerait sous la souris et le clic serait perdu. -->
  <div class="contenu" bind:this={zone} onkeydown={clavier} oninput={() => { faute = null; }}>
    <div class="colonne"><Carte>
      {#if revenu}<p class="note" role="status">Reprise là où la première ouverture s'était arrêtée.</p>{/if}
      {#if etape === "identite"}
        <p>Ces informations apparaissent sur les documents imprimés. Le nom peut attendre.</p>
        <div class="champs">
          <div data-champ="prenom"><ChampTexte etiquette="Prénom" valeur={b.prenom} onchange={(v) => poser({ prenom: v })} longueurMax={100} erreur={faute?.champ === "prenom" ? faute.texte : undefined} /></div>
          <ChampTexte etiquette="Nom" valeur={b.nom} onchange={(v) => poser({ nom: v })} longueurMax={100} />
        </div>
      {:else if etape === "employeur"}
        <p>Cette réponse donne la case de la déclaration et les mots de la fiche de paie. Elle ne change pas le calcul.</p>
        <ChoixEmployeur valeur={b.employe} onchange={(r) => poser(choisirEmployeur(b, r, MODULES))} />
        <div class="nom"><ChampTexte etiquette="Nom de l'employeur" aide="Il apparaît sur les documents imprimés. Facultatif." valeur={b.employeur} onchange={(v) => poser({ employeur: v })} longueurMax={100} /></div>
      {:else if etape === "situation"}
        <p>Tout est facultatif. Ces choix se changent à tout moment dans la Bibliothèque, depuis les Paramètres.</p>
        <div class="groupes" data-partie="modules">
          {#if situations.length}
            <section aria-labelledby="titre-situations"><h2 id="titre-situations">Une de ces situations vous concerne ?</h2><p class="petit doux">Elles changent le montant à déclarer.</p>
              <div class="options">{#each situations as m (m.id)}<Option titre={m.nom} detail={m.presentation.resume} choisi={b.modules.includes(m.id)} onchange={(v) => cocher(m.id, v)} />{/each}</div></section>
          {/if}
          {#if utiles.length}
            <section aria-labelledby="titre-utiles"><h2 id="titre-utiles">Aussi utile</h2><p class="petit doux">{proposes ? `Déjà cochés pour ${fiche?.nom ?? ""} : décocher ce qui ne sert pas.` : ""} Sans effet sur la déclaration.</p>
              <div class="options">{#each utiles as m (m.id)}<Option titre={m.nom} detail={m.presentation.resume} choisi={b.modules.includes(m.id)} onchange={(v) => cocher(m.id, v)} />{/each}</div></section>
          {/if}
        </div>
      {:else if etape === "enfants"}
        <p>Les horaires habituels servent à préremplir chaque mois. Tout pourra être modifié ensuite.</p>
        {#each b.enfants as e, i (i)}
          {#if b.enCours?.rang !== i}
            <div class="ligne"><div><b>{e.prenom}</b><span class="petit">{majuscule(texteSemaine(semaineDe(e.semaine)))}</span><span class="petit doux">{texteDates(e, aujourdhui)}</span></div>
              <div class="rangee"><Bouton genre="discret" aria-label={`Modifier ${e.prenom}`} disabled={b.enCours !== null} onclick={() => { void ouvrirEnfant(i); }}>Modifier</Bouton><Bouton genre="discret" aria-label={`Retirer ${e.prenom}`} disabled={b.enCours !== null} onclick={() => { void retirer(i); }}>Retirer</Bouton></div></div>
          {/if}
        {/each}
        {#if formulaire}
          <div class="enfant" role="group" aria-label={formulaire.rang === null ? "Enfant à ajouter" : "Enfant à modifier"}>
            <h2>{formulaire.rang !== null ? "Modifier" : b.enfants.length ? "Autre enfant" : "Premier enfant"}</h2>
            <ChampsEnfant {weekend} valeur={formulaire.enfant} onchange={poserEnfant} repere={aujourdhui} {faute} />
            <div class="rangee">
              <Bouton onclick={() => { void ajouter(); }}>{formulaire.rang === null ? "Ajouter cet enfant" : "Enregistrer"}</Bouton>
              {#if b.enCours && b.enfants.length}<Bouton genre="discret" onclick={() => { poser({ enCours: null }); faute = null; void viser(zone, "autre"); }}>Annuler</Bouton>{/if}
            </div>
          </div>
        {:else}<div data-autre data-champ="autre"><Bouton icone="plus" onclick={() => { void ouvrirEnfant(null); }}>Ajouter un autre enfant</Bouton></div>{/if}
        {#if permis.includes("relais")}<p class="petit doux">Un enfant accueilli seulement quelques jours ne s'enregistre pas ici : il s'ajoute dans le mois concerné.</p>{/if}
      {:else if etape === "depart"}
        <p>Les mois choisis sont préremplis avec les horaires habituels. Il reste à les vérifier avec les fiches papier.</p>
        <fieldset>
          <legend class="lecteur">Depuis quel mois suivre les présences ?</legend>
          {@render mois(ceMois, majuscule(nomDe(ceMois)), "Pour commencer maintenant, sans reprendre les mois passés.", !autreMois && depart === ceMois, () => { autreMois = false; poser({ depart: ceMois }); })}
          {@render mois(janvier, majuscule(nomDe(janvier)), `Pour préparer la déclaration ${Number(janvier.slice(0, 4)) + 1} : elle porte sur les 12 mois de ${janvier.slice(0, 4)}.`, !autreMois && depart === janvier, () => { autreMois = false; poser({ depart: janvier }); })}
          {@render mois("autre", "Un autre mois", "Par exemple le premier mois d'accueil, si l'activité a commencé en cours d'année.", autreMois, () => { autreMois = true; if (depart === ceMois || depart === janvier) poser({ depart: choix[1] ?? ceMois }); })}
        </fieldset>
        {#if autreMois}<label class="liste">Mois de départ <select value={depart} onchange={(e) => poser({ depart: e.currentTarget.value })}>{#each choix as m (m)}<option value={m}>{majuscule(nomDe(m))}</option>{/each}</select></label>{/if}
      {:else if etape === "affichage"}
        {#if vues.length}
          <section aria-labelledby="titre-vues" data-partie="modules"><h2 id="titre-vues">Comment préférez-vous saisir ?</h2><p class="petit doux">{FAMILLES.saisie.resume} Le tableau reste toujours disponible.</p>
            <div class="options images"><Option titre="Tableau" detail="Le mois entier, au clavier. Toujours là." image={imageTableau} choisi toujours onchange={() => {}} />
              {#each vues as m (m.id)}<Option titre={m.nom} detail={m.presentation.resume} image={imageDe(m.id, m.presentation.captures[0]?.nom ?? "")} choisi={b.modules.includes(m.id)} onchange={(v) => cocher(m.id, v)} />{/each}</div>
            <p class="petit" role="status">{premiereVue ? `La saisie s'ouvrira avec « ${premiereVue} ». ${nomsDe(vues).length > 1 ? "C'est la première cochée. " : ""}Le choix se change en haut de la saisie.` : ""}</p></section>
        {/if}
        <p>La taille du texte et les animations changent tout de suite. Ces choix se retrouvent dans les Paramètres.</p>
        <ChoixAffichage {etat} />
      {:else}
        <p>Tout pourra être modifié ensuite dans les Paramètres.</p>
        {@render ligne("Assistante maternelle", [identite], "identite")}
        {@render ligne("Employeur", [employeur], "employeur")}
        <div data-partie="modules">{@render ligne("Votre situation", nomsDe([...situations, ...utiles]).length ? nomsDe([...situations, ...utiles]) : ["Rien de particulier"], "situation")}</div>
        {@render ligne("Enfants", b.enfants.length ? b.enfants.map((e) => `${e.prenom} : ${texteSemaine(semaineDe(e.semaine))}`) : ["Aucun"], "enfants")}
        {#if oublie}<p class="alerte">Un enfant commencé n'est pas ajouté ({oublie}). « Modifier » permet de le terminer.</p>
        {:else if !b.enfants.length}<p class="note">Sans enfant, il n'y a rien à saisir pour l'instant. Les enfants s'ajoutent ici ou plus tard, dans les Paramètres.</p>{/if}
        {@render ligne(b.enfants.length ? "Mois préremplis" : "Mois de départ", [duree > 1 ? `De ${nomDe(depart)} à ${nomDe(ceMois)} (${pluriel(duree, "mois", "mois")})` : majuscule(nomDe(depart))], "depart")}
        {#if premiers}<p class="note">Aucun enfant n'était encore accueilli en {nomDe(depart)} : les premiers mois resteront vides, jusqu'au {dateComplete(b.enfants.map((e) => e.premierJour).filter((x) => x !== null).sort()[0] ?? aujourdhui)}.</p>{/if}
        <div data-partie="modules">{@render ligne("Affichage", [`Taille du texte ${TAILLES[etat.dossier.reglages.tailleTexte]}`, ...(nomsDe(vues).length ? [`Saisie : tableau, ${nomsDe(vues).join(", ").toLowerCase()}`] : [])], "affichage")}</div>
      {/if}
      <div class="pied">
        <Bouton onclick={reculer}>Retour</Bouton>
        <span class="suite">
          {#if etape !== "identite" && etape !== "verification" && !verifier}<Bouton genre="discret" onclick={passer}>Passer cette étape</Bouton>{/if}
          <Bouton genre="principal" onclick={continuer}>{etape === "verification" ? "Terminer" : verifier ? "Revenir à la vérification" : "Continuer"}</Bouton>
        </span>
      </div>
    </Carte></div>
  </div>
{/if}

<style>
  .colonne{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .9rem; max-width: 44rem; padding-bottom: 4rem; /* un message affiché en bas laisse voir les boutons */ }
  .chemin{ display: flex; align-items: center; gap: 1.2rem; min-height: 5rem; padding: .9rem 1.2rem; border: 1px solid var(--trait-champ); border-radius: var(--r-moyen); background: var(--surface); text-align: left; transition: background-color .18s; }
  .chemin:hover{ background: var(--survol); }
  .chemin > span{ flex: 1; display: grid; min-width: 0; font-size: var(--t-petit); }
  .chemin b{ font-size: var(--t-moyen); }
  .premier, .premier:hover{ background: var(--plein); color: var(--sur-plein); border-color: transparent; }
  .nom{ max-width: 24rem; }
  .groupes{ display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.4rem; }
  section{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; min-width: 0; }
  .options{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr)); gap: .7rem; }
  .images{ grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr)); }
  .rang{ font-weight: 650; }
  .avance{ display: flex; gap: .35rem; width: min(24rem, 100%); }
  .avance span{ flex: 1; height: .4rem; border-radius: 1rem; background: rgb(255 255 255 / .55); }
  .avance .faite{ background: var(--encre); }
  .champs{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: 1rem; }
  .ligne{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .2rem 1rem; padding-bottom: .7rem; border-bottom: 1px solid var(--trait); }
  .ligne > div:first-child{ display: grid; flex: 1 1 16rem; min-width: 0; }
  .enfant{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .8rem; }
  fieldset{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .6rem; margin: 0; padding: 0; border: 0; min-width: 0; }
  .option{ display: flex; align-items: center; gap: .9rem; min-height: 4rem; padding: .6rem 1rem; border: 1px solid var(--trait-champ); border-radius: var(--r-moyen); cursor: pointer; }
  .option:hover{ background: var(--survol); }
  .option:has(input:checked){ border-color: var(--encre); box-shadow: inset 0 0 0 1px var(--encre); }
  .option > span{ display: grid; min-width: 0; }
  .option input{ flex: none; width: 1.35rem; height: 1.35rem; margin: 0; accent-color: var(--encre); }
  .liste{ display: grid; justify-items: start; gap: .3rem; font-weight: 650; font-size: var(--t-petit); }
  select{ min-height: var(--cible); max-width: 100%; padding: .3rem .75rem; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); font-size: var(--t-texte); }
  .note{ padding: .7rem 1rem; border-radius: var(--r-petit); background: var(--surface-2); }
  .alerte{ color: var(--alerte); font-weight: 700; }
  .pied, .suite{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem; }
  .pied{ padding-top: .4rem; }
</style>
