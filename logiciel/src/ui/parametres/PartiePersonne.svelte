<script lang="ts">
  import { untrack } from "svelte";
  import { BORNES } from "../../stockage/contrat.ts";
  import { Bouton, ChampTexte, Segment } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import FenetreAjout from "../saisie/absences/FenetreAjout.svelte";
  import ListeAbsences from "../saisie/absences/ListeAbsences.svelte";
  import { MoisOuvert } from "../saisie/ouvert.svelte.ts";
  import BlocEmployeur from "./BlocEmployeur.svelte";
  import type { Demande } from "./demande.svelte.ts";
  import { changerIdentite, changerReglages } from "./regler.ts";

  const { etat, demande }: { etat: Etat; demande: Demande } = $props();
  const d = $derived(etat.dossier);

  // --- Absences : les fenêtres de la saisie, sur un mois à part pour ne pas changer celui qui est ouvert dans « Saisie ».
  const absences = untrack(() => { const o = new MoisOuvert(etat), t = etat.contexte.aujourdhui; o.annee = Number(t.slice(0, 4)); o.numero = Number(t.slice(5, 7)); return o; });
  /** Sans prénom, un dossier encore vide ramènerait à la première ouverture. */
  function changerPrenom(prenom: string): void { if (prenom) changerIdentite(etat, { prenom }); else etat.message = { texte: "Le prénom est nécessaire : il n'a pas changé." }; }
  /** Seulement pour l'alerte « trop d'enfants » : aucun effet sur les montants. */
  let fauteAgrement = $state<string | undefined>();
  function changerAgrement(t: string): void {
    const n = t === "" ? null : Number(t), [min, max] = BORNES.enfantsMax;
    if (n !== null && !(Number.isInteger(n) && n >= min && n <= max)) { fauteAgrement = `Écrire un nombre de ${min} à ${max}, ou laisser vide.`; return; }
    fauteAgrement = undefined; if (n !== d.reglages.enfantsMax) changerReglages(etat, { enfantsMax: n });
  }
  let ajout = $state(false);
</script>

<div class="champs">
  <ChampTexte etiquette="Prénom" valeur={d.prenom} onchange={changerPrenom} longueurMax={100} />
  <ChampTexte etiquette="Nom" valeur={d.nom} onchange={(v) => changerIdentite(etat, { nom: v })} longueurMax={100} />
  <ChampTexte etiquette="Employeur" exemple="Exemple : CCAS" valeur={d.employeur} onchange={(v) => changerIdentite(etat, { employeur: v })} longueurMax={100} />
</div>
<p class="petit doux">Ces informations apparaissent sur les documents imprimés. Chaque champ s'enregistre dès qu'il est rempli.</p>
<div class="agrement">
  <ChampTexte etiquette="Enfants accueillis en même temps" exemple="Exemple : 4" aide="Nombre écrit sur l'agrément. Une journée qui le dépasse est signalée. Vide : aucun signalement." valeur={d.reglages.enfantsMax === null ? "" : String(d.reglages.enfantsMax)} onchange={changerAgrement} onfrappe={() => { fauteAgrement = undefined; }} longueurMax={3} erreur={fauteAgrement} />
  <div><Segment legende="Place sur la déclaration d'impôts" legendeVisible valeur={d.reglages.declarant === 2 ? "2" : "1"} onchange={(v) => changerReglages(etat, { declarant: v === "2" ? 2 : 1 })} options={[{ valeur: "1", texte: "Déclarant 1" }, { valeur: "2", texte: "Déclarant 2" }]} />
    <p class="petit doux">Le premier ou le second nom écrit sur la déclaration.</p></div>
</div>

<BlocEmployeur {etat} {demande} />
<section class="bloc" aria-labelledby="titre-absences" data-partie="absences">
  <div class="tete">
    <h3 id="titre-absences" tabindex="-1">Congés et absences</h3>
    <Bouton icone="plus" onclick={() => { ajout = true; }}>Ajouter une absence</Bouton>
  </div>
  <p class="petit doux">Congés, arrêt maladie, formation ou RTT : aucun accueil ces jours-là. Une absence prévue à l'avance est reprise quand le mois est rempli.</p>
  <ListeAbsences ouvert={absences} />
</section>
<FenetreAjout ouvert={absences} ouverte={ajout} onfermer={() => { ajout = false; }} />

<style>
  .champs{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: 1rem; align-items: start; }
  .agrement{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr)); gap: 1rem 2rem; align-items: start; }
  .bloc{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .7rem; padding-top: 1rem; border-top: 1px solid var(--trait); }
  .tete{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem 1rem; }
  h3:focus:not(:focus-visible){ outline: none; }
</style>
