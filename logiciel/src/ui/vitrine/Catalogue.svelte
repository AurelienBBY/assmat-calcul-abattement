<script lang="ts">
  import { centimes, type Centimes, type Minutes } from "../../core/types.ts";
  import { heure, montant } from "../formats.ts";
  import { BarreAnnee, Bouton, BoutonRond, Carte, Case, ChampHeure, ChampMontant, ChampTexte, Etiquette, Fenetre, Icone, Repliable, Segment, type EtatEtiquette, type MessageBref, type MoisBarre } from "../composants/index.ts";
  import { ICONES, type NomIcone } from "../composants/icones.ts";

  let { annoncer }: { annoncer: (m: MessageBref) => void } = $props();

  const noms = Object.keys(ICONES) as NomIcone[];
  const etats: EtatEtiquette[] = ["cloture", "declare", "en-cours", "a-completer", "a-cloturer", "a-venir", "vide", "info"];
  const annee: MoisBarre[] = (["cloture", "cloture", "cloture", "cloture", "cloture", "cloture", "cloture", "cloture", "a-completer", "en-cours", "a-venir", "vide"] as const).map((etat) => ({ etat }));

  let vue = $state<"semaine" | "tableau" | "jour">("semaine");
  let prenom = $state("Sylvie");
  let net = $state<Centimes | null>(centimes(185040)), indemnites = $state<Centimes | null>(null);
  let arrivee = $state<Minutes | null>(510 as Minutes), depart = $state<Minutes | null>(null);
  let recu = $state("");
  let repas = $state(true), releve = $state(false);
  let mois = $state(9);
  let fenetre = $state<"" | "simple" | "etapes">(""), etape = $state(1);
  /** Copie de travail de la fenêtre : rien n'est écrit avant « Enregistrer ». */
  let brouillon = $state.raw<{ net: Centimes | null; reunion: Minutes | null }>({ net: null, reunion: null });
  let reunion = $state<Minutes | null>(null);
</script>

<Carte titre="Boutons">
  <div class="rangee" data-essai="boutons">
    <Bouton genre="principal">Principal</Bouton><Bouton>Simple</Bouton><Bouton genre="discret">Discret</Bouton><Bouton icone="imprimer">PDF du mois</Bouton><Bouton genre="principal" disabled>Principal inactif</Bouton><Bouton disabled>Simple inactif</Bouton>
  </div>
  <div class="rangee"><Bouton genre="principal" gros>Gros principal</Bouton><Bouton gros>Gros simple</Bouton><BoutonRond nom="Mois précédent" icone="precedent" /><BoutonRond nom="Mois suivant" icone="suivant" disabled /><BoutonRond nom="Sauvegarde" icone="disquette" signal="copie à faire" /></div>
</Carte>

<Carte titre="Étiquettes" aide="L'état est toujours écrit en toutes lettres. La couleur ne fait que l'appuyer.">
  <div class="rangee">{#each etats as etat (etat)}<Etiquette {etat} />{/each}<Etiquette etat="a-completer" texte="2 jours à compléter" /></div>
</Carte>

<Carte titre="Choix exclusif">
  <Segment legende="Présentation des présences" options={[{ valeur: "semaine", texte: "Semaine par semaine" }, { valeur: "tableau", texte: "Tableau" }, { valeur: "jour", texte: "Jour par jour" }]} valeur={vue} onchange={(v) => { vue = v; }} />
  <Segment legende="Avec une option inactive" legendeVisible options={[{ valeur: "semaine", texte: "Oui" }, { valeur: "tableau", texte: "Non" }, { valeur: "jour", texte: "Indisponible", desactive: true }]} valeur={vue} onchange={(v) => { vue = v; }} />
</Carte>

<Carte titre="Champs">
  <div class="colonnes">
    <ChampTexte etiquette="Prénom" valeur={prenom} onchange={(v) => { prenom = v; }} exemple="Prénom" />
    <ChampTexte etiquette="Nom de l'employeur" valeur="" onchange={() => {}} exemple="Exemple : CCAS" aide="Facultatif." />
    <ChampTexte etiquette="Prénom de l'enfant" valeur="" onchange={() => {}} erreur="Le prénom est nécessaire." />
    <ChampTexte etiquette="Champ inactif" valeur="Non modifiable" onchange={() => {}} desactive />
  </div>
  <div class="colonnes">
    <ChampMontant etiquette="Net imposable du mois" valeur={net} onchange={(v) => { net = v; recu = v === null ? "montant : vide" : `montant : ${v} centimes, soit ${montant(v)}`; }} aide="Ligne « net imposable » de la fiche de paie." grand />
    <ChampMontant etiquette="Indemnités d'entretien et de repas" valeur={indemnites} onchange={(v) => { indemnites = v; recu = v === null ? "montant : vide" : `montant : ${v} centimes, soit ${montant(v)}`; }} grand />
    <ChampMontant etiquette="Montant inactif" valeur={centimes(1205)} onchange={() => {}} desactive />
  </div>
  <div class="rangee heures">
    <ChampHeure etiquette="Arrivée" valeur={arrivee} onchange={(v) => { arrivee = v; recu = v === null ? "heure : vide" : `heure : ${v} minutes, soit ${heure(v)}`; }} />
    <ChampHeure etiquette="Départ" valeur={depart} attendue habituelle={990 as Minutes} onchange={(v) => { depart = v; recu = v === null ? "heure : vide" : `heure : ${v} minutes, soit ${heure(v)}`; }} />
    <ChampHeure etiquette="Heure inactive" valeur={600 as Minutes} onchange={() => {}} desactive />
  </div>
  <p class="petit doux">Dernière valeur rendue : <span data-essai="recu">{recu || "aucune"}</span></p>
</Carte>

<Carte titre="Cases à cocher">
  <Case texte="Repas fournis par l'assistante maternelle" cochee={repas} onchange={(v) => { repas = v; }} aide="Modifiable enfant par enfant." />
  <Case texte="Semaine relue" cochee={releve} onchange={(v) => { releve = v; }} />
  <Case texte="Case inactive" cochee desactive onchange={() => {}} />
</Carte>

<Carte titre="Douze mois">
  <BarreAnnee annee={2026} mois={annee} ici={9} />
  <BarreAnnee annee={2026} mois={annee} ici={mois} onchoisir={(m) => { mois = m; }} />
</Carte>

<Repliable titre="Logiciel" resume="Sauvegarde, affichage, données">
  {#snippet etiquette()}<Etiquette etat="info" texte="Mise à jour disponible" />{/snippet}
  <p>Contenu affiché une fois la partie ouverte.</p>
  <ChampTexte etiquette="Champ dans la partie repliée" valeur="" onchange={() => {}} />
  <ChampMontant etiquette="Montant dans la partie repliée" valeur={null} onchange={() => {}} />
</Repliable>

<Carte titre="Fenêtre et message">
  {#snippet actions()}<Bouton genre="discret" onclick={() => annoncer({ texte: "Copie enregistrée." })}>Message simple</Bouton>{/snippet}
  <div class="rangee">
    <Bouton onclick={() => { brouillon = { net, reunion }; fenetre = "simple"; }}>Ouvrir une fenêtre</Bouton>
    <Bouton onclick={() => { etape = 1; fenetre = "etapes"; }}>Fenêtre en deux étapes</Bouton>
    <Bouton onclick={() => annoncer({ texte: "Non enregistré. Le disque est plein.", genre: "erreur" })}>Message d'erreur</Bouton>
    <Bouton onclick={() => { const avant = arrivee; arrivee = null; annoncer({ texte: "Heure d'arrivée effacée.", action: { texte: "Annuler", faire: () => { arrivee = avant; } } }); }}>Message avec « Annuler »</Bouton>
  </div>
</Carte>

<Carte titre="Icônes">
  <div class="rangee icones">{#each noms as nom (nom)}<span><Icone {nom} taille="1.6rem" />{nom}</span>{/each}</div>
</Carte>

<Fenetre ouverte={fenetre === "simple"} titre="Corriger le salaire" onfermer={() => { fenetre = ""; }}>
  <p>Le montant se recopie depuis la fiche de paie.</p>
  <ChampMontant etiquette="Net imposable" valeur={brouillon.net} onchange={(v) => { brouillon = { ...brouillon, net: v }; }} />
  <ChampHeure etiquette="Heure de la réunion" valeur={brouillon.reunion} onchange={(v) => { brouillon = { ...brouillon, reunion: v }; }} />
  {#snippet pied()}<Bouton onclick={() => { fenetre = ""; }}>Annuler</Bouton><Bouton genre="principal" onclick={() => { ({ net, reunion } = brouillon); fenetre = ""; annoncer({ texte: "Salaire enregistré." }); }}>Enregistrer</Bouton>{/snippet}
</Fenetre>

<Fenetre ouverte={fenetre === "etapes"} titre={etape === 1 ? "Choisir un mois" : "Confirmer"} large onfermer={() => { fenetre = ""; }} onretour={etape === 2 ? () => { etape = 1; } : undefined}>
  {#if etape === 1}
    <BarreAnnee annee={2026} mois={annee} ici={mois} onchoisir={(m) => { mois = m; etape = 2; }} />
  {:else}
    <p>Le mois choisi peut encore être changé avec « Retour ».</p>
  {/if}
</Fenetre>

<style>
  .colonnes{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: .9rem; align-items: start; }
  .heures{ gap: 1.2rem; align-items: start; }
  .icones span{ display: grid; justify-items: center; gap: .2rem; min-width: 5rem; font-size: var(--t-note); color: var(--doux); }
</style>
