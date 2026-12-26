/* app/ctrl/faq.js — Aide (A.openHelp) : visite guidée et questions fréquentes, avec recherche.
   Chaque réponse peut ouvrir l'écran concerné. */
(function () {
  "use strict";
  const A = window.ABMAT.app;
  const R = window.ABMAT.render;
  const h = R.h;
  const F = R.fmt;
  const set = (k) => ["Ouvrir les paramètres", () => { A.openSettings(k); A.go("settings"); const el = document.getElementById(`set-${k}`); if (el) el.scrollIntoView({ block: "start" }); }];
  const entry = ["Ouvrir la saisie", () => A.openEntry()];
  const years = (v, t) => [t, () => A.openYear(A.yearToDeclare() || (A.toFinish()[0] || {}).year || new Date().getFullYear(), v)];
  const smic = () => A.forfait(new Date().getFullYear(), new Date().getMonth());

  // [question, réponse (paragraphes), lien, mots en plus pour la recherche]
  const FAQ = () => [
    ["Saisir le mois", [
      ["Un enfant est malade ou en congé : que noter ?", ["Cliquer sur le jour, puis, dans la carte de l'enfant : « Malade » ou « Congé ».", "Dans le tableau, le code se tape à la place de l'heure d'arrivée : EM (enfant malade) ou EC (enfant en congé). Pour plusieurs jours : « + Ajouter », puis « Une absence »."], entry, "absent absence"],
      ["Comment noter des congés, un arrêt maladie ou un RTT ?", ["Cliquer sur le jour, puis, en bas de la fiche : « Congés », « Arrêt maladie » ou « RTT ». La journée entière est alors sans accueil.", "Pour plusieurs jours : « + Ajouter », puis « Une absence ». Dans le tableau : CA, AM ou RTT sur la ligne « Ass. maternelle »."], set("me"), "vacances maladie"],
      ["Comment corriger une erreur ?", ["Cliquer sur le jour et retaper la bonne heure, ou tirer le bord de la barre. Le bouton « Annuler » retire la dernière saisie, puis la précédente.", "Au clavier : Ctrl+Z, ou Cmd+Z sur Mac."], entry, "annuler retour erreur tromper mauvaise case"],
      ["Un enfant part puis revient dans la journée ?", ["Cliquer sur le jour, puis « + Second horaire » dans la carte de l'enfant."], entry, "deux fois"],
      ["Un enfant est accueilli seulement quelques jours ?", ["C'est un accueil relais. Pour un jour : cliquer dessus, puis « Relais ». Pour plusieurs jours : « + Ajouter », puis « Un accueil relais ».", "L'enfant n'est pas ajouté à la liste des enfants accueillis."], entry, "remplacement relais"],
      ["Comment noter une réunion ?", ["Cliquer sur le jour, puis « Réunion », et indiquer le début et la fin. La durée s'ajoute aux heures supplémentaires."], entry, "formation soir"],
      ["Comment saisir un samedi ou un jour férié travaillé ?", ["Samedi : « + Ajouter », puis « Un samedi travaillé ».", "Jour férié : cliquer sur le jour, puis « Saisir une journée travaillée »."], entry, "week-end"],
      ["Comment régler une heure à la minute ?", ["Tirer le bord d'une barre avance par 5 minutes. Rester immobile un instant sans lâcher : le réglage passe à la minute. Ensuite, les boutons − et + ajustent d'une minute.", "Il est aussi possible de taper l'heure dans la fiche du jour : 745 donne 7h45."], entry, "tirer glisser souris minute barre"],
      ["Comment revenir à un mois plus ancien ?", ["Cliquer sur le nom du mois, en haut : les 12 mois s'affichent, et les flèches changent d'année."], entry, "mois précédent année ancien retour"],
      ["Quelle vue de saisie choisir ?", ["Ce sont les mêmes données. « Semaine par semaine » se compare à la fiche papier une semaine à la fois, et permet de s'arrêter en route.", "« Tableau » ressemble à la fiche papier, pratique pour taper vite. « Jour par jour » montre le calendrier du mois et une journée en grand."], entry, "vue affichage"]]],
    ["Salaire et clôture", [
      ["Quels montants recopier de la fiche de paie ?", ["Le net imposable, et non le montant versé sur le compte. Puis les indemnités d'entretien et de repas ; saisir 0 s'il n'y en a pas.", "Le document lui-même n'est pas à ajouter dans le logiciel : le conserver avec les autres papiers."], entry, "salaire net"],
      ["La fiche de paie n'est pas encore arrivée ?", ["Les présences peuvent être validées sans attendre. Le mois reste à finir et apparaît sur l'accueil."], null, "attente"],
      ["Que se passe-t-il quand un mois est clôturé ?", ["Il est verrouillé, pour éviter une modification accidentelle. Il compte alors pour la déclaration."], null, "clôturer verrouillé"],
      ["Comment corriger un mois clôturé ?", ["Années, puis le mois, puis « Rouvrir le mois ». Après la correction, il faut le clôturer de nouveau."], years("months", "Ouvrir les années"), "rouvrir modifier"]]],
    ["Calculs", [
      ["Qu'est-ce que l'abattement ?", ["Une somme retirée du revenu, qui réduit l'impôt. Pour chaque enfant et chaque jour de 8 h ou plus : 3 fois le SMIC horaire.", "En dessous de 8 h, il est réduit en proportion. « Voir le calcul », à l'étape Bilan, le détaille par enfant."], entry, "3 smic proportion definition"],
      ["Un jour sans enfant donne-t-il droit à l'abattement ?", ["Non. Enfant absent, congés, arrêt ou formation : le jour ne compte pas, même s'il est payé."], null, "absence congés"],
      ["Que veut dire « reste imposable » ?", ["Le salaire et les indemnités, moins l'abattement. Un mois peut être négatif : le calcul se fait sur l'année."], null, "négatif"],
      ["Comment sont comptées les heures supplémentaires ?", ["De la première arrivée au dernier départ, réunions ajoutées. Au-delà de 10 h dans la journée, toute demi-heure commencée compte.", "Ce total est donné pour information."], null, "sup dépassement"],
      ["Un enfant est en situation de handicap : l'abattement change-t-il ?", ["Si le salaire est majoré pour cet enfant, l'abattement est de 4 fois le SMIC au lieu de 3. Le réglage se fait pour chaque enfant, avec une date de début et, si besoin, de fin."], set("kids"), "majoré majoration 4 smic malade"],
      ["Les parents fournissent les repas : que changer ?", ["Le choix se fait pour chaque enfant, avec une date de début. Ces repas sont un avantage en nature : leur valeur s'ajoute au revenu à déclarer."], set("kids"), "repas nourriture"],
      ["Le SMIC a changé : que faire ?", ["Paramètres, partie « Logiciel » : « Mettre à jour automatiquement », ou ajouter le montant avec sa date d'effet. Les années déclarées ne changent pas."], set("app"), "augmentation taux"]]],
    ["Déclaration d'impôts", [
      ["Que répondre à une lettre de contrôle des impôts ?", ["Années, choisir l'année, puis « Justificatifs » et « Voir le dossier ». Il réunit les montants, la règle appliquée, le détail par enfant et par jour et la liste des fiches manquantes.", "Y joindre les fiches de paie et respecter le délai indiqué dans la lettre. En cas de doute, le service des impôts qui a écrit peut préciser les pièces attendues."], years("docs", "Voir les justificatifs"), "contrôle justificatif preuve lettre courrier dossier"],
      ["Pourquoi le montant baisse-t-il autant ?", ["C'est normal. La loi accorde aux assistantes maternelles un abattement pour chaque enfant et chaque jour d'accueil. Il est calculé sur les présences saisies, il ne s'agit pas d'une astuce."], null, "normal triche droit légal trop beau"],
      ["Quel montant faut-il saisir sur la déclaration ?", ["Un seul : l'abattement, en case 1GA ou 1HA. La page « Déclaration » donne le montant et la case."], years("declare", "Voir la déclaration"), "impots.gouv 1ga reporter mettre case"],
      ["1GA ou 1HA ?", ["1GA si l'assistante maternelle est le premier nom de la déclaration (déclarant 1), 1HA si elle est le second (déclarant 2)."], null, "case déclarant"],
      ["Le montant prérempli est différent de celui du logiciel ?", ["Comparer d'abord les fiches de paie avec les montants saisis chaque mois : « Synthèse mensuelle » les affiche tous. Si l'écart reste, demander à l'employeur."], years("months", "Voir la synthèse"), "écart erreur"],
      ["Comment imprimer ou garder un PDF ?", ["Années : « PDF de l'année », ou un mois puis « PDF du mois ». L'aperçu s'affiche avant d'imprimer."], years("months", "Ouvrir les années"), "imprimer pdf papier impression"],
      ["Combien de temps garder les fiches ?", ["Au moins 3 ans après la déclaration. Fiches de présence et fiches de paie : le papier reste l'original."], years("docs", "Voir les fiches de présence"), "conserver contrôle"]]],
    ["Enfants", [
      ["Comment ajouter un nouvel enfant ?", ["Paramètres, partie « Enfants accueillis » : « + Ajouter un enfant », puis ses horaires habituels. Les mois suivants se remplissent automatiquement."], set("kids"), "arrivée nouveau"],
      ["Les horaires d'un enfant changent ?", ["« Modifier les horaires », avec la date du changement. Les jours d'avant gardent les anciens horaires."], set("kids"), "planning"],
      ["Un enfant quitte l'accueil ?", ["« Fin d'accueil… », avec son dernier jour. Il est archivé ; ses présences sont conservées et l'accueil peut être réactivé."], set("kids"), "départ archiver"]]],
    ["Logiciel et données", [
      ["Où sont enregistrées les données ?", ["Sur cet ordinateur uniquement. La disquette, en haut, permet de faire une copie sur une clé USB, utile en cas de panne."], set("app"), "sauvegarde confidentialité"],
      ["Comment changer d'ordinateur ?", ["Sur l'ancien : la disquette, puis « Faire une copie » sur une clé USB. Sur le nouveau : installer le logiciel, puis « Ouvrir une copie »."], set("app"), "nouveau pc transférer"],
      ["Faut-il une connexion internet ?", ["Non, sauf pour chercher une mise à jour du logiciel ou du SMIC. Aucune donnée saisie n'est transmise."], null, "hors ligne"],
      ["Le texte est trop petit ?", ["Le bouton « Aa », en haut, propose trois tailles. Il permet aussi de couper les animations."], ["Changer la taille", () => A.textSizeSheet()], "agrandir lire vue"]]]
  ];

  const plain = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, " ");
  const STOP = "comment que quoi est les des une un le la de du je mon ma faire pour dans sur ce qui si me suis ai il elle mes ses quand c s j l d m qu ca et ou au aux en a on dois doit faut peux peut fait veut dire mettre mets met mais pas plus avec sa son se y sont etre avoir quel quelle quels quelles cela fais".split(" ");
  // Mots de tous les jours → mots de l'aide.
  const SAME = { betise: "erreur", bourde: "erreur", tromp: "erreur", rate: "erreur", effac: "erreur annuler", vacanc: "conges", impot: "declaration", impots: "declaration", combien: "montant", argent: "montant salaire", paye: "salaire paie", paie: "paie salaire", ordi: "ordinateur", pc: "ordinateur", photo: "fiche", scan: "fiche", bebe: "enfant", petit: "enfant", bloque: "verrouille", ferme: "cloture", perdu: "erreur sauvegarde", perdre: "sauvegarde", panne: "sauvegarde", grippe: "malade", lire: "texte", lunettes: "texte", ecrire: "noter" };
  const root = (w) => (w.length > 4 ? w.replace(/(ements|ement|ees|ee|es|er|e|s)$/, "") : w);
  const WORDS = (t) => plain(t).split(/[^a-z0-9]+/).filter((w) => w.length > 1);

  /** Classe les réponses : un mot du titre compte plus qu'un mot du texte ; un mot rare plus qu'un mot courant. */
  function rank(data, text) {
    const all = [];
    data.forEach(([cat, qs]) => qs.forEach((x) => all.push({ cat, x, q: WORDS(x[0]).map(root), k: WORDS(x[3] || "").map(root), a: WORDS(`${x[1].join(" ")} ${cat}`).map(root) })));
    const want = [];
    WORDS(text).filter((w) => !STOP.includes(w)).forEach((w) => { want.push([root(w), 1]); const s = SAME[w] || SAME[root(w)]; if (s) s.split(" ").forEach((v) => want.push([root(v), .8])); });
    if (!want.length) return null;
    const has = (l, w) => l.some((t) => t === w || (w.length > 3 && t.startsWith(w)) || (t.length > 3 && w.startsWith(t)));
    want.forEach((w) => { const n = all.filter((x) => has(x.q, w[0]) || has(x.k, w[0]) || has(x.a, w[0])).length; w[1] *= n ? Math.log(1 + all.length / n) : 0; });
    all.forEach((x) => { x.s = want.reduce((t, [w, p]) => t + p * (has(x.q, w) ? 3 : (has(x.k, w) ? 2.5 : (has(x.a, w) ? 1 : 0))), 0); });
    const best = Math.max(...all.map((x) => x.s));
    return best ? all.filter((x) => x.s >= best * .4).sort((a, b) => b.s - a.s).slice(0, 6) : [];
  }

  A.openHelp = function openHelp() {
    const list = h("div", { class: "faq" });
    const count = h("p", { class: "small muted", role: "status" });
    const input = h("input", { type: "search", id: "faq-q", autocomplete: "off", placeholder: "Rechercher : congés, repas, 1GA…", "aria-label": "Rechercher dans l'aide", on: { input: () => draw() } });
    const data = FAQ();
    const item = ([q, a, link], open) => h("details", { open }, [h("summary", { text: q }), h("div", null, [a.map((t) => h("p", { text: t })), link ? h("button", { type: "button", class: "lnk", text: link[0], on: { click: () => { R.closeSheet(); link[1](); } } }) : null])]);
    function draw() {
      R.clear(list);
      const hits = rank(data, input.value);
      count.textContent = "";
      if (hits && hits.length) { list.appendChild(h("section", null, [h("h4", { text: hits.length > 1 ? "Réponses les plus proches" : "Réponse" }), hits.map((r, k) => item(r.x, k === 0))])); return; }
      if (hits) count.textContent = "Aucune réponse à ces mots. Voici toutes les questions.";
      data.forEach(([cat, qs]) => list.appendChild(h("section", null, [h("h4", { text: cat }), qs.map((x) => item(x, false))])));
    }
    draw();
    R.openSheet({ title: "Aide", wide: true, body: [
      window.innerWidth < 700 ? h("p", { class: "small muted", text: "La visite guidée se fait sur ordinateur." }) : h("div", { class: "invite in-help" }, [h("div", null, [h("b", { text: "Visite guidée" }), h("span", { class: "muted", text: "5 minutes, sur un mois d'exercice. Les données réelles ne sont pas modifiées." })]), h("button", { type: "button", class: "btn btn-primary", id: "help-tour", text: "Commencer la visite", on: { click: () => A.tour.start() } })]),
      h("h3", { class: "faq-h", text: "Questions fréquentes" }), input, count, list] });
  };
})();
