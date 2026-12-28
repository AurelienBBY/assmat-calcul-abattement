use std::fs::{self, File, TryLockError};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::{backup::Backup, Connection, OpenFlags, TransactionBehavior};

use super::journal::{ecarter, Contenu};
use super::{Code, Erreur, Resultat};

pub const FICHIER: &str = "donnees.sqlite";
pub(super) const VERROU: &str = "donnees.verrou";

/// Le numéro n de `PRAGMA user_version` correspond aux n premières montées. Une montée publiée ne
/// change plus jamais : toute évolution s'ajoute à la fin.
pub const MONTEES: &[&str] = &[
    include_str!("001.sql"),
    include_str!("002.sql"),
    include_str!("003.sql"),
];

const COPIE: &str = "donnees-avant-montee-v";
const COPIES_GARDEES: usize = 2;
pub(super) const COPIE_EN_COURS: &str = "donnees-copie.partiel";
/// Sa seule présence compte : une base a déjà existé ici.
pub(super) const TEMOIN: &str = "donnees.temoin";

/// Base ouverte. Le verrou est rendu après la fermeture de la connexion (ordre des champs).
pub struct Base {
    pub(super) cx: Connection,
    pub(super) fichier: PathBuf,
    pub(super) journal_a_marquer: bool,
    verrou: File,
}

impl Base {
    pub fn ouvrir(dossier: &Path) -> Resultat<Self> {
        Self::ouvrir_avec(dossier, MONTEES)
    }

    /// Seulement quand `ouvrir` répond « données disparues ». Ce qui reste de l'ancienne base est gardé.
    pub fn repartir_de_zero(dossier: &Path) -> Resultat<Self> {
        Self::demarrer(dossier, MONTEES, true).map_err(Erreur::a_l_ouverture)
    }

    /// Séparé pour essayer les montées de version futures.
    #[doc(hidden)]
    pub fn ouvrir_avec(dossier: &Path, montees: &[&str]) -> Resultat<Self> {
        Self::demarrer(dossier, montees, false).map_err(Erreur::a_l_ouverture)
    }

    fn demarrer(dossier: &Path, montees: &[&str], de_zero: bool) -> Resultat<Self> {
        Self::demarrer_avec(prendre_verrou(dossier)?, dossier, montees, de_zero)
    }

    pub(super) fn demarrer_avec(
        verrou: File,
        dossier: &Path,
        montees: &[&str],
        de_zero: bool,
    ) -> Resultat<Self> {
        // Reste d'un arrêt brutal : il pourrait remplir le disque pour rien.
        effacer(&dossier.join(COPIE_EN_COURS))?;
        let fichier = dossier.join(FICHIER);
        let existe = fichier.try_exists()?;
        let disparue = !existe && a_existe(dossier, &fichier)?;
        if de_zero && !disparue {
            return Err(Erreur::toujours_la());
        }
        if disparue {
            if !de_zero {
                return Err(Erreur::disparues());
            }
            mettre_les_restes_de_cote(dossier, &fichier)?;
        }
        if !existe {
            creer(dossier, &fichier, montees)?;
        }
        if fs::metadata(&fichier)?.permissions().readonly() {
            return Err(Erreur::lecture_seule("base en lecture seule"));
        }
        if Contenu::lire(&fichier)?.etranger_a(&fichier)? {
            ecarter(dossier, &fichier)?;
        }
        let version = controler(&fichier, montees.len())?;

        let mut cx = Connection::open_with_flags(&fichier, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
        regler(&cx)?;
        if version < montees.len() {
            copier(&cx, dossier, version)?;
            monter(&mut cx, version, montees)?;
        }
        cx.pragma_update(None, "foreign_keys", true)?;
        let mut base = Self {
            cx,
            fichier,
            journal_a_marquer: true,
            verrou,
        };
        base.verser_journal()?;
        poser_temoin(dossier)?;
        if montees.len() >= MONTEES.len() {
            base.finir_effacement(dossier)?;
        }
        Ok(base)
    }

    /// Ferme la base, réunie dans un seul fichier, sans rendre le verrou : personne ne peut l'ouvrir entre-temps.
    pub(super) fn fermer(mut self) -> Resultat<File> {
        self.verser_journal()?;
        let Self {
            cx,
            fichier,
            verrou,
            ..
        } = self;
        cx.close().map_err(|(_, e)| e)?;
        if longueur(&a_cote(&fichier, "-wal"))? > 0 {
            return Err(Erreur::deja_ouvert("journal encore présent"));
        }
        Ok(verrou)
    }

    /// Limite la taille du fichier, pour les essais de disque plein.
    #[doc(hidden)]
    pub fn limiter(&self, pages_en_plus: u32) -> Resultat<()> {
        let pages: u32 = self
            .cx
            .pragma_query_value(None, "page_count", |l| l.get(0))?;
        self.cx.pragma_update_and_check(
            None,
            "max_page_count",
            pages.saturating_add(pages_en_plus),
            |_| Ok(()),
        )?;
        Ok(())
    }
}

pub(super) fn prendre_verrou(dossier: &Path) -> Resultat<File> {
    fs::create_dir_all(dossier)?;
    verrouiller(&dossier.join(VERROU))
}

/// Le système rend ce verrou tout seul si le logiciel est coupé.
fn verrouiller(chemin: &Path) -> Resultat<File> {
    let f = insister(|| {
        File::options()
            .create(true)
            .truncate(false)
            .write(true)
            .open(chemin)
    })?;
    match f.try_lock() {
        Ok(()) => Ok(f),
        Err(TryLockError::WouldBlock) => Err(Erreur::deja_ouvert("verrou pris")),
        Err(TryLockError::Error(e)) => Err(e.into()),
    }
}

/// Sous Windows, un antivirus peut tenir un fichier un court instant : on réessaie pendant une demi-seconde.
#[doc(hidden)]
pub fn insister<T>(mut f: impl FnMut() -> std::io::Result<T>) -> std::io::Result<T> {
    const FICHIER_TENU: [i32; 2] = [32, 33]; // ERROR_SHARING_VIOLATION, ERROR_LOCK_VIOLATION
    for attente in [20, 40, 80, 160, 320] {
        match f() {
            Err(e)
                if e.kind() == ErrorKind::PermissionDenied
                    || cfg!(windows)
                        && e.raw_os_error().is_some_and(|n| FICHIER_TENU.contains(&n)) =>
            {
                std::thread::sleep(Duration::from_millis(attente));
            }
            r => return r,
        }
    }
    f()
}

pub(super) fn a_cote(fichier: &Path, suffixe: &str) -> PathBuf {
    let mut nom = fichier.as_os_str().to_owned();
    nom.push(suffixe);
    nom.into()
}

pub(super) fn effacer(chemin: &Path) -> Resultat<()> {
    match insister(|| fs::remove_file(chemin)) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e.into()),
        _ => Ok(()),
    }
}

/// Zéro si le fichier n'existe pas.
pub(super) fn longueur(chemin: &Path) -> Resultat<u64> {
    match fs::metadata(chemin) {
        Ok(m) => Ok(m.len()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(0),
        Err(e) => Err(e.into()),
    }
}

/// Rend durable un changement de nom. Windows et NTFS s'en chargent seuls.
pub(super) fn graver(dossier: &Path) -> Resultat<()> {
    if cfg!(unix) {
        File::open(dossier)?.sync_all()?;
    }
    Ok(())
}

/// Copies faites avant une montée de version, de la plus récente à la plus ancienne.
fn copies(dossier: &Path) -> Resultat<Vec<(usize, PathBuf)>> {
    let mut l = Vec::new();
    for f in fs::read_dir(dossier)? {
        let f = f?;
        let version = f
            .file_name()
            .to_str()
            .and_then(|n| n.strip_prefix(COPIE)?.strip_suffix(".sqlite")?.parse().ok());
        l.extend(version.map(|v| (v, f.path())));
    }
    l.sort_by(|a, b| b.cmp(a));
    Ok(l)
}

fn a_existe(dossier: &Path, fichier: &Path) -> Resultat<bool> {
    Ok(dossier.join(TEMOIN).try_exists()?
        || longueur(&a_cote(fichier, "-wal"))? > 0
        || !copies(dossier)?.is_empty())
}

fn poser_temoin(dossier: &Path) -> Resultat<()> {
    let chemin = dossier.join(TEMOIN);
    if !chemin.try_exists()? {
        fs::write(
            &chemin,
            "Ne pas supprimer : ce fichier indique que des données ont été enregistrées ici.\n",
        )?;
        graver(dossier)?;
    }
    Ok(())
}

/// Le journal ne doit pas s'appliquer à la base neuve, et les copies, seules traces des données perdues,
/// ne doivent pas être remplacées à la prochaine montée de version.
pub(super) fn mettre_les_restes_de_cote(dossier: &Path, fichier: &Path) -> Resultat<()> {
    // Avant de déplacer la dernière trace : une coupure ici ne doit pas faire oublier la disparition.
    poser_temoin(dossier)?;
    if longueur(&a_cote(fichier, "-wal"))? > 0 {
        ecarter(dossier, fichier)?;
    }
    let secondes = std::time::UNIX_EPOCH.elapsed().map_or(0, |d| d.as_secs());
    for (version, copie) in copies(dossier)? {
        insister(|| {
            fs::rename(
                &copie,
                dossier.join(format!("donnees-perdues-{secondes}-v{version}.sqlite")),
            )
        })?;
    }
    Ok(())
}

/// La base neuve ne prend son nom qu'une fois complète : un fichier vide portant ce nom est donc
/// toujours une base abîmée, jamais une base à créer.
fn creer(dossier: &Path, fichier: &Path, montees: &[&str]) -> Resultat<()> {
    let neuf = dossier.join("donnees-nouvelles.partiel");
    for suffixe in ["", "-journal", "-wal", "-shm"] {
        effacer(&a_cote(&neuf, suffixe))?;
    }
    let mut cx = Connection::open(&neuf)?;
    // Avant le changement de nom : coupé pendant ce passage, un fichier déjà nommé resterait avec un journal que `controler` ne peut pas rejouer.
    regler(&cx)?;
    monter(&mut cx, 0, montees)?;
    // Tout revient dans un seul fichier, le seul à changer de nom.
    cx.close().map_err(|(_, e)| e)?;
    if longueur(&a_cote(&neuf, "-wal"))? > 0 {
        return Err(Erreur::autre("base neuve : journal encore présent"));
    }
    File::options().write(true).open(&neuf)?.sync_all()?;
    insister(|| fs::rename(&neuf, fichier))?;
    graver(dossier)
}

/// Tout est vérifié en lecture seule, avant la moindre écriture dans le fichier.
fn controler(fichier: &Path, version_connue: usize) -> Resultat<usize> {
    // Sans ce refus, SQLite effacerait le journal resté à côté d'une base vidée : il contient peut-être des saisies.
    if longueur(fichier)? == 0 {
        return Err(Erreur::abime("base vide"));
    }
    let cx = Connection::open_with_flags(fichier, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    cx.busy_timeout(Duration::from_secs(3))?;
    let version: i64 = cx.pragma_query_value(None, "user_version", |l| l.get(0))?;
    let version = usize::try_from(version).map_err(|_| Erreur::abime("version négative"))?;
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
    if !Contenu::lire(fichier)?.complete(fichier, &cx)? {
        return Err(Erreur::abime("fichier trop court"));
    }
    Ok(version)
}

pub(super) fn verifier(cx: &Connection) -> Resultat<()> {
    let etat: String = cx.query_row("PRAGMA quick_check(1)", [], |l| l.get(0))?;
    if etat == "ok" {
        Ok(())
    } else {
        Err(Erreur::abime(etat))
    }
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
    // Le journal est versé par `verser_journal`, qui change aussi le jeton.
    cx.pragma_update(None, "wal_autocheckpoint", 0)?;
    cx.pragma_update(None, "trusted_schema", false)?;
    Ok(())
}

/// Copie vérifiée de la base, faite juste avant une montée de version. Une montée ratée puis
/// recommencée remplace sa propre copie : la base n'avait pas changé de version.
fn copier(source: &Connection, dossier: &Path, version: usize) -> Resultat<()> {
    let partiel = dossier.join(COPIE_EN_COURS);
    for suffixe in ["", "-journal", "-wal", "-shm"] {
        effacer(&a_cote(&partiel, suffixe))?;
    }
    let mut copie = Connection::open(&partiel)?;
    Backup::new(source, &mut copie)?.run_to_completion(1000, Duration::ZERO, None)?;
    verifier(&copie)?;
    copie.close().map_err(|(_, e)| e)?;
    insister(|| fs::rename(&partiel, dossier.join(format!("{COPIE}{version}.sqlite"))))?;
    graver(dossier)?;
    for (_, ancienne) in copies(dossier)?.into_iter().skip(COPIES_GARDEES) {
        effacer(&ancienne)?;
    }
    Ok(())
}

/// Toutes les montées manquantes, ou aucune.
pub(super) fn monter(cx: &mut Connection, depuis: usize, montees: &[&str]) -> Resultat<()> {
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
