<script lang="ts">
  /** Le mois comme la fiche papier de la crèche : un jour par colonne, arrivée et départ de chaque enfant en lignes. */
  import { tick, untrack } from "svelte";
  import { retirerAbsences } from "../../../core/absences.ts";
  import { datesDuMois, jourSemaine } from "../../../core/calendrier.ts";
  import { defautDe } from "../../../core/controles.ts";
  import { identique, jourDu } from "../../../core/contexte.ts";
  import { journeeHabituelle, noterSansAccueil } from "../../../core/jour.ts";
  import type { Creneau, MotifSansAccueil } from "../../../core/modele.ts";
  import { pointsACompleter, type Point } from "../../../core/mois.ts";
  import type { DateIso, Id, Minutes } from "../../../core/types.ts";
  import { Fenetre, Icone, Segment, peutQuitter } from "../../composants/index.ts";
  import { dateLongue, de, heure, moisAnnee } from "../../formats.ts";
  import FicheJour from "../jour/FicheJour.svelte";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { secondClic } from "./clic.ts";
  import { motsPonctuel } from "../../../employeurs/mots.ts";
  import CaseSaisie from "./CaseSaisie.svelte";
  import { figer } from "./figer.svelte.ts";
  import FinPresences from "./FinPresences.svelte";
  import { celluleDe, creerColonnes, ecrireCase, etatEnMots, jourCourt, joursMontres, lignes as lignesDe, lireCase, lireCode, MOTIFS, MOTIFS_ENFANT, raison, textePoint, texteCreneau, titreJour, type Cellule, type Colonne, type Ligne, type Valeur } from "./grille.ts";
  import MoisVide from "./MoisVide.svelte";
  import ViderMois from "./ViderMois.svelte";

  const { ouvert }: { ouvert: MoisOuvert } = $props();
  type Plage = "debut" | "fin" | "mois";
  const CHAMPS = ["arrivee", "depart"] as const, POINTS_MONTRES = 4, id = $props.id();
  /** Numéros de ligne pour les flèches : titre du jour, assistante maternelle, enfants, puis les lignes des modules et « Remplir ». */
  const R_JOUR = 0, R_MATERNELLE = 1, R_ENFANTS = 2, R_MODULES = 800, R_REMPLIR = 901;

  const mois = $derived(ouvert.mois), enfants = $derived(ouvert.etat.dossier.enfants), aujourdhui = $derived(ouvert.ctx.aujourdhui), verrou = $derived(ouvert.verrou);
  const weekends = $derived(ouvert.etat.modules.permet("week-end")), duMois = $derived(datesDuMois(ouvert.annee, ouvert.numero)), dates = $derived(joursMontres(mois, duMois, enfants, weekends, ouvert.etat.modules.aUnHoraire, ouvert.jour));
  /** Même borne que l'en-tête : la journée en cours et les suivantes ne sont pas des oublis. */
  const limite = $derived(aujourdhui);
  const points = $derived(verrou ? [] : pointsACompleter(mois, enfants, limite));
  const liste = figer(() => points);
  const moitie = (d: DateIso): Plage => (Number(d.slice(8)) <= 15 ? "debut" : "fin");
  /** À l'ouverture d'un mois : la moitié du jour choisi, sinon du premier point à compléter, sinon d'aujourd'hui. */
  let plage = $derived.by<Plage>(() => { void ouvert.cle; return untrack(() => moitie(ouvert.jour ?? points[0]?.date ?? (aujourdhui.startsWith(ouvert.cle) ? aujourdhui : dates[0] ?? aujourdhui))); });
  let toutVoir = $derived.by(() => { void ouvert.cle; return false; });
  /** Relais dont la dernière présence vient d'être effacée : la ligne reste, avec le clavier dedans. */
  let gardes = $derived.by<ReadonlyMap<string, string>>(() => { void ouvert.cle; return new Map(); });

  const calculer = creerColonnes(), lecteur = $derived({ enfants, aUnHoraire: ouvert.etat.modules.aUnHoraire });
  const colonnes = $derived(calculer(mois, dates.filter((d) => plage === "mois" || moitie(d) === plage), lecteur, limite, weekends));
  /** Lignes des modules actifs : leurs horaires (les réunions), puis leurs résultats jour par jour. */
  const horaires = $derived(ouvert.etat.modules.horaires), notes = $derived(ouvert.etat.modules.notes(ouvert)), aRemplir = $derived(!verrou && colonnes.some((c) => c.etat === "a-remplir"));
  let avant: readonly Ligne[] = [];
  const lignes = $derived.by(() => { const l = lignesDe(mois, dates, enfants, gardes); if (!identique(l, avant)) avant = l; return avant; });
  const entier = $derived(plage === "mois");
  const nombre = (p: Plage): string => { const n = new Set(liste.valeur.filter((x) => moitie(x.date) === p).map((x) => x.date)).size; return n ? ` · ${n} à compléter` : ""; };
  const plages = $derived([{ valeur: "debut" as const, texte: `1–15${nombre("debut")}` }, { valeur: "fin" as const, texte: `16–${duMois.length}${nombre("fin")}` }, { valeur: "mois" as const, texte: "Mois entier" }]);

  /** Début de semaine : un trait à gauche, sauf en première colonne. */
  const lundi = (c: Colonne): boolean => jourSemaine(c.date) === 0 && c !== colonnes[0];

  let zone: HTMLElement | undefined = $state(), table: HTMLTableElement | undefined = $state();
  let fiche = $state(false);

  // ---------------------------------------------------------------- Écrire
  const horaire = (m: Minutes): string => (entier ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : heure(m)); // plus étroit
  const montrer = (v: Valeur): string => (typeof v === "string" ? MOTIFS_ENFANT[v].code : horaire(v));
  function saisir(l: Ligne, c: Colonne, champ: keyof Creneau, v: Valeur | null): void {
    const x = celluleDe(c, l), autre = champ === "arrivee" ? "depart" : "arrivee", jour = `${l.nom}, ${dateLongue(c.date)}`;
    if (!l.enfant) gardes = new Map(gardes).set(l.cle, l.nom);
    const phrase = typeof v === "string" ? `${jour} : ${MOTIFS_ENFANT[v].nom}.` : v !== null || x.genre === "fiche" ? undefined : x.motif ? `${jour} : absence retirée.` : x[autre] === null ? `${jour} : présence retirée.` : undefined;
    ouvert.changer(ecrireCase(l, c.date, champ, v), phrase);
  }
  function noterCode(d: DateIso, motif: MotifSansAccueil | null): void {
    if (motif) { ouvert.changer((m, ctx) => noterSansAccueil(m, ctx, d, motif), `${titreJour(d)} : ${MOTIFS[motif].nom}.`); return; }
    // Le jour sort aussi de la période prévue, sinon l'absence reviendrait.
    const r = retirerAbsences(ouvert.etat.dossier.mois, ouvert.ctx, [d], () => crypto.randomUUID() as Id);
    ouvert.changerEnsemble({ mois: r.mois, absences: r.absences }, `${titreJour(d)} : horaires habituels rétablis.`);
  }
  async function remplir(d: DateIso): Promise<void> {
    if (ouvert.changer((m, ctx) => journeeHabituelle(m, ctx, d), "Horaire habituel appliqué. À comparer avec la fiche de présence.")) await allerJour(d);
  }

  // ---------------------------------------------------------------- Textes incompris : un seul message pour toutes les cases
  interface Signal { readonly cle: string; readonly texte: string; readonly nom: string; readonly maternelle: boolean; readonly annuler: () => void }
  let signaux = $state.raw<readonly Signal[]>([]);
  const signaler = (cle: string, nom: string, maternelle: boolean) => (texte: string | null, annuler: () => void): void => { signaux = [...signaux.filter((s) => s.cle !== cle), ...(texte === null ? [] : [{ cle, texte, nom, maternelle, annuler }])]; };
  const signal = $derived(signaux[0]);

  // ---------------------------------------------------------------- Se déplacer au clavier
  const cases = (): HTMLElement[] => [...(table?.querySelectorAll<HTMLElement>("[data-rang]") ?? [])];
  const lieu = (e: HTMLElement) => ({ jour: Number(e.dataset["date"]?.slice(8)), rang: Number(e.dataset["rang"]) });
  const ordre = (e: HTMLElement): number => { const l = lieu(e); return l.jour * 1000 + l.rang; };
  const plusProche = (l: readonly HTMLElement[], mesure: (e: HTMLElement) => number, ici: number, sens: 1 | -1): HTMLElement | undefined =>
    l.filter((e) => (mesure(e) - ici) * sens > 0).sort((a, b) => (mesure(a) - mesure(b)) * sens)[0];
  const etapes = (): HTMLElement[] => cases().filter((e) => e.dataset["etape"]);

  /** Fin d'une moitié du mois : on passe à l'autre sans lâcher le clavier. */
  const autreMoitie = (sens: 1 | -1): Plage | null => (sens > 0 ? (plage === "debut" ? "fin" : null) : plage === "fin" ? "debut" : null);
  async function franchir(sens: 1 | -1, rang: number | null): Promise<void> {
    const vers = autreMoitie(sens);
    if (!vers || !peutQuitter(zone)) return;
    plage = vers; await tick();
    const l = (rang === null ? etapes() : cases().filter((e) => lieu(e).rang === rang)).sort((a, b) => (ordre(a) - ordre(b)) * sens);
    (l[0] ?? etapes()[0] ?? cases()[0])?.focus();
  }
  async function clavier(e: KeyboardEvent): Promise<void> {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-rang]") : null;
    if (!el || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
    const ici = ordre(el), { jour, rang } = lieu(el), sens = e.key === "ArrowUp" || e.key === "ArrowLeft" || (e.shiftKey && (e.key === "Tab" || e.key === "Enter")) ? -1 : 1;
    if (e.key === "Tab" || (e.key === "Enter" && el instanceof HTMLInputElement)) {
      // Jour par jour, en colonne. Aux deux bouts du tableau, Tab en sort normalement.
      const reste = plusProche(etapes(), ordre, ici, sens);
      if (!reste && !autreMoitie(sens)) return;
      e.preventDefault(); await tick(); // la case quittée vient peut-être de changer la colonne
      const suite = plusProche(etapes(), ordre, ici, sens);
      if (suite) suite.focus(); else await franchir(sens, null);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault(); await tick();
      plusProche(cases().filter((x) => lieu(x).jour === jour), ordre, ici, sens)?.focus();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault(); await tick();
      const suite = plusProche(cases().filter((x) => lieu(x).rang === rang), ordre, ici, sens);
      if (suite) suite.focus(); else await franchir(sens, rang);
    }
  }
  /** Un seul arrêt de Tab pour tout le tableau : la dernière case visitée, sinon la première à remplir. */
  function arret(e: HTMLElement | undefined): void {
    for (const x of cases()) if (x.tabIndex === 0 && x !== e) x.tabIndex = -1;
    if (e) e.tabIndex = 0;
  }
  $effect(() => { void [colonnes, lignes, verrou]; if (!cases().some((e) => e.tabIndex === 0)) arret(etapes()[0] ?? cases()[0]); });
  function entrer(e: FocusEvent): void {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-rang]") : null;
    if (!el) return;
    arret(el);
    const c = colonnes.find((x) => x.date === el.dataset["date"]);
    if (c && ouvert.jour !== c.date) ouvert.jour = c.date;
  }

  // ---------------------------------------------------------------- Points à compléter, fiche du jour
  async function allerJour(d: DateIso, rang?: number): Promise<void> {
    if (!entier && plage !== moitie(d)) { if (!peutQuitter(zone)) return; plage = moitie(d); }
    await tick();
    const l = cases().filter((e) => e.dataset["date"] === d);
    (l.find((e) => lieu(e).rang === rang) ?? l.find((e) => e.dataset["etape"]) ?? l[0])?.focus();
  }
  function ouvrirFiche(d: DateIso): void { if (!peutQuitter(zone)) return; ouvert.jour = d; fiche = true; }
  async function fermerFiche(): Promise<void> {
    fiche = false; await tick();
    if (document.activeElement === document.body && ouvert.jour) await allerJour(ouvert.jour);
  }
  function traiter(p: Point): void {
    if (p.type === "jour-vide") { void remplir(p.date); return; }
    const l = lignes.findIndex((x) => x.cle === (p.qui.type === "enfant" ? p.qui.enfant : `relais:${p.qui.prenom.trim().toLowerCase()}`)), ligne = lignes[l], c = calculer(mois, [p.date], lecteur, limite, weekends)[0];
    const x = ligne && c ? celluleDe(c, ligne) : null;
    if (!x || x.genre === "fiche") ouvrirFiche(p.date); else void allerJour(p.date, R_ENFANTS + l * 2 + (x.manque.arrivee ? 0 : 1));
  }
  const actionPoint = (p: Point): string => (p.type === "jour-vide" ? "Appliquer l'horaire habituel" : p.defaut === "arrivee-manquante" || p.defaut === "depart-manquant" || p.defaut === "horaire-vide" ? "Saisir l'heure" : "Corriger");
  const pluriels = (x: Extract<Cellule, { genre: "fiche" }>): string => `${x.horaires.length} fois`;
</script>

{#snippet rien(c: Colonne)}<td class={[c.etat === "repos" ? "repos" : c.etat === "ferie" ? "ferie" : c.etat === "sans-accueil" ? "absente" : c.etat === "a-remplir" && c.aCompleter ? "oubli" : "", { lundi: lundi(c) }]}></td>{/snippet}

{#if !mois.jours.length}<MoisVide {ouvert} />{:else}
<div class="vue" bind:this={zone}>
  <Segment legende="Partie du mois" valeur={plage} options={plages} onchange={(p) => { if (peutQuitter(zone)) plage = p; }} />
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions (déplacements entre les cases, qui sont de vrais champs) -->
  <div class="defile">
    <table class={["nombre", { entier, sept: weekends }]} bind:this={table} onkeydown={clavier} onfocusin={entrer} aria-describedby={verrou ? undefined : `${id}-aide`}>
      <caption class="lecteur">Présences {de(moisAnnee(ouvert.annee, ouvert.numero))}, {entier ? "mois entier" : plage === "debut" ? "du 1er au 15" : `du 16 au ${duMois.length}`}</caption>
      <colgroup><col class="l-nom" /><col class="l-champ" />{#each colonnes as c (c.date)}<col class={{ etroite: c.etat === "repos" }} />{/each}</colgroup>
      <thead>
        <tr>
          <td colspan="2" class="coin"></td>
          {#each colonnes as c (c.date)}
            <th scope="col" class={{ lundi: lundi(c), alerte: c.aCompleter, repos: c.etat === "repos", choisi: ouvert.jour === c.date }}>
              {#if c.etat === "repos"}<span class="petit">{c.numero}</span>
              {:else}
                {const etat = $derived(etatEnMots(c))}
                <button type="button" tabindex="-1" data-rang={R_JOUR} data-date={c.date} title={c.ferie ?? "Ouvrir la journée"} aria-label={`Ouvrir ${dateLongue(c.date)}${etat ? `, ${etat}` : ""}`} onclick={() => ouvrirFiche(c.date)}>
                  <small>{entier ? jourCourt(c.date).slice(0, 2) : jourCourt(c.date)}</small><b>{c.numero}</b>
                </button>
              {/if}
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        <tr class="fin">
          <th scope="row" colspan="2" class="nom">{entier ? "Ass. mat." : "Ass. maternelle"}</th>
          {#each colonnes as c (c.date)}
            {#if c.etat === "repos"}{@render rien(c)}
            {:else if c.etat === "ferie"}<td class={["ferie", { lundi: lundi(c) }]}><small class="pastille">Férié</small></td>
            {:else}
              <td class={{ lundi: lundi(c), absente: c.motif, oubli: c.etat === "a-remplir" && c.aCompleter }}>
                {#if verrou}{#if c.motif}<b class="pastille">{MOTIFS[c.motif].code}</b>{/if}
                {:else}
                  {const nom = $derived(`Absence de l'assistante maternelle, ${dateLongue(c.date)}`)}
                  <div class="code" title={c.motif ? MOTIFS[c.motif].nom : undefined}>
                    <CaseSaisie nom={c.motif ? `${nom}, ${MOTIFS[c.motif].nom}` : nom} valeur={c.motif} lire={lireCode} ecrire={(m) => MOTIFS[m].code} onchange={(m) => noterCode(c.date, m)}
                      onsignal={signaler(`${c.date}-m`, nom, true)} rang={R_MATERNELLE} date={c.date} decritPar={`${id}-erreur`} />
                  </div>
                {/if}
              </td>
            {/if}
          {/each}
        </tr>
      </tbody>
      {#each lignes as l, i (l.cle)}
        <tbody class="enfant" style:--k={l.couleur}>
          {#each CHAMPS as champ, j (champ)}
            <tr class={{ fin: j === 1 }}>
              {#if j === 0}<th scope="rowgroup" rowspan="2" class="nom fin"><span>{l.nom}</span>{#if !l.enfant}<small>{motsPonctuel(ouvert.etat.dossier.ficheEmployeur).court}</small>{/if}</th>{/if}
              <th scope="row" class="champ">{champ === "arrivee" ? "Arrivée" : "Départ"}</th>
              {#each colonnes as c (c.date)}
                {const x = $derived(celluleDe(c, l))}
                {#if c.etat !== "ouvert"}{@render rien(c)}
                {:else if x.genre === "fiche"}
                  {#if j === 0}
                    <td rowspan="2" class={["fin", { lundi: lundi(c), manque: x.manque, modifie: !x.manque }]}>
                      <button type="button" class="plusieurs" tabindex="-1" data-rang={R_ENFANTS + i * 2} data-date={c.date} data-etape="true" aria-label={`${l.nom}, ${dateLongue(c.date)} : ${x.horaires.join(", ")}${x.manque ? ", à compléter" : ""}. Ouvrir la journée`} onclick={() => ouvrirFiche(c.date)}>
                        {#if entier}{pluriels(x)}{:else}{#each x.horaires as t, n (n)}<span>{t}</span>{/each}{/if}
                      </button>
                    </td>
                  {/if}
                {:else}
                  {const v = $derived(x.motif ? (j === 0 ? x.motif : null) : x[champ])}
                  <td class={{ lundi: lundi(c), "enfant-absent": x.motif, manque: x.manque[champ], modifie: !x.motif && !x.manque[champ] && x.modifie[champ] }} title={x.motif ? `${l.nom} : ${MOTIFS_ENFANT[x.motif].nom}` : undefined}>
                    {#if verrou}{v === null ? "" : montrer(v)}
                    {:else}
                      {const nom = $derived(`${l.nom}, ${dateLongue(c.date)}, ${champ === "arrivee" ? "arrivée" : "départ"}`)}
                      <CaseSaisie nom={`${nom}${x.motif ? `, ${MOTIFS_ENFANT[x.motif].nom}` : x.manque[champ] ? ", à compléter" : x.modifie[champ] ? ", modifié" : ""}`} valeur={v} lire={lireCase} ecrire={montrer} onchange={(n) => saisir(l, c, champ, n)}
                        onsignal={signaler(`${c.date}-${l.cle}-${champ}`, nom, false)} rang={R_ENFANTS + i * 2 + j} date={c.date} etape attendue={x.manque[champ]} decritPar={`${id}-erreur`} />
                    {/if}
                  </td>
                {/if}
              {/each}
            </tr>
          {/each}
        </tbody>
      {/each}
      {#if horaires.length || notes.length || aRemplir}<tbody>
        {#each horaires as h, k (h.id)}
          <tr>
            <th scope="row" colspan="2" class="nom">{h.nom}</th>
            {#each colonnes as c (c.date)}
              {const note = $derived(jourDu(mois, c.date))} {const l = $derived(note ? h.lire(note) : [])}
              {#if c.etat !== "ouvert"}{@render rien(c)}
              {:else}
                <td class={{ lundi: lundi(c), manque: c.date < limite && l.some(defautDe) }}>
                  {#if l.length}<button type="button" class="plusieurs" tabindex="-1" data-rang={R_MODULES + k} data-date={c.date} aria-label={`${h.nom}, ${dateLongue(c.date)} : ${l.map(texteCreneau).join(", ")}. Ouvrir la journée`} onclick={() => ouvrirFiche(c.date)}>{#if entier}{l.length} fois{:else}{#each l as t, n (n)}<span>{texteCreneau(t)}</span>{/each}{/if}</button>
                  {:else if !verrou}<button type="button" class="plus" tabindex="-1" data-rang={R_MODULES + k} data-date={c.date} title={h.phrases.ajouter} aria-label={`${h.phrases.ajouter}, ${dateLongue(c.date)}`} onclick={() => ouvrirFiche(c.date)}><Icone nom="plus" /></button>{/if}
                </td>
              {/if}
            {/each}
          </tr>
        {/each}
        {#each notes as x (x.id)}
          <tr><th scope="row" colspan="2" class="nom">{x.titre}</th>{#each colonnes as c (c.date)}{const t = $derived(x.notes.get(c.date)?.court)}{#if t}<td class={{ lundi: lundi(c) }}><b>{t}</b></td>{:else}{@render rien(c)}{/if}{/each}</tr>
        {/each}
        {#if aRemplir}
          <tr>
            <th scope="row" colspan="2" class="nom">Rien de noté</th>
            {#each colonnes as c (c.date)}
              {#if c.etat === "a-remplir"}
                <td class={{ lundi: lundi(c), oubli: c.aCompleter }}><button type="button" class="remplir" tabindex="-1" data-rang={R_REMPLIR} data-date={c.date} data-etape="true" title="Appliquer l'horaire habituel" aria-label={`Remplir avec l'horaire habituel, ${dateLongue(c.date)}`} onclick={() => { void remplir(c.date); }}>{#if entier}<Icone nom="plus" />{:else}Remplir{/if}</button></td>
              {:else}{@render rien(c)}{/if}
            {/each}
          </tr>
        {/if}
      </tbody>{/if}
    </table>
  </div>

  <div class={{ erreur: signal }} id={`${id}-erreur`} aria-live="assertive">
    {#if signal}<p><b>{signal.nom}</b> : « {signal.texte} » n'est pas compris. {raison(signal.texte, signal.maternelle)}</p><button type="button" onclick={() => signal.annuler()}>Annuler la frappe</button>{/if}
  </div>

  <div class="pied">
    <ul class="legende">
      <li><i class="modifie"></i>Modifié</li><li><i class="manque"></i>À compléter</li><li><i class="ferie"></i>Férié</li>
      <li><i class="absente"></i><span>Assistante maternelle : <b>CA</b> congés, <b>AM</b> arrêt maladie, <b>FO</b> formation, <b>RTT</b>, <b>AU</b> autre</span></li>
      <li><i class="enfant-absent"></i><span>Enfant : <b>EM</b> malade, <b>EC</b> en congé</span></li>
    </ul>
    {#if !verrou}<p id={`${id}-aide`} class="petit doux">Au clavier : 830 pour 8h30. Tab ou Entrée passe à la case suivante du même jour, les flèches vont partout, Échap annule la frappe.</p>{/if}
  </div>

  {#if liste.valeur.length}
    <ul class="points" aria-label="À compléter">
      {#each toutVoir ? liste.valeur : liste.valeur.slice(0, POINTS_MONTRES) as p, n (`${p.date}-${n}`)}
        <li><button type="button" onclick={(e) => { if (!secondClic(e)) traiter(p); }}><span><b>{titreJour(p.date)}</b> : {p.type === "jour-vide" ? "journée non saisie" : textePoint(p, enfants)}</span><span class="action">{actionPoint(p)}</span></button></li>
      {/each}
      {#if !toutVoir && liste.valeur.length > POINTS_MONTRES}<li><button type="button" onclick={() => { toutVoir = true; }}><span></span><span class="action">Voir les {liste.valeur.length - POINTS_MONTRES} autres</span></button></li>{/if}
    </ul>
  {:else}<FinPresences {ouvert} />{/if}
  <ViderMois {ouvert} />
</div>
{/if}

<Fenetre ouverte={fiche && ouvert.jour !== null} titre={ouvert.jour ? titreJour(ouvert.jour) : ""} large onfermer={() => { void fermerFiche(); }}>
  {#if ouvert.jour}<FicheJour {ouvert} date={ouvert.jour} large />{/if}
</Fenetre>

<style>
  .vue{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .8rem;
    /* Jetons absents de jetons.css : rayures d'un jour sans accueil, bleu d'un enfant absent. */
    --rayure: #dcd9e4; --absent: #d5dcfb;
    --l-nom: 5.2rem; --l-champ: 4rem; --h: 2rem; }
  @media (prefers-color-scheme: dark){ .vue{ --rayure: #574f6b; --absent: #38427a; } }

  /* Seul le tableau défile, jamais la page : jours et prénoms restent visibles. */
  .defile{ overflow: auto; max-height: max(22rem, calc(100vh - 6rem)); overscroll-behavior-x: contain; scroll-padding: 3.2rem .5rem .5rem calc(var(--l-nom) + var(--l-champ) + .3rem); }
  table{ width: 100%; min-width: 53rem; table-layout: fixed; border-collapse: separate; border-spacing: 0; line-height: 1.15; }
  .l-nom{ width: var(--l-nom); } .l-champ{ width: var(--l-champ); } .etroite{ width: 1.6rem; }
  th, td{ height: var(--h); padding: 0; border: solid var(--trait); border-width: 0 1px 1px 0; text-align: center; font-weight: 500; }
  thead th, thead td{ position: sticky; top: 0; z-index: 2; height: 2.9rem; background: var(--surface); border-right-color: transparent; border-bottom: 2px solid var(--encre); }
  thead .coin{ left: 0; z-index: 4; border-bottom-color: var(--trait); }
  .nom, .champ{ position: sticky; left: 0; z-index: 1; background: var(--surface); }
  .nom{ padding: 0 .5rem; text-align: left; font-weight: 700; overflow-wrap: anywhere; }
  .nom small{ display: block; font-size: var(--t-note); font-weight: 500; }
  .champ{ left: var(--l-nom); font-size: var(--t-note); }
  tr.fin > *, .nom.fin, td.fin{ border-bottom: 3px solid var(--surface); }
  .enfant .nom{ background: var(--k); color: #201b2e; }
  .enfant .champ{ background: color-mix(in oklab, var(--k) 32%, var(--papier)); }
  .enfant td{ background: color-mix(in oklab, var(--k) 10%, var(--papier)); }
  td b{ font-weight: 800; font-size: var(--t-petit); white-space: nowrap; }
  .choisi:not(.alerte, .repos){ background: var(--survol); }

  thead button{ display: grid; place-content: center; width: 100%; height: 100%; padding: 0; border: 0; background: transparent; line-height: 1.15; }
  thead small{ color: var(--doux); font-size: var(--t-note); font-weight: 500; }
  /* Le week-end n'est pas toujours montré : ce trait sépare les semaines, sur toute la hauteur. */
  :is(th, td).lundi{ border-left: 2px solid var(--doux); }
  thead .alerte{ box-shadow: inset 0 0 0 3px var(--alerte); }
  thead .alerte :is(small, b){ color: var(--alerte); }
  button:hover{ background: var(--survol); }
  table button:focus-visible{ outline-offset: -3px; box-shadow: none; }

  /* États d'une case. La couleur n'est jamais seule : gras, « ? », code ou rayures. */
  .enfant .modifie{ background: color-mix(in oklab, var(--k) 42%, var(--papier)); font-weight: 800; }
  .enfant .manque, td.manque{ background: var(--papier); box-shadow: inset 0 0 0 3px var(--alerte); }
  .enfant .enfant-absent{ background: var(--absent); font-weight: 800; }
  .oubli, .enfant .oubli{ background: color-mix(in oklab, var(--alerte) 14%, var(--papier)); }
  .repos, .enfant .repos, thead .repos{ background: var(--creux); color: var(--doux); border-color: var(--creux); }
  thead .repos{ border-bottom-color: var(--encre); }
  .ferie, .enfant .ferie{ background: repeating-linear-gradient(45deg, var(--rayure) 0 2px, var(--papier) 2px 8px); }
  .absente, .enfant .absente{ background: repeating-linear-gradient(-45deg, var(--rayure) 0 5px, var(--papier) 5px 10px); }
  @media (prefers-color-scheme: dark){ .enfant .modifie{ background: color-mix(in oklab, var(--k) 27%, var(--papier)); } .enfant .champ{ background: color-mix(in oklab, var(--k) 20%, var(--papier)); } }

  .code{ height: 100%; }
  .absente .code{ width: 2.9rem; height: 1.45rem; margin: auto; border-radius: .3rem; background: var(--papier); overflow: hidden; font-weight: 800; font-size: var(--t-petit); }
  .pastille{ padding: .1rem .3rem; border-radius: .3rem; background: var(--papier); font-size: var(--t-note); font-weight: 700; }
  .plusieurs, .plus, .remplir{ display: grid; place-content: center; width: 100%; height: 100%; min-height: var(--h); padding: 0; border: 0; background: transparent; font-size: var(--t-note); font-weight: 700; letter-spacing: -.02em; line-height: 1.2; }
  .plus{ opacity: 0; }
  td:hover > .plus, .plus:focus-visible{ opacity: 1; }
  .remplir{ color: var(--alerte); font-weight: 800; text-decoration: underline; text-underline-offset: .15em; }

  .entier{ min-width: 66rem; font-size: .77rem; letter-spacing: -.035em; }
  /* Sept jours par semaine : chaque colonne garde sa largeur, le tableau défile. */
  .sept{ min-width: 61rem; } .sept.entier{ min-width: 77rem; }
  .entier .etroite{ width: 1rem; }
  .entier :is(.nom, .champ){ font-size: .8rem; }
  .entier .nom{ padding-inline: .35rem; }
  .entier :is(thead small, td b, .code, .pastille, .plusieurs, .nom small){ font-size: .76rem; }
  .entier .repos .petit{ font-size: .7rem; letter-spacing: -.05em; }
  .entier .pastille{ padding-inline: 0; }
  .entier .absente .code{ width: 2rem; }
  .vue:has(.entier){ --l-nom: 3.7rem; --l-champ: 2.9rem; }

  .erreur{ position: sticky; bottom: .5rem; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .2rem 1rem; padding: .4rem .9rem; border: 2px solid var(--alerte); border-radius: var(--r-petit); background: var(--papier); }
  .erreur p{ color: var(--alerte); }
  .erreur button{ min-height: 44px; padding: 0 .6rem; border: 0; border-radius: var(--r-petit); background: transparent; font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
  .pied{ display: grid; gap: .4rem; }
  .legende, .points{ list-style: none; margin: 0; padding: 0; }
  .legende{ display: flex; flex-wrap: wrap; gap: .3rem 1.1rem; font-size: var(--t-petit); color: var(--doux); }
  .legende li{ display: flex; align-items: center; gap: .4rem; }
  .legende i{ flex: none; width: 1.1rem; height: 1.1rem; border: 1px solid var(--trait-champ); border-radius: .25rem; }
  .legende .modifie{ background: linear-gradient(90deg, var(--enfant-0) 50%, var(--enfant-1) 50%); }
  .legende .manque{ border: 3px solid var(--alerte); }
  .legende .enfant-absent{ background: var(--absent); }
  .points{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(24rem, 100%), 1fr)); gap: .5rem; }
  .points button{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .1rem 1rem; width: 100%; min-height: var(--cible); padding: .4rem .8rem; border: 2px solid var(--alerte); border-radius: var(--r-petit); background: var(--papier); text-align: left; }
  .points button:hover{ background: var(--surface-2); }
  .action{ color: var(--alerte); font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }

  @media (forced-colors: active){
    .modifie{ outline: 2px dotted CanvasText; outline-offset: -3px; }
    td.manque, thead .alerte, .oubli{ outline: 3px solid Highlight; outline-offset: -3px; }
    .enfant-absent{ outline: 1px dashed CanvasText; outline-offset: -3px; }
    .repos, .ferie, .absente, .legende i{ forced-color-adjust: none; }
    .repos, .ferie, .absente{ --rayure: GrayText; --papier: Canvas; --creux: Canvas; color: CanvasText; border-color: CanvasText; }
    .legende .modifie{ background: Canvas; outline: 2px dotted CanvasText; } .legende .enfant-absent{ background: Canvas; border: 1px dashed CanvasText; outline: 0; } .legende .manque{ border-color: Highlight; outline: 0; }
  }
</style>
