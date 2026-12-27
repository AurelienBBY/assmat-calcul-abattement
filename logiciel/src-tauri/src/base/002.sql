-- Version 2 des données : dernière reprise de l'ancien outil, et état d'avant la dernière restauration.

-- Dossier rendu par la dernière reprise, gardé tel quel (forme de src/core/modele.ts, avec son numéro de version).
CREATE TABLE reprise (
  id   INTEGER PRIMARY KEY CHECK (id = 1),
  base TEXT NOT NULL CHECK (json_valid(base))
) STRICT;

-- Nom du fichier, dans le dossier des données, qui contient l'état d'avant la dernière restauration.
-- Écrit dans la base restaurée elle-même : une coupure ne peut pas laisser l'un sans l'autre.
CREATE TABLE etat_avant (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  fichier TEXT NOT NULL
) STRICT;
