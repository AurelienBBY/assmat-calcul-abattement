<script lang="ts">
  import { appliquerAffichage, appliquerPage, type Page } from "../affichage.ts";
  import type { Reglages } from "../../core/modele.ts";
  import { Bouton, BoutonRond, Carte, Case, EnTete, Etapes, Fenetre, Message, Segment, TitrePage, Train, Transition, peutQuitter, type CleEtape, type Etape, type MessageBref } from "../composants/index.ts";
  import Catalogue from "./Catalogue.svelte";

  let page = $state<Page>("accueil");
  let taille = $state<Reglages["tailleTexte"]>("normale"), animations = $state(true);
  let affichage = $state(false), soir = $state(false);
  let message = $state.raw<MessageBref | null>(null);
  let etape = $state<CleEtape>("presences"), semaines = $state(2), presences = $state(false), salaire = $state(false), cloture = $state(false);
  let clos = $state(8);

  $effect.pre(() => { appliquerPage(page); });
  $effect.pre(() => { appliquerAffichage({ tailleTexte: taille, animations }); });

  const etapes = $derived<Etape[]>([
    { cle: "presences", detail: presences ? "validées" : "2 jours à compléter", etat: presences ? "faite" : "alerte" },
    { cle: "salaire", detail: salaire ? "saisi" : "2 montants à saisir", etat: salaire ? "faite" : "a-faire" },
    { cle: "bilan", detail: cloture ? "clôturé" : "pour la déclaration", etat: cloture ? "faite" : "a-faire" },
  ]);
  const TITRES: Record<Page, string> = { accueil: "Décembre 2026", saisie: "Décembre 2026, saisie", annees: "Années", parametres: "Paramètres" };
  const aller = (p: Page): void => { if (peutQuitter()) page = p; };
  const annoncer = (m: MessageBref): void => { message = m; };
</script>

<EnTete {page} onaller={aller} onsauvegarde={() => annoncer({ texte: "Copie enregistrée." })} onaffichage={() => { affichage = true; }} onaide={() => annoncer({ texte: "L'aide s'ouvrira ici." })}
  signalPage={{ page: "parametres", texte: "mise à jour disponible" }} />

<Transition cle={page} {page}>
  {#if page === "accueil"}
    <TitrePage {page} titre={TITRES[page]} salut={soir ? "Bonsoir Sylvie" : "Bonjour Sylvie"} phrase="Plus que décembre, et l'année 2026 sera complète." {soir}>
      <Bouton genre="principal" gros onclick={() => aller("saisie")}>Saisir décembre</Bouton>
    </TitrePage>
  {:else if page === "saisie"}
    <TitrePage {page} titre={TITRES[page]} titreCache>
      <div class="rangee"><BoutonRond nom="Mois précédent" icone="precedent" /><b class="mois">Décembre 2026</b><BoutonRond nom="Mois suivant" icone="suivant" /></div>
      <Etapes {etapes} courante={etape} onchoisir={(c) => { etape = c; }} />
      <Train {etape} avancement={semaines / 5} {presences} {salaire} {cloture} />
    </TitrePage>
  {:else if page === "annees"}
    <TitrePage {page} titre={TITRES[page]} clotures={Array.from({ length: 12 }, (_, k) => k < clos)} />
  {:else}
    <TitrePage {page} titre={TITRES[page]} />
  {/if}
  <div class="contenu">
    {#if page === "saisie"}
      <Transition cle={etape}>
        <Carte titre={etapes.find((e) => e.cle === etape)?.detail ?? ""}>
          <p data-essai="etape">Contenu de l'étape : {etape}.</p>
          <div class="rangee">
            <Bouton onclick={() => { semaines = Math.min(5, semaines + 1); }}>Relire une semaine ({semaines} sur 5)</Bouton>
            <Case texte="Présences validées" cochee={presences} onchange={(v) => { presences = v; }} />
            <Case texte="Salaire saisi" cochee={salaire} onchange={(v) => { salaire = v; }} />
            <Case texte="Mois clôturé" cochee={cloture} onchange={(v) => { cloture = v; }} />
          </div>
        </Carte>
      </Transition>
    {:else if page === "accueil"}
      <Carte titre="Décor"><Case texte="Voir l'accueil du soir" cochee={soir} onchange={(v) => { soir = v; }} /></Carte>
    {:else if page === "annees"}
      <Carte titre="Décor"><div class="rangee"><Bouton onclick={() => { clos = (clos + 1) % 13; }}>Clôturer un mois de plus ({clos} sur 12)</Bouton></div></Carte>
    {/if}
    <Catalogue {annoncer} />
  </div>
</Transition>

<Fenetre ouverte={affichage} titre="Affichage" onfermer={() => { affichage = false; }}>
  <Segment legende="Taille du texte" legendeVisible options={[{ valeur: "normale", texte: "Normale" }, { valeur: "grande", texte: "Grande" }, { valeur: "tres-grande", texte: "Très grande" }]} valeur={taille} onchange={(v) => { taille = v; }} />
  <Segment legende="Animations" legendeVisible options={[{ valeur: "oui", texte: "Oui" }, { valeur: "non", texte: "Non" }]} valeur={animations ? "oui" : "non"} onchange={(v) => { animations = v === "oui"; }} />
</Fenetre>

<Message {message} onfini={() => { message = null; }} />

<style>
  .mois{ font-family: var(--police-titre); font-size: 1.6rem; font-weight: 800; letter-spacing: -.02em; }
</style>
