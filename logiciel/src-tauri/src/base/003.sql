-- GELÉ : cette version est donnée. Ne plus rien changer ici ; toute évolution s'ajoute dans 004.sql (contrôlé par tests/versions.rs).
-- Version 3 des données : fiche employeur, déclarant, agrément, vues de saisie et modules, horaires du samedi et du dimanche.

-- Fiche de src/employeurs d'où viennent les réponses, puis les réponses elles-mêmes. NULL : pas encore répondu.
ALTER TABLE assistante ADD COLUMN employeur_fiche TEXT CHECK (length(employeur_fiche) BETWEEN 1 AND 100);
ALTER TABLE assistante ADD COLUMN employeur_type TEXT CHECK (employeur_type IN ('collectivite', 'parents'));
ALTER TABLE assistante ADD COLUMN employeur_indemnites TEXT NOT NULL DEFAULT 'a-part' CHECK (employeur_indemnites IN ('a-part', 'comprises', 'inconnu'));

-- Employeur et déclarant au moment de la déclaration : la case reportée ne change plus. Avant, seuls un organisme et la première place étaient notés.
ALTER TABLE annee ADD COLUMN declare_employeur TEXT CHECK (declare_employeur IN ('collectivite', 'parents'));
ALTER TABLE annee ADD COLUMN declare_declarant INTEGER CHECK (declare_declarant IN (1, 2));
UPDATE annee SET declare_employeur = 'collectivite', declare_declarant = 1 WHERE declaree = 1;

-- Refaite : la vue de saisie peut maintenant venir de n'importe quel module.
CREATE TABLE reglages_v3 (
  id                    INTEGER PRIMARY KEY CHECK (id = 1),
  taille_texte          TEXT NOT NULL CHECK (taille_texte IN ('normale', 'grande', 'tres-grande')),
  animations            INTEGER NOT NULL CHECK (animations IN (0, 1)),
  vue_saisie            TEXT NOT NULL CHECK (length(vue_saisie) BETWEEN 1 AND 100),
  declarant             INTEGER NOT NULL CHECK (declarant IN (1, 2)),
  enfants_max           INTEGER CHECK (enfants_max BETWEEN 1 AND 12), -- NULL : pas d'alerte
  chercher_mises_a_jour INTEGER NOT NULL CHECK (chercher_mises_a_jour IN (0, 1))
) STRICT;
INSERT INTO reglages_v3 (id, taille_texte, animations, vue_saisie, declarant, enfants_max, chercher_mises_a_jour)
  SELECT id, taille_texte, animations,
         CASE WHEN EXISTS (SELECT 1 FROM enfant) OR EXISTS (SELECT 1 FROM mois) THEN vue_saisie ELSE 'tableau' END,
         1, 4, chercher_mises_a_jour
  FROM reglages;
DROP TABLE reglages;
ALTER TABLE reglages_v3 RENAME TO reglages;

-- Refaite : du lundi (1) au dimanche (7). Pas de ligne : l'enfant ne vient pas ce jour-là.
CREATE TABLE horaire_jour_v3 (
  enfant          TEXT NOT NULL,
  rang            INTEGER NOT NULL,
  jour_semaine    INTEGER NOT NULL CHECK (jour_semaine BETWEEN 1 AND 7),
  arrivee_minutes INTEGER CHECK (arrivee_minutes BETWEEN 0 AND 1439),
  depart_minutes  INTEGER CHECK (depart_minutes BETWEEN 0 AND 1439),
  PRIMARY KEY (enfant, rang, jour_semaine),
  FOREIGN KEY (enfant, rang) REFERENCES horaire (enfant, rang) ON DELETE CASCADE
) STRICT;
INSERT INTO horaire_jour_v3 (enfant, rang, jour_semaine, arrivee_minutes, depart_minutes)
  SELECT enfant, rang, jour_semaine, arrivee_minutes, depart_minutes FROM horaire_jour;
DROP TABLE horaire_jour;
ALTER TABLE horaire_jour_v3 RENAME TO horaire_jour;

-- Modules activés ou désactivés au moins une fois. Un identifiant inconnu de ce logiciel est gardé tel quel.
CREATE TABLE module (
  id       TEXT NOT NULL PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 100),
  rang     INTEGER NOT NULL,
  actif    INTEGER NOT NULL CHECK (actif IN (0, 1)),
  reglages TEXT NOT NULL CHECK (json_valid(reglages))
) STRICT;

-- Ce qu'un module garde en plus des présences. Sans lien avec la table « module » : désactiver ou ne pas connaître un module n'efface rien.
CREATE TABLE module_donnee (
  module     TEXT NOT NULL CHECK (length(module) BETWEEN 1 AND 100),
  cle        TEXT NOT NULL CHECK (length(cle) BETWEEN 1 AND 100),
  rang       INTEGER NOT NULL,
  valeur     TEXT NOT NULL CHECK (json_valid(valeur) AND valeur <> 'null'),
  modifie_le TEXT NOT NULL,
  PRIMARY KEY (module, cle)
) STRICT;

-- Personne déjà équipée : elle garde exactement ce qu'elle avait. Même contenu que src/modules/anciens.ts (contrôlé par les essais).
UPDATE assistante SET employeur_fiche = 'ccas-grenoble', employeur_type = 'collectivite'
  WHERE EXISTS (SELECT 1 FROM enfant) OR EXISTS (SELECT 1 FROM mois);
WITH anciens (rang, id, reglages) AS (
  VALUES (0, 'semaine', 'null'), (1, 'jour', 'null'), (2, 'heures-sup', '{"regle":"ccas-grenoble"}'),
         (3, 'fiches', 'null'), (4, 'accueil-ponctuel', 'null'), (5, 'ancien-outil', 'null')
)
INSERT INTO module (id, rang, actif, reglages)
  SELECT id, rang, 1, reglages FROM anciens WHERE EXISTS (SELECT 1 FROM enfant) OR EXISTS (SELECT 1 FROM mois);
