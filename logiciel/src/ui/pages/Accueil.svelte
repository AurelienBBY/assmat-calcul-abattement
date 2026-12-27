<script lang="ts">
  /** Une seule tâche en grand, puis les points à traiter et l'année en résumé. */
  import { BarreAnnee, Bouton, Carte, Icone, TitrePage } from "../composants/index.ts";
  import CarteEssai from "../CarteEssai.svelte";
  import type { Etat } from "../etat.svelte.ts";
  import { de, duree, majuscule, moisAnnee, montant, nomMois, pluriel } from "../formats.ts";
  import type { CopieFaite } from "../../stockage/copies.ts";
  import { rappelCopie } from "../../stockage/rappel.ts";
  import EnAttente from "../ouverture/EnAttente.svelte";
  import Points from "../accueil/Points.svelte";
  import { phraseDe, pointsDe, tacheDe } from "../accueil/lecture.ts";
  import { accueilDe, anneeEnCours, barre, lignes, moisDe } from "../annees/lecture.ts";

  const { etat }: { etat: Etat } = $props();
  const heure = $derived(etat.instant.getHours()), soir = $derived(heure >= 18 || heure < 5);
  const prenom = $derived(etat.dossier.prenom.trim()), voeux = $derived(etat.instant.getMonth() === 0 && etat.instant.getDate() <= 15);
  const salut = $derived(`${soir ? "Bonsoir" : "Bonjour"}${prenom ? ` ${prenom}` : ""}${voeux ? `${prenom ? "," : ""} et bonne année` : ""}`);

  /** Dernière copie, relue quand la fenêtre Sauvegarde se ferme ; undefined : pas encore connue, aucun rappel. */
  let derniere = $state.raw<CopieFaite | null | undefined>(undefined);
  $effect(() => { if (etat.fenetre === null) etat.copies?.derniere().then((c) => { derniere = c; }, () => { derniere = undefined; }); });
  const a = $derived(accueilDe(etat)), tache = $derived(tacheDe(etat, a)), points = $derived(pointsDe(etat, a, tache)), rappel = $derived(derniere === undefined ? null : rappelCopie(etat.dossier, etat.photos, derniere, etat.contexte.maintenant)), r = $derived(a.resume);
  const aFaire = $derived(rappel ? [...points.aFaire, { cle: "copie", titre: "Copie de sauvegarde", detail: rappel.genre === "jamais" ? "Aucune copie pour l'instant" : `La dernière date de ${rappel.jours} jours`, bouton: "Faire une copie", aller: () => { etat.fenetre = "sauvegarde"; } }] : points.aFaire);
  const titre = $derived(tache.type === "mois" ? majuscule(moisAnnee(tache.mois.annee, tache.mois.mois)) : tache.type === "declarer" ? `Année ${tache.annee} complète` : tache.type === "completer" ? `Année ${tache.annee} à compléter` : tache.type === "verifier" ? `Année ${tache.annee} à vérifier` : tache.type === "enfants" ? "Bienvenue" : "Saisie à jour");
  const suite = $derived(tache.type === "mois" ? tache.etapes.find((e) => !e.faite) : undefined);
  const an = $derived(anneeEnCours(etat)), ici = $derived(Number(etat.contexte.aujourdhui.slice(5, 7))), courant = $derived(moisDe(etat, an, ici));
</script>

<TitrePage page="accueil" {titre} {salut} phrase={phraseDe(tache, a, aFaire.length)} {soir}>
  {#if tache.type === "mois"}
    {const m = $derived(tache.mois)} {const nom = $derived(nomMois(m.mois))}
    <ul class="etapes">
      {#each tache.etapes as e (e.cle)}
        <li><button type="button" onclick={() => etat.versMois(m.annee, m.mois, e.cle)}><span class={["marque", { faite: e.faite }]} aria-hidden="true">{#if e.faite}<Icone nom="valide" />{/if}</span><span class="mots"><b>{e.nom}</b> <span>{e.detail}</span></span></button></li>
      {/each}
    </ul>
    <Bouton genre="principal" gros onclick={() => etat.versMois(m.annee, m.mois, suite?.cle)}>{suite?.cle === "bilan" ? `Clôturer ${nom}` : suite?.cle === "salaire" ? `Saisir le salaire ${de(nom)}` : m.semainesRelues ? `Reprendre ${nom}` : `Saisir ${nom}`}</Bouton>
  {:else if tache.type === "declarer"}
    <p>12 mois clôturés. Les montants à reporter sur la déclaration {tache.annee + 1} peuvent être préparés.</p>
    <Bouton genre="principal" gros onclick={() => etat.versAnnee(tache.annee, "declaration")}>Préparer la déclaration</Bouton>
  {:else if tache.type === "completer"}
    <p>Des mois n'ont aucune saisie : il faut les remplir, ou confirmer qu'il n'y a pas eu d'activité.</p>
    <Bouton genre="principal" gros onclick={() => etat.versAnnee(tache.annee, "declaration")}>Voir ce qui manque</Bouton>
  {:else if tache.type === "verifier"}
    <p>Il reste un point à revoir avant de préparer la déclaration {tache.annee + 1}.</p>
    <Bouton genre="principal" gros onclick={() => etat.versAnnee(tache.annee, "declaration")}>Voir ce qui manque</Bouton>
  {:else if tache.type === "enfants"}
    <Bouton genre="principal" gros onclick={() => etat.versParametres("enfants")}>Ajouter les enfants</Bouton>
  {:else if tache.type === "rien"}
    <p>Prochaine saisie : fin {nomMois(tache.prochain)}.</p>
    <Bouton gros onclick={() => etat.versMois(an, ici)}>Ouvrir {nomMois(ici)}</Bouton>
  {/if}
</TitrePage>

<div class="contenu">
  <EnAttente {etat} />
  <div class="deux">
    <Carte titre="Points à traiter">
      {#if aFaire.length}<Points points={aFaire} />{:else}<p class="doux">Aucun point en attente.</p>{/if}
      {#if points.facultatifs.length}
        <div class="facultatif"><h3>Facultatif</h3><Points points={points.facultatifs} /></div>
      {/if}
      {#if tache.type !== "rien" && tache.type !== "enfants"}
        <div class="courant"><p class="petit doux">{majuscule(nomMois(ici))} est en cours{courant.jours.length && !courant.presencesValidees ? ", prérempli avec les horaires habituels" : ""}.</p>
          <Bouton genre="discret" onclick={() => etat.versMois(an, ici)}>Ouvrir {nomMois(ici)}</Bouton></div>
      {/if}
    </Carte>
    <Carte titre={r.clotures.length === 12 ? `Année ${r.annee}` : r.annee === an ? `Année ${r.annee}, en cours` : `Année ${r.annee}, à terminer`}>
      <BarreAnnee annee={r.annee} mois={barre(lignes(etat, r.annee))} />
      <p>{pluriel(r.clotures.length, "mois clôturé", "mois clôturés")} sur 12</p>
      <dl>
        <div><dt>Abattement{r.provisoire ? " provisoire" : ""}{#if r.provisoire && r.clotures.length < 12}<span class="petit">, mois non clôturés compris</span>{/if}</dt><dd class="nombre">{r.smicManquant ? "non calculé" : montant(r.abattement)}</dd></div>
        <div><dt>Heures sup., pour information</dt><dd class="nombre">{duree(r.heuresSupMinutes)}</dd></div>
      </dl>
      <div><Bouton onclick={() => etat.versAnnee(r.annee)}>Voir l'année {r.annee}</Bouton></div>
    </Carte>
  </div>
  <CarteEssai {etat} />
</div>

<style>
  .etapes { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .4rem 1.4rem; }
  .etapes button { display: flex; align-items: center; gap: .7rem; min-height: 44px; margin-left: -.35rem; padding: .25rem .7rem .25rem .35rem; border: 0; border-radius: .8rem; background: transparent; text-align: left; }
  .etapes button:hover { background: rgb(255 255 255 / .3); }
  .marque { flex: none; display: grid; place-content: center; width: 1.8rem; height: 1.8rem; border: 2px solid var(--encre); border-radius: 50%; background: rgb(255 255 255 / .5); }
  .faite { background: var(--encre); color: var(--sur-encre); }
  .mots { display: grid; line-height: 1.35; }
  .deux { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: var(--e-4); }
  .facultatif { display: grid; gap: var(--e-1); }
  .facultatif h3 { color: var(--doux); }
  .courant { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--e-2); }
  dl { margin: 0; display: grid; gap: var(--e-2); }
  dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 var(--e-3); }
  dt { color: var(--doux); }
  dd { margin: 0; font-weight: 700; }
  @media (max-width: 58rem) { .deux { grid-template-columns: minmax(0, 1fr); } }
  @media (forced-colors: active) { .faite { background: CanvasText; color: Canvas; } }
</style>
