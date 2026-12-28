<script lang="ts">
  /** Cadre commun de la saisie : choix du mois, trois étapes, train, vue des présences. Le contenu est dans `saisie/`. */
  import { indemnitesManquent } from "../../core/contexte.ts";
  import { nombreDeJours, pointsACompleter } from "../../core/mois.ts";
  import type { Reglages } from "../../core/modele.ts";
  import { Bouton, BoutonRond, Carte, Etapes, Icone, Segment, TitrePage, Train, Transition, peutQuitter, type CleEtape, type Etape } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { duree, majuscule, moisAnnee, montant, pluriel } from "../formats.ts";
  import FenetreAjout from "../saisie/absences/FenetreAjout.svelte";
  import EtapeBilan from "../saisie/bilan/EtapeBilan.svelte";
  import FenetreCalcul from "../saisie/bilan/FenetreCalcul.svelte";
  import FenetreHeures from "../saisie/bilan/FenetreHeures.svelte";
  import { bilanDe, heuresDe, titreAbattement } from "../saisie/bilan/lecture.ts";
  import FenetreFiche from "../saisie/fiche/FenetreFiche.svelte";
  import VueJour from "../saisie/journee/VueJour.svelte";
  import EtapeSalaire from "../saisie/salaire/EtapeSalaire.svelte";
  import VueSemaine from "../saisie/semaine/VueSemaine.svelte";
  import FinPresences from "../saisie/tableau/FinPresences.svelte";
  import FenetreMois from "../saisie/tableau/FenetreMois.svelte";
  import VueTableau from "../saisie/tableau/VueTableau.svelte";

  const { etat }: { etat: Etat } = $props();
  const o = $derived(etat.saisie), mois = $derived(o.mois), titre = $derived(majuscule(moisAnnee(o.annee, o.numero)));
  const vue = $derived(etat.dossier.reglages.vueSaisie);
  let choix = $state(false), ajout = $state(false), fiche = $state(false), calcul = $state(false), heures = $state(false);

  const reste = $derived(nombreDeJours(pointsACompleter(mois, etat.dossier.enfants, etat.contexte.aujourdhui)));
  const relues = $derived(o.semaines.filter((s) => s.relue).length), presences = $derived(mois.presencesValidees && !reste);
  const montants = $derived((mois.netImposable === null ? 1 : 0) + (indemnitesManquent(mois, etat.dossier) ? 1 : 0));
  const etapes = $derived<Etape[]>([
    { cle: "presences", detail: presences ? "validées" : reste ? `${pluriel(reste, "jour")} à compléter` : relues ? `${relues} sur ${pluriel(o.semaines.length, "semaine")}` : "à relire", etat: presences ? "faite" : reste ? "alerte" : "a-faire" },
    { cle: "salaire", detail: montants ? `${pluriel(montants, "montant")} à saisir` : "saisi", etat: montants ? "a-faire" : "faite" },
    { cle: "bilan", detail: mois.cloture ? "clôturé" : "pour la déclaration", etat: mois.cloture ? "faite" : "a-faire" }
  ]);
  const allerMois = (ecart: number): void => {
    if (!peutQuitter()) return;
    const n = o.annee * 12 + (o.numero - 1) + ecart;
    o.ouvrir(Math.floor(n / 12), (n % 12) + 1);
  };
  const allerEtape = (e: CleEtape): void => { if (peutQuitter()) o.etape = e; };
  function choisirVue(v: Reglages["vueSaisie"]): void {
    if (!peutQuitter()) return;
    const r = { ...etat.dossier.reglages, vueSaisie: v };
    void etat.enregistrer({ ...etat.dossier, reglages: r }, (s) => s.ecrireReglages(r));
  }
</script>

<TitrePage page="saisie" titre={`${titre}, saisie`} titreCache>
  {#if etat.retour}<button type="button" class="retour" onclick={() => { if (peutQuitter()) etat.aller(etat.retour ?? "accueil"); }}><Icone nom="precedent" taille="1rem" /> {etat.retour === "annees" ? "Années" : "Accueil"}</button>{/if}
  <div class="mois">
    <BoutonRond nom="Mois précédent" icone="precedent" onclick={() => allerMois(-1)} />
    <button type="button" class="nom" aria-haspopup="dialog" onclick={() => { if (peutQuitter()) choix = true; }}>{titre} <span class="fleche"><Icone nom="suivant" taille="1.1rem" /></span></button>
    <BoutonRond nom="Mois suivant" icone="suivant" onclick={() => allerMois(1)} />
  </div>
  <Etapes {etapes} courante={o.etape} onchoisir={allerEtape} />
  <Train etape={o.etape} avancement={o.semaines.length ? (presences ? 1 : relues / o.semaines.length) : 0} {presences} salaire={!montants} cloture={mois.cloture} />
</TitrePage>
<div class="contenu">
  <Transition cle={`${o.cle}-${o.etape}`}>
    <div class="pile">
    {#if !o.enfants.length && !mois.jours.length && o.etape === "presences"}
      <Carte titre="Aucun enfant enregistré">
        <p>Les enfants accueillis s'ajoutent dans les Paramètres.</p>
        <FinPresences ouvert={o} />
      </Carte>
    {:else if o.etape === "presences"}
      <Carte>
        <div class="outils">
          <Segment legende="Vue" valeur={vue} onchange={choisirVue} options={[{ valeur: "semaine", texte: "Semaine par semaine" }, { valeur: "tableau", texte: "Tableau" }, { valeur: "jour", texte: "Jour par jour" }]} />
          <div class="rangee">
            <Bouton icone="photo" onclick={() => { if (peutQuitter()) fiche = true; }}>Fiche de présence</Bouton>
            {#if !o.verrou}<Bouton icone="plus" onclick={() => { if (peutQuitter()) ajout = true; }}>Ajouter</Bouton>{/if}
          </div>
        </div>
        {#if o.verrou}<p class="fige">{o.verrou === "annee-declaree" ? `L'année ${o.annee} est déclarée : consultation seulement.` : "Mois clôturé : consultation seulement. Il peut être rouvert à l'étape Bilan."}</p>{/if}
        {#if vue === "semaine"}<VueSemaine ouvert={o} />{:else if vue === "tableau"}<VueTableau ouvert={o} />{:else}<VueJour ouvert={o} />{/if}
      </Carte>
      <Carte>
        <div class="totaux">
          <p><span class="petit doux">{titreAbattement(o)}</span><b class="nombre">{bilanDe(o).smicManquant ? "non calculé" : montant(bilanDe(o).abattement)}</b><Bouton genre="discret" aria-label="Détail de l'abattement" onclick={() => { calcul = true; }}>Détail</Bouton></p>
          <p><span class="petit doux">Heures sup., pour information</span><b class="nombre">{duree(heuresDe(o).duesMinutes)}</b><Bouton genre="discret" aria-label="Détail des heures supplémentaires" onclick={() => { heures = true; }}>Détail</Bouton></p>
        </div>
      </Carte>
    {:else if o.etape === "salaire"}<EtapeSalaire ouvert={o} />
    {:else}<EtapeBilan ouvert={o} />{/if}
    </div>
  </Transition>
</div>
<FenetreMois ouvert={o} ouverte={choix} onfermer={() => { choix = false; }} />
<FenetreAjout ouvert={o} ouverte={ajout} onfermer={() => { ajout = false; }} />
<FenetreCalcul ouvert={o} ouverte={calcul} onfermer={() => { calcul = false; }} />
<FenetreHeures ouvert={o} ouverte={heures} onfermer={() => { heures = false; }} />
<FenetreFiche ouvert={o} ouverte={fiche} onfermer={() => { fiche = false; }} />

<style>
  .retour { justify-self: start; display: inline-flex; align-items: center; gap: .3rem; min-height: 2.75rem; padding: 0 .5rem; border: 0; background: none; font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
  .mois { display: flex; align-items: center; gap: .6rem; }
  .nom { border: 0; background: rgb(255 255 255 / .35); border-radius: 14px; padding: .4rem 1rem; min-height: 2.75rem; font-family: var(--police-titre); font-weight: 800; font-size: 1.6rem; letter-spacing: -.02em; }
  .fleche { display: inline-grid; transform: rotate(90deg); }
  .nom:hover { background: rgb(255 255 255 / .55); }
  .totaux { display: flex; flex-wrap: wrap; gap: .75rem 3rem; }
  .totaux p { display: grid; grid-template-columns: auto auto; justify-content: start; align-items: center; column-gap: .75rem; }
  .totaux span { grid-column: 1 / -1; }
  .totaux b { font-size: 1.4rem; }
  .pile { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); }
  .fige { margin-bottom: 1rem; font-weight: 700; }
  .outils { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .75rem; margin-bottom: 1rem; }
</style>
