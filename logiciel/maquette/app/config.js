

/* ============================================================================
   Configuration légale / paramètres de calcul
   ----------------------------------------------------------------------------
   Objectif :
   - Centraliser les valeurs "année → SMIC horaire brut" utilisées comme base
     de calcul de l’abattement (assistante maternelle).
   - Éviter toute dépendance réseau : aucune API, aucun scraping.
   - Permettre une mise à jour simple 1 fois par an.

   IMPORTANT :
   - Pour une année donnée, le calcul se base sur le SMIC horaire BRUT au 1er
     janvier de l’année concernée (valeur de référence).
   - Si l’année n’est pas renseignée ici, l’application demandera une saisie
     manuelle (mais restera utilisable).
   ========================================================================== */

/**
 * Configuration globale exposée via window.ABMAT_CONFIG
 * (simple, lisible, sans bundler).
 */
window.ABMAT_CONFIG = {
  /**
   * Coefficient "standard" le plus courant : 3 × SMIC horaire brut.
   * (On le garde en paramètre pour être souple si besoin un jour.)
   */
  coefficient: 3,

  /**
   * Nombre maximum d'enfants présents EN MÊME TEMPS (agrément) — contrôlé
   * par calc.maxSimultaneous, pas par le nombre d'enfants dans la journée.
   */
  maxChildrenAtOnce: 4,

  /**
   * Heures supplémentaires (règle validée le 2026-09-29, cf.
   * docs/spec-heures-supplementaires.md) : au-delà de 10 h de journée
   * (enfants + réunions), toute demi-heure commencée est due.
   */
  overtime: {
    dailyThresholdMinutes: 600,
    roundingStepMinutes: 30
  },

  /**
   * Fiche de présence du CCAS, photographiée puis redressée (paysage) : un
   * jour par colonne, recto du 1er au 15 (15 colonnes), verso du 16 à la fin
   * (16 colonnes). Place des colonnes des jours dans la largeur de la photo,
   * et haut du tableau sous le titre, dans sa hauteur (mesurés sur une vraie
   * fiche le 2026-09-29) : « Vérifier le mois » zoome sur les colonnes de la
   * semaine. À ajuster si le modèle de fiche change.
   */
  attendanceSheet: {
    daysLeft: 0.21,
    daysRight: 0.94,
    tableTop: 0.05,
    columns: { recto: 15, verso: 16 }
  },

  /**
   * Table des SMIC horaires BRUTS au 1er janvier, par année.
   * Clé = année (nombre), valeur = SMIC horaire brut (nombre).
   *
   * À mettre à jour en début d’année :
   * - ajouter une ligne 2026: XX.XX
   * - conserver les anciennes années (utile pour justificatifs / archives)
   */
  smic_horaire_brut: {
    2023: 11.27,
    2024: 11.65,
    2025: 11.88,
    2026: 12.02
  }
};

/**
 * Retourne le SMIC horaire brut pour une année.
 * @param {number} year
 * @returns {number|null}
 */
window.ABMAT_CONFIG.getSmicHoraireBrut = function getSmicHoraireBrut(year) {
  const y = Number(year);
  if (!Number.isFinite(y)) return null;
  const v = window.ABMAT_CONFIG.smic_horaire_brut[y];
  return (typeof v === "number" && Number.isFinite(v)) ? v : null;
};

/**
 * Calcule le forfait journalier (par enfant) à partir du SMIC horaire brut.
 * Arrondi à 2 décimales.
 *
 * @param {number} smic - SMIC horaire brut
 * @param {number} coefficient - généralement 3
 * @returns {number}
 */
// SMIC en vigueur le jour de l'accueil (toujours change un 1er du mois).
window.ABMAT_CONFIG.smic_periodes = [["2024-11", 11.88], ["2026-01", 12.02], ["2026-06", 12.31], ["2026-12", 12.51]];
window.ABMAT_CONFIG.smicDuMois = function smicDuMois(year, monthIndex) {
  const ym = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  let v = null;
  window.ABMAT_CONFIG.smic_periodes.forEach(([from, smic]) => { if (from <= ym) v = smic; });
  return v;
};

window.ABMAT_CONFIG.computeForfaitJourFromSmic = function computeForfaitJourFromSmic(smic, coefficient) {
  const s = Number(smic);
  const c = Number(coefficient);
  if (!Number.isFinite(s) || !Number.isFinite(c)) return 0;
  // Arrondi à 2 décimales (euros)
  return Math.round((s * c) * 100) / 100;
};

/**
 * Formate un montant en euros au format français (2 décimales).
 * @param {number} amount
 * @returns {string}
 */
window.ABMAT_CONFIG.formatEuro = function formatEuro(amount) {
  const n = Number(amount);
  const safe = Number.isFinite(n) ? n : 0;
  return safe.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
};