<script lang="ts">
  /** Un enfant ce jour-là : présent ou non, ses horaires, son montant. */
  import { abattementPresence } from "../../../core/abattement.ts";
  import { defautPresence } from "../../../core/controles.ts";
  import { horaireHabituel, horaireType, memesCreneaux } from "../../../core/horaires.ts";
  import { ajouterCreneau, CRENEAUX_MAX, nommerRelais, noterAbsent, noterPresent, retirerCreneau, retirerPresence } from "../../../core/jour.ts";
  import type { Creneau, Jour, Mois, MotifEnfant } from "../../../core/modele.ts";
  import type { Contexte } from "../../../core/contexte.ts";
  import type { DateIso } from "../../../core/types.ts";
  import { Bouton, ChampTexte, Icone, peutQuitter, Segment } from "../../composants/index.ts";
  import { duree, heure, montant } from "../../formats.ts";
  import { motsPonctuel } from "../../../employeurs/mots.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import Frise from "./Frise.svelte";
  import Heures from "./Heures.svelte";
  import { suivreCles } from "./cles.ts";
  import { bouleverser } from "./clics.ts";
  import { ABSENT, changerBord, lignes, utiles, type Ligne } from "./outils.ts";
  import { garder, gardes } from "./gardes.ts";

  interface Props { ouvert: MoisOuvert; jour: Jour; ligne: Ligne; large: boolean; /** Place le foyer après une modification : sélecteur dans la fiche. */ onfoyer: (vers: string) => void }
  const { ouvert, jour, ligne, large, onfoyer }: Props = $props();
  const VIDE: Creneau = { arrivee: null, depart: null }, RANGS = ["horaire", "second horaire", "troisième horaire"] as const;

  const date = $derived<DateIso>(jour.date), nom = $derived(ligne.nom), p = $derived(ligne.presence), relais = $derived(p.qui.type === "relais"), lecture = $derived(ouvert.verrou !== null);
  const creneaux = $derived(p.absent ? [] : p.creneaux.length ? p.creneaux : [VIDE]), cles = suivreCles<Creneau>(), cle = $derived(cles(creneaux));
  /** Un horaire ajouté puis laissé vide ne se voit plus au retour sur ce jour ; il ressert au prochain ajout. */
  let ouverts = $state(false);
  const remplis = $derived(p.absent ? [] : utiles(creneaux)), montres = $derived(ouverts ? creneaux.map((c, rang) => ({ c, rang })) : remplis);
  const libre = $derived(creneaux.findIndex((c, rang) => c.arrivee === null && c.depart === null && !montres.some((x) => x.rang === rang)));
  /** Un jour férié n'a pas d'horaire habituel, mais ses heures types restent proposées. */
  const habituel = $derived(ligne.enfant ? horaireHabituel(ligne.enfant, date) : null), propose = $derived(ligne.enfant ? horaireType(ligne.enfant, date) : null);
  const defaut = $derived(p.absent ? null : defautPresence(p.creneaux));
  const calcul = $derived(abattementPresence(p, date, ouvert.reglages, ouvert.etat.dossier.enfants, ouvert.bareme));
  const pareil = $derived(habituel !== null && !p.absent && memesCreneaux(p.creneaux, [habituel]));
  const plage = (c: Creneau): string => `${c.arrivee === null ? "?" : heure(c.arrivee)} – ${c.depart === null ? "?" : heure(c.depart)}`;
  const etat = $derived(p.absent ? (p.motif === "inconnu" ? "autre" : p.motif) : "present");
  const info = $derived(calcul.etat === "ok" ? `${duree(calcul.minutes)} · ${montant(calcul.montant)}${calcul.majore ? " (salaire majoré)" : ""}`
    : calcul.etat === "absent" ? "Pas d'abattement ce jour-là" : calcul.etat === "sans-smic" ? "SMIC à renseigner dans les Paramètres" : defaut?.defaut === "depart-avant-arrivee" ? "Heure à corriger" : "Heure à compléter");
  const erreur = (rang: number): string | undefined =>
    defaut?.creneau !== rang ? undefined : defaut.defaut === "depart-avant-arrivee" ? "Le départ doit être après l'arrivée." : defaut.defaut === "chevauchement" ? "Cet horaire en recouvre un autre." : undefined;

  /** Une seule heure manque ou les deux : proposer l'habitude, si elle ne contredit pas l'heure déjà notée. */
  const manque = $derived.by((): { readonly texte: string; readonly c: Creneau; readonly champ: keyof Creneau } | null => {
    const c = creneaux[0], h = propose;
    if (!c || !h || remplis[0]?.rang !== 0 || h.arrivee === null || h.depart === null) return null;
    if (c.arrivee === null && c.depart === null) return { texte: `Horaire habituel : ${plage(h)}`, c: h, champ: "arrivee" };
    if (c.depart === null && c.arrivee !== null && h.depart > c.arrivee) return { texte: `Départ habituel : ${heure(h.depart)}`, c: { ...c, depart: h.depart }, champ: "depart" };
    if (c.arrivee === null && c.depart !== null && h.arrivee < c.depart) return { texte: `Arrivée habituelle : ${heure(h.arrivee)}`, c: { ...c, arrivee: h.arrivee }, champ: "arrivee" };
    return null;
  });

  const cibler = (rang: number, champ: keyof Creneau): string => `[data-champ="${ligne.cle}|${rang}|${champ}"] input`;
  const poser = (m: Mois, ctx: Contexte, rang: number, c: Creneau): Mois => changerBord(changerBord(m, ctx, { date, ligne: ligne.cle, rang, champ: "arrivee" }, c.arrivee), ctx, { date, ligne: ligne.cle, rang, champ: "depart" }, c.depart);

  function choisir(v: "present" | MotifEnfant): void {
    if (!peutQuitter()) return;
    if (v === "present") { const avant = gardes(p); ouvert.changer((m, ctx) => noterPresent(m, ctx, date, ligne.cible, avant)); return; }
    const heures = p.absent ? gardes(p) : p.creneaux;
    if (!ouvert.changer((m, ctx) => noterAbsent(m, ctx, date, ligne.cible, v), `${nom} : ${ABSENT[v]}.`)) return;
    const neuve = ouvert.mois.jours.find((j) => j.date === date);
    const ici = neuve && lignes(neuve, ouvert.etat.dossier.enfants).find((l) => l.cle === ligne.cle)?.presence;
    if (ici && heures) garder(ici, heures);
  }
  function remettre(c: Creneau): void {
    if (!peutQuitter()) return;
    bouleverser();
    const n = p.absent ? 0 : p.creneaux.length;
    ouvert.changer((m, ctx) => { let x = m; for (let i = n - 1; i > 0; i--) x = retirerCreneau(x, ctx, date, ligne.cible, i); return poser(x, ctx, 0, c); }, `${nom} : horaire habituel remis.`);
    onfoyer(cibler(0, "arrivee"));
  }
  function retirer(rang: number, i: number): void {
    if (!peutQuitter()) return;
    bouleverser();
    const c = creneaux[rang], rempli = c && (c.arrivee !== null || c.depart !== null);
    ouvert.changer((m, ctx) => retirerCreneau(m, ctx, date, ligne.cible, rang), rempli ? `${nom} : ${RANGS[i] ?? "horaire"} retiré.` : undefined);
    onfoyer(cibler(0, "arrivee"));
  }
  function ajouterHoraire(): void {
    if (!peutQuitter()) return;
    bouleverser();
    const neuf = libre < 0, n = neuf ? creneaux.length : libre;
    ouverts = true;
    if (neuf) ouvert.changer((m, ctx) => ajouterCreneau(m, ctx, date, ligne.cible));
    onfoyer(cibler(n, "arrivee"));
  }
  function proposer(): void {
    const m = manque; if (!m || !peutQuitter()) return;
    bouleverser();
    ouvert.changer((x, ctx) => poser(x, ctx, 0, m.c)); onfoyer(cibler(0, m.champ));
  }
  function retirerTout(): void {
    if (!peutQuitter()) return;
    bouleverser();
    ouvert.changer((m, ctx) => retirerPresence(m, ctx, date, ligne.cible), `${nom} : présence retirée.`);
    onfoyer("[data-titre]");
  }
</script>

<section class={["enfant", { manque: defaut !== null }]} style:--couleur={ligne.couleur} aria-label={nom} data-ligne={ligne.cle}>
  <div class="tete ilot">
    {#if p.qui.type === "relais" && !lecture}
      <div class="prenom" data-prenom={ligne.cle}><ChampTexte etiquette={`Prénom de l'enfant ${motsPonctuel(ouvert.etat.dossier.ficheEmployeur).en}`} etiquetteCachee exemple="Prénom" longueurMax={60} valeur={p.qui.prenom}
        onchange={(v) => { const c = ligne.cible; if (c.type === "relais") ouvert.changer((m, ctx) => nommerRelais(m, ctx, date, c.rang, v)); }} /></div>
    {:else}<h3>{nom}</h3>{/if}
    {#if lecture}<span class="note">{p.absent ? ABSENT[p.motif] : "présent"}</span>
    {:else if relais}<Bouton genre="discret" aria-label={`Retirer ${nom} de cette journée`} onclick={retirerTout}>Retirer</Bouton>
    {:else}<Segment legende={`${nom} ce jour-là`} valeur={etat} onchange={choisir}
      options={[{ valeur: "present", texte: "Présent" }, { valeur: "malade", texte: "Malade" }, { valeur: "conges", texte: "Congé" }, { valeur: "autre", texte: "Autre" }]} />{/if}
  </div>
  {#if large && !p.absent}<Frise {ouvert} {jour} {ligne} {habituel} {propose} {lecture} />{/if}
  <div class="corps">
    {#if lecture}
      {#if !p.absent}<p class="nombre lu">{remplis.map((x) => plage(x.c)).join(" puis ")}</p>{/if}
    {:else if !p.absent}
      <div class="horaires">
        {#each montres as { c: creneau, rang }, i (cle[rang] ?? 0)}
          <div class="horaire">
            {#if i}<div class="sous"><span>{i === 1 ? "Second horaire" : "Troisième horaire"}</span><Bouton genre="discret" aria-label={`Retirer le ${RANGS[i]} de ${nom}`} onclick={() => retirer(rang, i)}>Retirer</Bouton></div>{/if}
            <Heures nom={i ? `${nom}, ${RANGS[i]}` : nom} bord={{ date, ligne: ligne.cle, rang }} {creneau} habituel={rang ? null : propose} facultatif={!remplis.some((x) => x.rang === rang)} erreur={erreur(rang)}
              onheure={(champ, v) => { if (v === null) ouverts = true; ouvert.changer((m, ctx) => changerBord(m, ctx, { date, ligne: ligne.cle, rang, champ }, v)); }} />
          </div>
        {/each}
        {#if manque}<Bouton genre="principal" class="proposer" data-arret onclick={proposer}>{manque.texte}</Bouton>{/if}
      </div>
    {/if}
    <div class="pied">
      <span class="nombre info">{info}</span>
      {#if pareil}<span class="pareil"><Icone nom="valide" />Horaire habituel</span>{/if}
      {#if !lecture}
        {#if p.absent && relais}<Bouton genre="discret" onclick={() => { ouvert.changer((m, ctx) => noterPresent(m, ctx, date, ligne.cible)); onfoyer(cibler(0, "arrivee")); }}>Noter la présence</Bouton>{/if}
        {#if habituel && !p.absent && !pareil && !manque}{const h = $derived(habituel)}<Bouton genre="discret" aria-label={`${nom} : remettre l'horaire habituel, ${plage(h)}`} onclick={() => remettre(h)}>Remettre {plage(h)}</Bouton>{/if}
        {#if !p.absent && !defaut && montres.length < CRENEAUX_MAX && montres.length === remplis.length}
          <Bouton genre="discret" icone="plus" aria-label={`${nom} : ajouter un ${RANGS[montres.length]}`} onclick={ajouterHoraire}>{montres.length === 1 ? "Second horaire" : "Troisième horaire"}</Bouton>
        {/if}
        {#if !relais && !propose}<Bouton genre="discret" aria-label={`Retirer ${nom} de cette journée`} onclick={retirerTout}>Retirer</Bouton>{/if}
      {/if}
    </div>
  </div>
</section>

<style>
  .enfant{ container: carte / inline-size; background: var(--papier); border-radius: 1rem; min-width: 0; border: 3px solid transparent; }
  .enfant.manque{ border-color: var(--alerte); }
  .tete{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .3rem .5rem; margin: -3px -3px 0; padding: .45rem .5rem .45rem .95rem; background: var(--couleur); border-radius: 1rem 1rem 0 0; }
  .tete :global(label span){ padding-inline: .6rem; }
  .pied :global(.discret){ padding-inline: .35rem; }
  h3{ min-width: 0; overflow-wrap: anywhere; font-size: 1.12rem; }
  .prenom{ --trait-champ: var(--encre); flex: 1 1 8rem; max-width: 14rem; margin-left: -.35rem; }
  .note{ padding: .5rem; font-weight: 700; }
  .corps{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; padding: .6rem .65rem .45rem; }
  .lu{ font-weight: 800; font-size: 1.06rem; }
  .horaires, .horaire{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; }
  .sous{ display: flex; align-items: center; justify-content: space-between; border-top: 1px solid var(--trait); padding-top: .2rem; font-weight: 700; font-size: var(--t-petit); }
  .pied{ display: flex; flex-wrap: wrap; align-items: center; gap: 0 .7rem; min-height: 2.6rem; font-size: var(--t-petit); }
  .info{ margin-right: auto; font-weight: 650; }
  .pareil{ display: inline-flex; align-items: center; gap: .3rem; color: var(--ok); font-weight: 700; }
  @container carte (min-width: 37rem){
    .corps{ grid-template-columns: auto minmax(0, 1fr); align-items: end; gap: .5rem 1.4rem; padding: .7rem 1.1rem .7rem; }
    .horaires{ justify-items: start; }
    .horaire{ width: 21.5rem; }
    .pied{ justify-content: end; grid-column: -2; }
    .info{ margin-right: 0; }
  }
  @media (forced-colors: active){ .enfant{ border: 1px solid; } .enfant.manque{ border-width: 4px; } .tete{ margin: 0; } }
</style>
