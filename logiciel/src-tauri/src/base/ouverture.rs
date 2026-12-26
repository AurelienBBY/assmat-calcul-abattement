use std::fs::{self, File, TryLockError};
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::{backup::Backup, Connection, OpenFlags, TransactionBehavior};

use super::{Code, Erreur, Resultat};

pub const FICHIER: &str = "donnees.sqlite";
const VERROU: &str = "donnees.verrou";

/// Le numéro n de `PRAGMA user_version` correspond aux n premières montées. Une montée publiée ne
/// change plus jamais : toute évolution s'ajoute à la fin.
pub const MONTEES: &[&str] = &[include_str!("001.sql")];

/// Base ouverte. Le verrou est rendu après la fermeture de la connexion (ordre des champs).
pub struct Base {
    pub(super) cx: Connection,
    _verrou: File,
}

impl Base {
    pub fn ouvrir(dossier: &Path) -> Resultat<Self> {
        Self::ouvrir_avec(dossier, MONTEES)
    }

    /// Séparé pour essayer les montées de version futures.
    #[doc(hidden)]
    pub fn ouvrir_avec(dossier: &Path, montees: &[&str]) -> Resultat<Self> {
        fs::create_dir_all(dossier)?;
        let verrou = verrouiller(&dossier.join(VERROU))?;
        let fichier = dossier.join(FICHIER);
        if !fichier.try_exists()? {
            creer(dossier, &fichier, montees)?;
        }
        let version = controler(&fichier, montees.len())?;

        let mut cx = Connection::open_with_flags(&fichier, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
        regler(&cx)?;
        if version < montees.len() {
            copier(&cx, dossier, version)?;
            monter(&mut cx, version, montees)?;
        }
        cx.pragma_update(None, "foreign_keys", true)?;
        Ok(Self { cx, _verrou: verrou })
    }

    /// Limite la taille du fichier, pour les essais de disque plein.
    #[doc(hidden)]
    pub fn limiter(&self, pages_en_plus: u32) -> Resultat<()> {
        let pages: u32 = self.cx.pragma_query_value(None, "page_count", |l| l.get(0))?;
        self.cx.pragma_update_and_check(None, "max_page_count", pages.saturating_add(pages_en_plus), |_| Ok(()))?;
        Ok(())
    }
}

/// Le système rend ce verrou tout seul si le logiciel est coupé.
fn verrouiller(chemin: &Path) -> Resultat<File> {
    let f = File::options().create(true).truncate(false).write(true).open(chemin)?;
    match f.try_lock() {
        Ok(()) => Ok(f),
        Err(TryLockError::WouldBlock) => Err(Erreur::deja_ouvert("verrou pris")),
        Err(TryLockError::Error(e)) => Err(e.into()),
    }
}

fn a_cote(fichier: &Path, suffixe: &str) -> PathBuf {
    let mut nom = fichier.as_os_str().to_owned();
    nom.push(suffixe);
    nom.into()
}

fn effacer(chemin: &Path) -> Resultat<()> {
    match fs::remove_file(chemin) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
        _ => Ok(()),
    }
}

/// Zéro si le fichier n'existe pas.
fn longueur(chemin: &Path) -> Resultat<u64> {
    match fs::metadata(chemin) {
        Ok(m) => Ok(m.len()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(0),
        Err(e) => Err(e.into()),
    }
}

/// La base neuve ne prend son nom qu'une fois complète : un fichier vide portant ce nom est donc
/// toujours une base abîmée, jamais une base à créer.
fn creer(dossier: &Path, fichier: &Path, montees: &[&str]) -> Resultat<()> {
    // Un journal sans sa base : la base a disparu, en créer une autre mélangerait les deux.
    if longueur(&a_cote(fichier, "-wal"))? > 0 {
        return Err(Erreur::abime("journal sans base"));
    }
    let neuf = dossier.join("donnees-nouvelles.partiel");
    effacer(&neuf)?;
    effacer(&a_cote(&neuf, "-journal"))?;
    let mut cx = Connection::open(&neuf)?;
    cx.pragma_update(None, "synchronous", "FULL")?;
    monter(&mut cx, 0, montees)?;
    cx.close().map_err(|(_, e)| e)?;
    fs::rename(&neuf, fichier)?;
    Ok(())
}

/// Tout est vérifié en lecture seule, avant la moindre écriture dans le fichier.
fn controler(fichier: &Path, version_connue: usize) -> Resultat<usize> {
    let cx = Connection::open_with_flags(fichier, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    cx.busy_timeout(Duration::from_secs(3))?;
    let version: i64 = cx.pragma_query_value(None, "user_version", |l| l.get(0))?;
    let version = usize::try_from(version).map_err(Erreur::abime)?;
    if version > version_connue {
        return Err(Erreur::nouvelle(
            Code::VersionRecente,
            "Vos données viennent d'une version plus récente du logiciel. Installez la dernière version pour les ouvrir. Rien n'a été modifié.",
            format!("version {version}"),
        ));
    }
    if version == 0 {
        return Err(Erreur::abime("base sans version"));
    }
    verifier(&cx)?;
    // `quick_check` ne voit pas la fin manquante d'une photo : SQLite la remplace par des zéros.
    // Avec un journal en attente, le fichier peut être court sans être abîmé.
    if longueur(&a_cote(fichier, "-wal"))? == 0 {
        let attendue: u64 = cx.query_row("SELECT page_count * page_size FROM pragma_page_count, pragma_page_size", [], |l| l.get(0))?;
        if longueur(fichier)? < attendue {
            return Err(Erreur::abime("fichier trop court"));
        }
    }
    Ok(version)
}

fn verifier(cx: &Connection) -> Resultat<()> {
    let etat: String = cx.query_row("PRAGMA quick_check(1)", [], |l| l.get(0))?;
    if etat == "ok" { Ok(()) } else { Err(Erreur::abime(etat)) }
}

fn regler(cx: &Connection) -> Resultat<()> {
    cx.busy_timeout(Duration::from_secs(3))?;
    let journal: String = cx.pragma_update_and_check(None, "journal_mode", "WAL", |l| l.get(0))?;
    if journal != "wal" {
        return Err(Erreur::autre(format!("journal {journal}")));
    }
    cx.pragma_update(None, "synchronous", "FULL")?;
    // Sur Mac, sans ces deux réglages, le disque peut garder l'écriture en attente.
    cx.pragma_update(None, "fullfsync", true)?;
    cx.pragma_update(None, "checkpoint_fullfsync", true)?;
    cx.pragma_update(None, "trusted_schema", false)?;
    Ok(())
}

/// Copie vérifiée de la base, faite juste avant une montée de version. Une montée ratée puis
/// recommencée remplace sa propre copie : la base n'avait pas changé de version.
fn copier(source: &Connection, dossier: &Path, version: usize) -> Resultat<()> {
    let partiel = dossier.join("donnees-copie.partiel");
    for suffixe in ["", "-journal", "-wal", "-shm"] {
        effacer(&a_cote(&partiel, suffixe))?;
    }
    let mut copie = Connection::open(&partiel)?;
    Backup::new(source, &mut copie)?.run_to_completion(1000, Duration::ZERO, None)?;
    verifier(&copie)?;
    copie.close().map_err(|(_, e)| e)?;
    fs::rename(&partiel, dossier.join(format!("donnees-avant-montee-v{version}.sqlite")))?;
    Ok(())
}

/// Toutes les montées manquantes, ou aucune.
fn monter(cx: &mut Connection, depuis: usize, montees: &[&str]) -> Resultat<()> {
    // Refaire une table oblige à la supprimer : sans cela, ses lignes liées partiraient avec elle.
    cx.pragma_update(None, "foreign_keys", false)?;
    let tx = cx.transaction_with_behavior(TransactionBehavior::Immediate)?;
    for (n, sql) in (1i64..).zip(montees).skip(depuis) {
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", n)?;
    }
    if tx.prepare("PRAGMA foreign_key_check")?.exists([])? {
        return Err(Erreur::autre("montée de version : liens rompus"));
    }
    tx.commit()?;
    Ok(())
}
