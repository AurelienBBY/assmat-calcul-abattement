-- Version 1 des données.
-- Montants en centimes, heures en minutes depuis minuit, dates « AAAA-MM-JJ ».
-- « rang » : place dans la liste. Une case vide (NULL) veut dire « pas saisi », jamais zéro.

CREATE TABLE assistante (
  id        INTEGER PRIMARY KEY CHECK (id = 1),
  prenom    TEXT NOT NULL,
  nom       TEXT NOT NULL,
  employeur TEXT NOT NULL
) STRICT;
INSERT INTO assistante VALUES (1, '', '', '');

CREATE TABLE reglages (
  id                    INTEGER PRIMARY KEY CHECK (id = 1),
  taille_texte          TEXT NOT NULL CHECK (taille_texte IN ('normale', 'grande', 'tres-grande')),
  animations            INTEGER NOT NULL CHECK (animations IN (0, 1)),
  vue_saisie            TEXT NOT NULL CHECK (vue_saisie IN ('semaine', 'tableau', 'jour')),
  chercher_mises_a_jour INTEGER NOT NULL CHECK (chercher_mises_a_jour IN (0, 1))
) STRICT;
INSERT INTO reglages VALUES (1, 'normale', 1, 'semaine', 1);

CREATE TABLE smic_ajoute (
  rang             INTEGER PRIMARY KEY,
  du               TEXT NOT NULL CHECK (date(du) IS du),
  montant_centimes INTEGER NOT NULL CHECK (montant_centimes > 0)
) STRICT;

CREATE TABLE enfant (
  id           TEXT NOT NULL PRIMARY KEY CHECK (id <> ''),
  rang         INTEGER NOT NULL,
  prenom       TEXT NOT NULL,
  premier_jour TEXT CHECK (date(premier_jour) IS premier_jour),
  dernier_jour TEXT CHECK (date(dernier_jour) IS dernier_jour),
  ancien_id    TEXT, -- numéro dans l'ancien outil
  modifie_le   TEXT NOT NULL,
  supprime_le  TEXT
) STRICT;

-- Horaires habituels d'un enfant, à partir d'une date (NULL : depuis le début).
CREATE TABLE horaire (
  enfant TEXT NOT NULL REFERENCES enfant (id) ON DELETE CASCADE,
  rang   INTEGER NOT NULL,
  du     TEXT CHECK (date(du) IS du),
  PRIMARY KEY (enfant, rang)
) STRICT;

-- Pas de ligne : l'enfant ne vient pas ce jour-là.
CREATE TABLE horaire_jour (
  enfant          TEXT NOT NULL,
  rang            INTEGER NOT NULL,
  jour_semaine    INTEGER NOT NULL CHECK (jour_semaine BETWEEN 1 AND 5), -- 1 = lundi
  arrivee_minutes INTEGER CHECK (arrivee_minutes BETWEEN 0 AND 1439),
  depart_minutes  INTEGER CHECK (depart_minutes BETWEEN 0 AND 1439),
  PRIMARY KEY (enfant, rang, jour_semaine),
  FOREIGN KEY (enfant, rang) REFERENCES horaire (enfant, rang) ON DELETE CASCADE
) STRICT;

-- Périodes de salaire majoré et périodes où les repas sont fournis.
CREATE TABLE periode_enfant (
  enfant TEXT NOT NULL REFERENCES enfant (id) ON DELETE CASCADE,
  genre  TEXT NOT NULL CHECK (genre IN ('salaire-majore', 'repas-fournis')),
  rang   INTEGER NOT NULL,
  du     TEXT NOT NULL CHECK (date(du) IS du),
  au     TEXT CHECK (date(au) IS au),
  PRIMARY KEY (enfant, genre, rang)
) STRICT;

-- Absences de l'assistante maternelle sur plusieurs jours.
CREATE TABLE absence (
  id          TEXT NOT NULL PRIMARY KEY CHECK (id <> ''),
  rang        INTEGER NOT NULL,
  du          TEXT NOT NULL CHECK (date(du) IS du),
  au          TEXT NOT NULL CHECK (date(au) IS au),
  motif       TEXT NOT NULL CHECK (motif IN ('conges', 'arret', 'formation', 'rtt', 'autre')),
  modifie_le  TEXT NOT NULL,
  supprime_le TEXT
) STRICT;

CREATE TABLE annee (
  annee                 INTEGER PRIMARY KEY CHECK (annee BETWEEN 2000 AND 2100),
  rang                  INTEGER NOT NULL,
  declaree              INTEGER NOT NULL CHECK (declaree IN (0, 1)),
  regle_smic            TEXT NOT NULL CHECK (regle_smic IN ('janvier', 'jour')),
  smic_impose_centimes  INTEGER CHECK (smic_impose_centimes > 0),
  rtt_actif             INTEGER CHECK (rtt_actif IN (0, 1)), -- NULL : jamais réglé ; 0 : pas de RTT cette année-là
  rtt_jours             REAL CHECK (rtt_jours BETWEEN 0 AND 366),
  rtt_du                TEXT CHECK (date(rtt_du) IS rtt_du),
  rtt_au                TEXT CHECK (date(rtt_au) IS rtt_au),
  -- Montants au moment de la déclaration : ils font foi. NULL : pas déclarés.
  declare_recu_centimes            INTEGER CHECK (declare_recu_centimes >= 0),
  declare_abattement_centimes      INTEGER CHECK (declare_abattement_centimes >= 0),
  declare_reste_imposable_centimes INTEGER CHECK (declare_reste_imposable_centimes >= 0),
  modifie_le            TEXT NOT NULL,
  supprime_le           TEXT,
  CHECK ((rtt_actif IS NULL) = (rtt_du IS NULL) AND (rtt_actif IS NULL) = (rtt_au IS NULL)),
  CHECK (rtt_jours IS NULL OR rtt_actif IS NOT NULL),
  CHECK ((declare_recu_centimes IS NULL) = (declare_abattement_centimes IS NULL)
    AND (declare_recu_centimes IS NULL) = (declare_reste_imposable_centimes IS NULL))
) STRICT;

CREATE TABLE mois (
  annee                  INTEGER NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  mois                   INTEGER NOT NULL CHECK (mois BETWEEN 1 AND 12),
  rang                   INTEGER NOT NULL,
  net_imposable_centimes INTEGER CHECK (net_imposable_centimes >= 0),
  indemnites_centimes    INTEGER CHECK (indemnites_centimes >= 0),
  presences_validees     INTEGER NOT NULL CHECK (presences_validees IN (0, 1)),
  cloture                INTEGER NOT NULL CHECK (cloture IN (0, 1)),
  modifie_le             TEXT NOT NULL,
  supprime_le            TEXT,
  PRIMARY KEY (annee, mois)
) STRICT;

CREATE TABLE semaine_relue (
  annee INTEGER NOT NULL,
  mois  INTEGER NOT NULL,
  rang  INTEGER NOT NULL,
  lundi TEXT NOT NULL CHECK (date(lundi) IS lundi),
  PRIMARY KEY (annee, mois, rang),
  FOREIGN KEY (annee, mois) REFERENCES mois (annee, mois) ON DELETE CASCADE
) STRICT;

CREATE TABLE jour (
  date          TEXT NOT NULL PRIMARY KEY CHECK (date(date) IS date),
  annee         INTEGER NOT NULL,
  mois          INTEGER NOT NULL,
  rang          INTEGER NOT NULL,
  sans_accueil  TEXT CHECK (sans_accueil IN ('conges', 'arret', 'formation', 'rtt', 'autre', 'inconnu')),
  confirme      INTEGER NOT NULL CHECK (confirme IN (0, 1)), -- heures notées sur le moment
  UNIQUE (annee, mois, rang),
  FOREIGN KEY (annee, mois) REFERENCES mois (annee, mois) ON DELETE CASCADE,
  CHECK (substr(date, 1, 7) = printf('%04d-%02d', annee, mois))
) STRICT;

-- Un enfant accueilli (« enfant ») ou un relais occasionnel (« relais_prenom »), présent ou absent.
CREATE TABLE presence (
  id               INTEGER PRIMARY KEY,
  jour             TEXT NOT NULL REFERENCES jour (date) ON DELETE CASCADE,
  rang             INTEGER NOT NULL,
  enfant           TEXT REFERENCES enfant (id),
  relais_prenom    TEXT,
  relais_ancien_id TEXT,
  absent           INTEGER NOT NULL CHECK (absent IN (0, 1)),
  motif_absence    TEXT CHECK (motif_absence IN ('malade', 'conges', 'autre', 'inconnu')),
  UNIQUE (jour, rang),
  CHECK ((enfant IS NULL) <> (relais_prenom IS NULL)),
  CHECK (relais_ancien_id IS NULL OR relais_prenom IS NOT NULL),
  CHECK (absent = (motif_absence IS NOT NULL))
) STRICT;
CREATE INDEX presence_enfant ON presence (enfant);

CREATE TABLE creneau (
  presence        INTEGER NOT NULL REFERENCES presence (id) ON DELETE CASCADE,
  rang            INTEGER NOT NULL,
  arrivee_minutes INTEGER CHECK (arrivee_minutes BETWEEN 0 AND 1439),
  depart_minutes  INTEGER CHECK (depart_minutes BETWEEN 0 AND 1439),
  PRIMARY KEY (presence, rang)
) STRICT;

CREATE TABLE reunion (
  jour          TEXT NOT NULL REFERENCES jour (date) ON DELETE CASCADE,
  rang          INTEGER NOT NULL,
  debut_minutes INTEGER CHECK (debut_minutes BETWEEN 0 AND 1439),
  fin_minutes   INTEGER CHECK (fin_minutes BETWEEN 0 AND 1439),
  PRIMARY KEY (jour, rang)
) STRICT;

-- Photo d'une fiche de paie. Indépendante de la table « mois » : une photo peut arriver avant la saisie.
CREATE TABLE photo (
  annee      INTEGER NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  mois       INTEGER NOT NULL CHECK (mois BETWEEN 1 AND 12),
  face       TEXT NOT NULL CHECK (face IN ('recto', 'verso')),
  type       TEXT NOT NULL CHECK (type IN ('image/jpeg', 'image/png')),
  modifie_le TEXT NOT NULL,
  empreinte_sha256 TEXT NOT NULL CHECK (length(empreinte_sha256) = 64), -- pour reconnaître une photo altérée
  contenu    BLOB NOT NULL CHECK (length(contenu) <= 12582912),
  PRIMARY KEY (annee, mois, face)
) STRICT;
