//! Remplacement de toutes les données par celles d'une copie, en une seule fois.
//!
//! La nouvelle base est construite et contrôlée à part, puis prend la place de l'ancienne par un seul
//! changement de nom : une coupure laisse soit tout l'ancien, soit tout le nouveau.

use std::fs::{self, File};
use std::path::{Path, PathBuf};

use rusqlite::{Connection, OpenFlags, OptionalExtension};

use super::copies::{copier_lignes, preparer, Partiel, Preparee};
use super::ouverture::{a_cote, effacer, graver, insister, mettre_les_restes_de_cote, prendre_verrou, COPIE_EN_COURS, FICHIER, MONTEES};
use super::{photos, Base, Code, Erreur, Resultat};

/// Suivi du moment, en millisecondes : l'ordre des noms est celui du temps.
const AVANT: &str = "donnees-avant-restauration-";
const ABIMEES: &str = "donnees-abimees-";
const GARDEES: usize = 2;

fn inchange(e: Erreur) -> Erreur {
    let message = match e.code {
        Code::DisquePlein => "Il n'y a pas assez de place sur l'ordinateur pour ouvrir cette copie. Vos données n'ont pas changé.",
        Code::Autre | Code::FichierAbime => "Cette copie n'a pas pu être ouverte. Vos données n'ont pas changé.",
        _ => return e,
    };
    Erreur { message: message.into(), ..e }
}

/// Ce que la restauration trouve à la place des données.
enum Avant {
    /// Le nom sous lequel l'état actuel sera gardé.
    Sain(String),
    Abime,
    Disparu,
}

impl Base {
    /// Ferme la base si elle est ouverte, met la copie à sa place et l'ouvre. En cas d'échec, `base` peut rester
    /// vide : la prochaine demande rouvre les données, inchangées.
    pub fn restaurer(base: &mut Option<Self>, dossier: &Path, provisoire: &Path, p: &Preparee) -> Resultat<()> {
        // Contrôle fait à neuf : elles ont pu être abîmées ou rétablies depuis le dernier essai.
        if base.is_none() {
            match Self::ouvrir(dossier) {
                Ok(b) => *base = Some(b),
                Err(e) if matches!(e.code, Code::FichierAbime | Code::DonneesDisparues | Code::Autre) => {}
                Err(e) => return Err(inchange(e)),
            }
        }
        let instant = std::time::UNIX_EPOCH.elapsed().map_or(0, |d| d.as_millis());
        let fichier = dossier.join(FICHIER);
        let avant = if base.is_some() {
            Avant::Sain(format!("{AVANT}{instant:013}.sqlite"))
        } else if fichier.try_exists()? {
            Avant::Abime
        } else {
            Avant::Disparu
        };
        let neuve = construire(provisoire, p, &avant).map_err(inchange)?;
        let verrou = match base.take() {
            Some(b) => b.fermer(),
            None => prendre_verrou(dossier),
        }
        .map_err(inchange)?;
        let gardee = mettre_de_cote(dossier, &fichier, &avant, instant).map_err(inchange)?;
        if let Err(e) = insister(|| fs::rename(&neuve, &fichier)) {
            if let Some(gardee) = gardee {
                let _ = effacer(&gardee);
            }
            return Err(inchange(e.into()));
        }
        graver(dossier)?;
        *base = Some(Self::demarrer_avec(verrou, dossier, MONTEES, false)?);
        // Seulement du ménage : un échec ici ne change rien au résultat.
        let _ = menage(dossier);
        Ok(())
    }

    /// Remet l'état d'avant la dernière restauration. L'état actuel est gardé à son tour : rien n'est perdu.
    pub fn annuler_restauration(base: &mut Option<Self>, dossier: &Path, provisoire: &Path) -> Resultat<bool> {
        let ouverte = match base.take() {
            Some(b) => b,
            None => Self::ouvrir(dossier)?,
        };
        let b = base.insert(ouverte);
        let nom: Option<String> = b.cx.query_row("SELECT fichier FROM etat_avant", [], |l| l.get(0)).optional()?;
        let Some(avant) = nom.map(|n| dossier.join(n)) else { return Ok(false) };
        if !avant.try_exists()? {
            return Ok(false);
        }
        let essai = provisoire.join("etat-avant.sqlite");
        let p = (|| {
            for suffixe in ["", "-journal", "-wal", "-shm"] {
                effacer(&a_cote(&essai, suffixe))?;
            }
            fs::copy(&avant, &essai)?;
            preparer(essai, String::new(), String::new())
        })()
        .map_err(inchange)?;
        Self::restaurer(base, dossier, provisoire, &p)?;
        let _ = effacer(&p.fichier);
        Ok(true)
    }
}

/// Base neuve, aux réglages de sûreté du logiciel, remplie ligne par ligne puis relue en entier.
fn construire(provisoire: &Path, p: &Preparee, avant: &Avant) -> Resultat<PathBuf> {
    let lieu = provisoire.join("neuve");
    if lieu.try_exists()? {
        fs::remove_dir_all(&lieu)?;
    }
    drop(Base::ouvrir(&lieu)?.fermer()?);
    let neuve = lieu.join(FICHIER);
    let source = Connection::open_with_flags(&p.fichier, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    copier_lignes(&source, &neuve)?;
    drop(source);
    let mut b = Base::ouvrir(&lieu)?;
    if b.lire_dossier()? != p.dossier || photos::verifier_toutes(&b.cx)? != p.resume.photos {
        return Err(Erreur::autre("base restaurée différente de la copie"));
    }
    if let Avant::Sain(nom) = avant {
        b.ecrire(|tx| Ok(tx.execute("INSERT INTO etat_avant (id, fichier) VALUES (1, ?)", [nom]).map(|_| ())?))?;
    }
    drop(b.fermer()?);
    File::options().write(true).open(&neuve)?.sync_all()?;
    Ok(neuve)
}

/// L'état actuel est copié, pas déplacé : tant que le changement de nom n'a pas eu lieu, il reste en place.
fn mettre_de_cote(dossier: &Path, fichier: &Path, avant: &Avant, instant: u128) -> Resultat<Option<PathBuf>> {
    let copier = |de: &Path, vers: &Path| -> Resultat<()> {
        // Ratée, elle s'efface : sur un disque plein, elle empêcherait même de rouvrir les données.
        let partiel = Partiel(dossier.join(COPIE_EN_COURS));
        fs::copy(de, &partiel.0)?;
        File::options().write(true).open(&partiel.0)?.sync_all()?;
        insister(|| fs::rename(&partiel.0, vers))?;
        graver(dossier)
    };
    match avant {
        Avant::Sain(nom) => {
            let vers = dossier.join(nom);
            copier(fichier, &vers)?;
            Ok(Some(vers))
        }
        Avant::Abime => {
            let vers = dossier.join(format!("{ABIMEES}{instant:013}.sqlite"));
            for suffixe in ["-wal", "-journal", ""] {
                let (de, vers) = (a_cote(fichier, suffixe), a_cote(&vers, suffixe));
                if !de.try_exists()? {
                    continue;
                }
                match copier(&de, &vers) {
                    Ok(()) => {}
                    // Un disque malade ne laisse plus rien lire : la base illisible change alors seulement de nom.
                    Err(e) if e.code == Code::Autre => insister(|| fs::rename(&de, &vers))?,
                    Err(e) => return Err(e),
                }
            }
            // SQLite l'appliquerait à la nouvelle base. Le journal « -wal », lui, est reconnu et écarté à l'ouverture.
            effacer(&a_cote(fichier, "-journal"))?;
            Ok(None)
        }
        Avant::Disparu => {
            mettre_les_restes_de_cote(dossier, fichier)?;
            Ok(None)
        }
    }
}

fn menage(dossier: &Path) -> Resultat<()> {
    let mut noms: Vec<_> = fs::read_dir(dossier)?.filter_map(|f| f.ok()?.file_name().into_string().ok()).filter(|n| n.starts_with(AVANT)).collect();
    noms.sort_unstable_by(|a, b| b.cmp(a));
    for ancien in noms.iter().skip(GARDEES) {
        effacer(&dossier.join(ancien))?;
    }
    Ok(())
}
