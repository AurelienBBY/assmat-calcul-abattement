-- GELÉ : cette version a été donnée. Ne plus rien changer ici ; toute évolution s'ajoute dans 003.sql (contrôlé par tests/versions.rs).
-- Version 2 des données : forfait repas saisi, dernière reprise de l'ancien outil, et repères propres à cet ordinateur.

-- Forfait d'un repas fourni par les parents, saisi à la main. NULL : celui du logiciel.
ALTER TABLE annee ADD COLUMN forfait_repas_centimes INTEGER CHECK (forfait_repas_centimes > 0);

-- Dossier rendu par la dernière reprise, gardé tel quel (forme de src/core/modele.ts, avec son numéro de version).
CREATE TABLE reprise (
  id   INTEGER PRIMARY KEY CHECK (id = 1),
  base TEXT NOT NULL CHECK (json_valid(base))
) STRICT;

-- Photos vues par la dernière reprise. « attendue » : annoncée, pas encore enregistrée ; « reprise » : enregistrée ;
-- « ecartee » : l'utilisatrice a préféré ce qui est ici. `modifie_le` : date dans l'ancien outil.
CREATE TABLE reprise_photo (
  annee      INTEGER NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  mois       INTEGER NOT NULL CHECK (mois BETWEEN 1 AND 12),
  face       TEXT NOT NULL CHECK (face IN ('recto', 'verso')),
  modifie_le TEXT NOT NULL,
  etat       TEXT NOT NULL CHECK (etat IN ('attendue', 'reprise', 'ecartee')),
  PRIMARY KEY (annee, mois, face)
) STRICT;

-- Jamais dans une copie : n'a de sens que dans ce fichier, sur cet ordinateur.
--   avant             nom du fichier qui contient l'état d'avant la dernière restauration ;
--   garde_le          dans un état gardé : quand il a été mis de côté ;
--   garde_empreinte   dans un état gardé : empreinte de son contenu ;
--   effacement        tout vient d'être effacé, il reste d'anciens fichiers à supprimer.
-- Écrits dans la base elle-même : une coupure ne peut pas les séparer de ce qu'ils décrivent.
CREATE TABLE local (
  cle    TEXT NOT NULL PRIMARY KEY CHECK (cle IN ('avant', 'garde_le', 'garde_empreinte', 'effacement')),
  valeur TEXT NOT NULL
) STRICT;
