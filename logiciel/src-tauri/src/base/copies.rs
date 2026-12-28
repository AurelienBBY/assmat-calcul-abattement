//! Copies de sauvegarde « .abbmat » : un seul fichier, toutes les années et les photos.
//!
//! Format, version 1 :
//! - une base SQLite ordinaire et complète (mêmes tables que `donnees.sqlite`, `application_id` propre aux
//!   copies). Dans vingt ans, n'importe quel outil SQLite saura encore l'ouvrir ;
//! - puis 80 octets de fin : « ABASSMAT-COPIE-1 » (16), longueur de la base (8, grand boutiste), date de la
//!   copie en temps universel (24, « AAAA-MM-JJTHH:MM:SS.mmmZ »), et le SHA-256 de tout ce qui précède (32).
//!
//! L'empreinte de fin révèle un fichier coupé ou un seul octet changé, ce que SQLite ne sait pas faire.

use std::fs::{self, File};
use std::io::{ErrorKind, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::{Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::modele::Dossier;
use super::ouverture::{a_cote, effacer, graver, insister, longueur, monter, verifier, MONTEES};
use super::{lecture, photos, Base, Code, Erreur, Resultat};

const SQLITE: &[u8] = b"SQLite format 3\0";
/// « ABBm » : reconnaît une copie même quand sa fin manque.
const IDENTITE: i32 = 0x4142_426d;
const MARQUE: &[u8; 15] = b"ABASSMAT-COPIE-";
const VERSION: u8 = b'1';
const FIN: usize = 80;
const PLACE_IDENTITE: std::ops::Range<usize> = 68..72;
const MORCEAU: usize = 256 * 1024;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResumeCopie {
    pub faite_le: String,
    pub prenom: String,
    pub nom: String,
    pub annees: Vec<i64>,
    pub mois_clotures: u32,
    pub enfants: u32,
    pub photos: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CopieFaite {
    pub nom_fichier: String,
    pub octets: u64,
    pub le: String,
}

/// Base contrôlée en entier et mise à la version de ce logiciel, dans un fichier provisoire.
pub struct Preparee {
    pub fichier: PathBuf,
    pub resume: ResumeCopie,
    pub empreinte: String,
    /// Empreinte des saisies et des photos elles-mêmes, la même quel que soit le fichier qui les porte.
    pub contenu: String,
    pub(super) dossier: Dossier,
}

fn pas_une_copie() -> Erreur {
    Erreur::nouvelle(
        Code::Autre,
        "Ce fichier n'est pas une copie d'AB'assmat. Rien n'a été modifié.",
        "autre fichier",
    )
}
fn abimee(cause: impl Into<String>) -> Erreur {
    Erreur::nouvelle(
        Code::FichierAbime,
        "Cette copie est abîmée ou incomplète. Rien n'a été modifié. Essayez avec une autre copie.",
        cause,
    )
}
fn recente(cause: impl Into<String>) -> Erreur {
    Erreur::nouvelle(
        Code::VersionRecente,
        "Cette copie vient d'une version plus récente du logiciel. Installez la dernière version pour l'ouvrir. Rien n'a été modifié.",
        cause,
    )
}
/// Problème de place ou d'accès sur l'ordinateur lui-même, pendant un contrôle : les données ne sont pas en cause.
fn provisoire(e: impl Into<Erreur>) -> Erreur {
    let e = e.into();
    match e.code {
        Code::DisquePlein => {
            Erreur { message: "Il n'y a pas assez de place sur l'ordinateur pour cette opération. Vos données n'ont pas changé.".into(), ..e }
        }
        _ => Erreur { message: "L'ordinateur n'a pas pu préparer la copie. Vos données n'ont pas changé.".into(), ..e },
    }
}
fn cause_fichier(e: &std::io::Error) -> String {
    format!("copie : {:?}, système {:?}", e.kind(), e.raw_os_error())
}
/// Lecture du fichier choisi.
fn lecture_impossible(e: std::io::Error) -> Erreur {
    let code = if e.kind() == ErrorKind::NotFound {
        Code::Introuvable
    } else {
        Code::Autre
    };
    Erreur::nouvelle(
        code,
        "Ce fichier n'a pas pu être lu. Vérifiez que la clé ou le disque est toujours branché, puis recommencez. Rien n'a été modifié.",
        cause_fichier(&e),
    )
}
/// Écriture à l'endroit choisi.
fn ecriture_impossible(e: std::io::Error) -> Erreur {
    use ErrorKind::{
        FileTooLarge, InvalidFilename, PermissionDenied, QuotaExceeded, ReadOnlyFilesystem,
        StorageFull,
    };
    let (code, message) = match e.kind() {
        StorageFull | QuotaExceeded | FileTooLarge => {
            (Code::DisquePlein, "Il n'y a pas assez de place à cet endroit. La copie n'a pas été faite. Choisissez un autre endroit.")
        }
        PermissionDenied | ReadOnlyFilesystem => (
            Code::LectureSeule,
            "Impossible d'écrire ce fichier : il est protégé ou déjà ouvert. La copie n'a pas été faite. Choisissez un autre nom ou un autre endroit.",
        ),
        InvalidFilename => (Code::Autre, "Ce nom de fichier est trop long ou contient un signe refusé. La copie n'a pas été faite. Choisissez un nom plus court."),
        _ => (
            Code::Autre,
            "L'endroit choisi n'est plus accessible. La clé ou le disque a peut-être été retiré. La copie n'a pas été faite.",
        ),
    };
    Erreur::nouvelle(code, message, cause_fichier(&e))
}

/// « AB'assmat Sylvie 2026-12-27.abbmat ». Windows refuse certains signes et les noms qui finissent par un point.
pub fn nom_propose(prenom: &str, date: &str) -> String {
    let garde = |c: &char| {
        !c.is_control() && !r#"<>:"/\|?*"#.contains(*c)
            // Signes invisibles, dont ceux qui changent le sens de lecture du nom.
            && !matches!(*c, '\u{200b}'..='\u{200f}' | '\u{2028}'..='\u{202e}' | '\u{2060}'..='\u{206f}' | '\u{feff}')
    };
    let propre: String = prenom
        .chars()
        .map(|c| if c.is_whitespace() { ' ' } else { c })
        .filter(garde)
        .collect();
    let court: String = propre
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(40)
        .collect();
    let court = court.trim_matches(|c| c == ' ' || c == '.');
    if court.is_empty() {
        format!("AB'assmat {date}.abbmat")
    } else {
        format!("AB'assmat {court} {date}.abbmat")
    }
}

/// Copie toutes les lignes de la base ouverte dans une base neuve, de même version. Les contraintes de la
/// base neuve jugent chaque ligne. La table `local` ne sort jamais de son fichier.
pub(super) fn copier_lignes(cx: &Connection, vers: &Path) -> Resultat<()> {
    let chemin = vers
        .to_str()
        .ok_or_else(|| Erreur::autre("dossier de données au nom illisible"))?;
    cx.execute("ATTACH ? AS vers", [chemin])?;
    let fait = lignes(cx);
    let detachee = cx.execute_batch("DETACH vers");
    fait?;
    Ok(detachee?)
}
fn lignes(cx: &Connection) -> Resultat<()> {
    let noms = |sql: &str, p: &[&str]| -> Resultat<Vec<String>> {
        Ok(cx
            .prepare(sql)?
            .query_map(rusqlite::params_from_iter(p), |l| l.get(0))?
            .collect::<Result<_, _>>()?)
    };
    let tables = noms("SELECT name FROM vers.sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'local'", &[])?;
    let tx = cx.unchecked_transaction()?;
    tx.pragma_update(None, "defer_foreign_keys", true)?;
    for t in tables {
        let colonnes = noms("SELECT name FROM pragma_table_info(?, 'vers')", &[&t])?.join(", ");
        tx.execute_batch(&format!("DELETE FROM vers.{t}; INSERT INTO vers.{t} ({colonnes}) SELECT {colonnes} FROM main.{t};"))?;
    }
    if tx.prepare("PRAGMA vers.foreign_key_check")?.exists([])? {
        return Err(Erreur::abime("liens rompus"));
    }
    Ok(tx.commit()?)
}

impl Base {
    /// Toutes les données, photos relues, dans une base à part ; relue en entier avant d'être rendue.
    pub fn preparer_copie(&self, dossier_provisoire: &Path) -> Resultat<Preparee> {
        let photos = photos::verifier_toutes(&self.cx)?;
        let vers = dossier_provisoire.join("copie-a-ecrire.sqlite");
        base_vierge(&vers)
            .and_then(|()| copier_lignes(&self.cx, &vers))
            .map_err(|e| match e.code {
                Code::FichierAbime => e,
                _ => provisoire(e),
            })?;
        let p = preparer(vers, maintenant()?, String::new())?;
        if p.dossier != self.lire_dossier()? || p.resume.photos != photos {
            return Err(provisoire(Erreur::autre("copie différente des données")));
        }
        Ok(p)
    }

    /// Date du jour sur cet ordinateur, pour le nom du fichier.
    pub fn date_locale(&self) -> Resultat<String> {
        Ok(self
            .cx
            .query_row("SELECT date('now', 'localtime')", [], |l| l.get(0))?)
    }
}

/// Date et heure en temps universel, comme `toISOString` : la bibliothèque standard ne sait pas les écrire.
fn maintenant() -> Resultat<String> {
    Ok(Connection::open_in_memory()?.query_row(
        "SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
        [],
        |l| l.get(0),
    )?)
}

fn base_vierge(chemin: &Path) -> Resultat<()> {
    for suffixe in ["", "-journal", "-wal", "-shm"] {
        effacer(&a_cote(chemin, suffixe))?;
    }
    let mut cx = Connection::open(chemin)?;
    monter(&mut cx, 0, MONTEES)?;
    cx.pragma_update(None, "application_id", IDENTITE)?;
    Ok(cx.close().map_err(|(_, e)| e)?)
}

/// Efface le fichier provisoire si l'écriture n'est pas allée au bout.
pub(super) struct Partiel(pub(super) PathBuf);
impl Drop for Partiel {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// Écrit la copie à l'endroit choisi. Le nom définitif n'apparaît qu'une fois le fichier relu en entier : une
/// ancienne copie du même nom reste donc intacte jusqu'au bout.
pub fn livrer(p: &Preparee, vers: &Path) -> Resultat<CopieFaite> {
    match fs::metadata(vers) {
        Ok(m) if m.is_dir() || m.permissions().readonly() => {
            return Err(ecriture_impossible(ErrorKind::PermissionDenied.into()))
        }
        _ => {}
    }
    // Nom court et fixe : ajouté au nom choisi, un suffixe pourrait le rendre trop long.
    let partiel = Partiel(vers.with_file_name("copie-abassmat.partiel"));
    let ecrite = ecrire_fichier(&p.fichier, &partiel.0, &p.resume.faite_le)?;
    let (_, relue) = lire_fichier(&partiel.0, &mut std::io::sink())?;
    if relue != ecrite {
        return Err(ecriture_impossible(std::io::Error::other(
            "relecture différente",
        )));
    }
    insister(|| fs::rename(&partiel.0, vers)).map_err(ecriture_impossible)?;
    if let Some(dossier) = vers.parent() {
        // Certaines clés et certains réseaux ne savent pas le faire : le fichier, lui, est déjà écrit.
        let _ = graver(dossier);
    }
    let octets = fs::metadata(vers).map_err(ecriture_impossible)?.len();
    if octets != longueur(&p.fichier)? + FIN as u64 {
        return Err(ecriture_impossible(std::io::Error::other(
            "longueur différente",
        )));
    }
    let nom_fichier = vers
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(CopieFaite {
        nom_fichier,
        octets,
        le: p.resume.faite_le.clone(),
    })
}

fn hexa(octets: &[u8]) -> String {
    octets.iter().map(|o| format!("{o:02x}")).collect()
}

fn ecrire_fichier(source: &Path, vers: &Path, date: &str) -> Resultat<String> {
    let mut lu = File::open(source).map_err(provisoire)?;
    let taille = lu.metadata().map_err(provisoire)?.len();
    let mut f = File::create(vers).map_err(ecriture_impossible)?;
    let mut empreinte = Sha256::new();
    let mut morceau = vec![0; MORCEAU];
    loop {
        let n = lu.read(&mut morceau).map_err(provisoire)?;
        if n == 0 {
            break;
        }
        empreinte.update(&morceau[..n]);
        f.write_all(&morceau[..n]).map_err(ecriture_impossible)?;
    }
    let mut fin = Vec::with_capacity(FIN);
    fin.extend(MARQUE);
    fin.push(VERSION);
    fin.extend(taille.to_be_bytes());
    fin.extend(date.as_bytes());
    empreinte.update(&fin);
    let empreinte = empreinte.finalize();
    fin.extend(&empreinte[..]);
    if fin.len() != FIN {
        return Err(provisoire(Erreur::autre("date de copie")));
    }
    f.write_all(&fin)
        .and_then(|()| f.sync_all())
        .map_err(ecriture_impossible)?;
    Ok(hexa(&empreinte))
}

/// Le début et la fin seulement : un film renommé « .abbmat » ne doit pas être recopié avant d'être refusé.
fn ouvrir_fichier(fichier: &Path) -> Resultat<(File, u64, [u8; FIN])> {
    let mut f = File::open(fichier).map_err(lecture_impossible)?;
    let m = f.metadata().map_err(lecture_impossible)?;
    if !m.is_file() {
        return Err(pas_une_copie());
    }
    let Some(taille) = m.len().checked_sub(FIN as u64) else {
        return Err(if m.len() == 0 {
            abimee("vide")
        } else {
            pas_une_copie()
        });
    };
    let mut debut = Vec::new();
    Read::by_ref(&mut f)
        .take(100)
        .read_to_end(&mut debut)
        .map_err(lecture_impossible)?;
    let a_nous = debut.starts_with(SQLITE)
        && debut
            .get(PLACE_IDENTITE)
            .is_some_and(|i| i == IDENTITE.to_be_bytes());
    let mut fin = [0; FIN];
    f.seek(SeekFrom::Start(taille))
        .and_then(|_| f.read_exact(&mut fin))
        .map_err(lecture_impossible)?;
    let entete = &fin[..FIN - 32];
    if !entete.starts_with(MARQUE) {
        return Err(if a_nous {
            abimee("fin absente")
        } else {
            pas_une_copie()
        });
    }
    if entete[15].is_ascii_digit() && entete[15] > VERSION {
        return Err(recente("format de copie"));
    }
    if entete[15] != VERSION || entete[16..24] != taille.to_be_bytes() {
        return Err(abimee("fin fausse"));
    }
    f.rewind().map_err(lecture_impossible)?;
    Ok((f, taille, fin))
}

/// Lit tout le fichier, le contrôle et en écrit la base dans `vers`. Rend la date et l'empreinte.
fn lire_fichier(fichier: &Path, vers: &mut dyn Write) -> Resultat<(String, String)> {
    let (mut f, taille, fin) = ouvrir_fichier(fichier)?;
    let (entete, attendue) = fin.split_at(FIN - 32);
    let mut empreinte = Sha256::new();
    let mut morceau = vec![0; MORCEAU];
    let mut reste = taille;
    while reste > 0 {
        let voulu = usize::try_from(reste).unwrap_or(MORCEAU).min(MORCEAU);
        f.read_exact(&mut morceau[..voulu])
            .map_err(lecture_impossible)?;
        empreinte.update(&morceau[..voulu]);
        vers.write_all(&morceau[..voulu]).map_err(provisoire)?;
        reste -= voulu as u64;
    }
    empreinte.update(entete);
    let trouvee = empreinte.finalize();
    if trouvee[..] != *attendue {
        return Err(abimee("empreinte"));
    }
    let date = std::str::from_utf8(&entete[24..48]).map_err(|_| abimee("date"))?;
    Ok((date.to_owned(), hexa(attendue)))
}

/// Contrôle tout le fichier choisi, sans toucher aux données. Ce qui est contrôlé est ce qui sera restauré : la
/// clé peut être retirée ensuite.
pub fn controler(fichier: &Path, dossier_provisoire: &Path) -> Resultat<Preparee> {
    ouvrir_fichier(fichier)?;
    let essai = dossier_provisoire.join("controle.sqlite");
    for suffixe in ["", "-journal", "-wal", "-shm"] {
        effacer(&a_cote(&essai, suffixe)).map_err(provisoire)?;
    }
    let garde = Partiel(essai);
    let (date, empreinte) = {
        let mut sortie = File::create(&garde.0).map_err(provisoire)?;
        lire_fichier(fichier, &mut sortie)?
    };
    let pret = dossier_provisoire.join(format!("ouverte-{}.sqlite", &empreinte[..16]));
    let p = preparer(garde.0.clone(), date, empreinte).map_err(|e| match e.code {
        Code::VersionRecente => e,
        Code::DisquePlein => provisoire(e),
        _ => abimee(e.cause),
    })?;
    insister(|| fs::rename(&p.fichier, &pret)).map_err(provisoire)?;
    Ok(Preparee { fichier: pret, ..p })
}

/// Contrôle une base à part et la met à la version de ce logiciel.
pub(super) fn preparer(
    fichier: PathBuf,
    faite_le: String,
    empreinte: String,
) -> Resultat<Preparee> {
    let mut cx = Connection::open_with_flags(&fichier, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    cx.busy_timeout(Duration::from_secs(3))?;
    cx.pragma_update(None, "trusted_schema", false)?;
    let version: i64 = cx.pragma_query_value(None, "user_version", |l| l.get(0))?;
    let version = usize::try_from(version)
        .ok()
        .filter(|v| *v > 0)
        .ok_or_else(|| Erreur::abime("copie sans version"))?;
    if version > MONTEES.len() {
        return Err(recente(format!("version {version}")));
    }
    // Avant toute autre lecture : une vue cachée sous le nom d'une table pourrait tourner sans fin.
    if schema(&cx)? != schema_attendu(version)? {
        return Err(Erreur::abime("tables inattendues"));
    }
    verifier(&cx)?;
    if version < MONTEES.len() {
        monter(&mut cx, version, MONTEES)?;
    }
    if cx.prepare("PRAGMA foreign_key_check")?.exists([])? {
        return Err(Erreur::abime("liens rompus"));
    }
    let dossier = lecture::dossier(&cx)?;
    lecture::base_reprise(&cx)?;
    lecture::photos_reprises(&cx)?;
    photos::verifier_toutes(&cx)?;
    let contenu = empreinte_contenu(&cx, &dossier)?;
    let resume = resumer(&cx, faite_le)?;
    cx.close().map_err(|(_, e)| e)?;
    Ok(Preparee {
        fichier,
        resume,
        empreinte,
        contenu,
        dossier,
    })
}

type Schema = Vec<(String, String, String, Option<String>)>;
fn schema(cx: &Connection) -> Resultat<Schema> {
    // SQLite garde le texte des tables mot pour mot : une base créée par une version Windows peut y avoir d'autres fins de lignes.
    let mut requete = cx.prepare("SELECT type, name, tbl_name, replace(sql, char(13), '') FROM sqlite_schema ORDER BY type, name")?;
    let lignes = requete
        .query_map([], |l| Ok((l.get(0)?, l.get(1)?, l.get(2)?, l.get(3)?)))?
        .collect::<Result<_, _>>()?;
    Ok(lignes)
}
fn schema_attendu(version: usize) -> Resultat<Schema> {
    let mut cx = Connection::open_in_memory()?;
    monter(&mut cx, 0, &MONTEES[..version])?;
    schema(&cx)
}

/// Saisies et photos, sans l'affichage ; le déclarant et l'agrément sont des saisies : deux états qui ont la même n'ont rien à s'apprendre.
pub(super) fn empreinte_contenu(cx: &Connection, d: &Dossier) -> Resultat<String> {
    let mut v = serde_json::to_value(d).map_err(|_| Erreur::autre("empreinte du contenu"))?;
    if let Some(r) = v["reglages"].as_object_mut() {
        r.retain(|cle, _| cle == "declarant" || cle == "enfantsMax");
    }
    let mut h = Sha256::new();
    h.update(v.to_string());
    let mut requete = cx.prepare("SELECT printf('|%d-%d-%s-%s-%s', annee, mois, face, modifie_le, empreinte_sha256) FROM photo ORDER BY annee, mois, face")?;
    let mut lignes = requete.query([])?;
    while let Some(l) = lignes.next()? {
        h.update(l.get::<_, String>(0)?);
    }
    Ok(hexa(&h.finalize()))
}

/// Ces colonnes n'ont pas changé depuis la première version : un état gardé par un logiciel plus ancien se résume aussi, sans être touché.
pub(super) fn resumer(cx: &Connection, faite_le: String) -> Resultat<ResumeCopie> {
    let compter = |sql: &str| cx.query_row(sql, [], |l| l.get::<_, u32>(0));
    let (prenom, nom) = cx.query_row("SELECT prenom, nom FROM assistante", [], |l| {
        Ok((l.get(0)?, l.get(1)?))
    })?;
    let annees = cx
        .prepare("SELECT DISTINCT annee FROM mois WHERE supprime_le IS NULL ORDER BY annee")?
        .query_map([], |l| l.get(0))?
        .collect::<Result<_, _>>()?;
    Ok(ResumeCopie {
        faite_le,
        prenom,
        nom,
        annees,
        mois_clotures: compter(
            "SELECT count(*) FROM mois WHERE cloture = 1 AND supprime_le IS NULL",
        )?,
        enfants: compter("SELECT count(*) FROM enfant WHERE supprime_le IS NULL")?,
        photos: compter("SELECT count(*) FROM photo")?,
    })
}
