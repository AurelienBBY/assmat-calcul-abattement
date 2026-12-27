//! Copies de sauvegarde : choix du fichier, double-clic, restauration. Aucun chemin ne part vers la fenêtre :
//! seulement un nom de fichier et une référence, valable jusqu'à la fermeture du logiciel.

use std::collections::{HashMap, VecDeque};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime, State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder, FilePath};

use crate::base::modele::NumeroAnnee;
use crate::base::{controler, livrer, derniere_copie, nom_propose, noter, noter_copie, Base, Code, CopieFaite, Erreur, EtatGarde, Preparee, ResumeCopie, Resultat};
use crate::commandes::{signaler, Etat};

const EXTENSION: &str = "abbmat";
/// Écouté par src/stockage/copies-tauri.ts.
const DEMANDE: &str = "copie-demandee";
const PROVISOIRE: &str = "provisoire";
const NAVIGATION: &str = "navigation.a-effacer";

#[derive(Default)]
pub struct Copies {
    /// Copies déjà contrôlées. Le verrou sert aussi à ne faire qu'une opération à la fois.
    ouvertes: Mutex<HashMap<String, Preparee>>,
    demandees: Mutex<VecDeque<PathBuf>>,
}
fn prendre<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CopieOuverte {
    #[serde(rename = "ref")]
    reference: String,
    nom_fichier: String,
    resume: ResumeCopie,
}

/// Place manquante : les copies ouvertes plus tôt, gardées pour rien, laissent la leur ; puis un second essai.
/// `sauf` : celle dont on a besoin.
fn avec_place<T>(dossier: &Path, ouvertes: &mut HashMap<String, Preparee>, sauf: &str, f: impl Fn(&HashMap<String, Preparee>, &Path) -> Resultat<T>) -> Resultat<T> {
    let lieu = provisoire(dossier)?;
    match f(ouvertes, &lieu) {
        Err(e) if e.code == Code::DisquePlein => {
            ouvertes.retain(|r, _| r == sauf);
            let garde = ouvertes.get(sauf).map(|p| p.fichier.clone());
            for f in fs::read_dir(&lieu)? {
                let f = f?.path();
                if Some(&f) != garde.as_ref() {
                    let _ = if f.is_dir() { fs::remove_dir_all(&f) } else { fs::remove_file(&f) };
                }
            }
            f(ouvertes, &lieu)
        }
        r => r,
    }
}

/// Efface les fichiers de travail, y compris ceux d'un arrêt brutal.
pub fn vider(etat: &Etat) {
    if let Ok(dossier) = etat.dossier() {
        let _ = fs::remove_dir_all(dossier.join(PROVISOIRE));
    }
}
fn provisoire(dossier: &Path) -> Resultat<PathBuf> {
    let p = dossier.join(PROVISOIRE);
    fs::create_dir_all(&p)?;
    Ok(p)
}

// --- Choix du fichier

/// Essais : le contenu de « essai-choix.txt », dans le dossier des données, remplace la réponse à la boîte de
/// dialogue (vide = choix annulé). N'existe pas dans la version distribuée.
#[cfg(debug_assertions)]
fn choix_d_essai(dossier: &Path, propose: Option<&str>) -> Option<Option<PathBuf>> {
    let reponse = fs::read_to_string(dossier.join("essai-choix.txt")).ok()?;
    let chemin = PathBuf::from(reponse.trim());
    Some(match (reponse.trim().is_empty(), propose) {
        (true, _) => None,
        (false, Some(nom)) if chemin.is_dir() => Some(chemin.join(nom)),
        _ => Some(chemin),
    })
}
#[cfg(not(debug_assertions))]
fn choix_d_essai(_: &Path, _: Option<&str>) -> Option<Option<PathBuf>> {
    None
}

fn boite<R: Runtime>(fenetre: &WebviewWindow<R>, titre: &str) -> FileDialogBuilder<R> {
    fenetre.dialog().file().set_parent(fenetre).set_title(titre).add_filter("Copie AB'assmat", &[EXTENSION])
}
fn chemin(f: Option<FilePath>) -> Option<PathBuf> {
    f.and_then(|f| f.into_path().ok())
}
fn est_une_copie(f: &Path) -> bool {
    f.extension().is_some_and(|e| e.eq_ignore_ascii_case(EXTENSION))
}

/// Selon le système, la boîte de dialogue n'ajoute pas toujours l'extension. Elle n'a alors pas pu demander s'il
/// fallait remplacer « nom.abbmat » : on ne remplace jamais ce fichier-là.
fn avec_extension(f: PathBuf) -> PathBuf {
    if est_une_copie(&f) {
        return f;
    }
    let base = f.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    (1u32..)
        .map(|n| f.with_file_name(if n == 1 { format!("{base}.{EXTENSION}") } else { format!("{base} ({n}).{EXTENSION}") }))
        .find(|c| !c.exists())
        .unwrap_or(f)
}

// --- Commandes

#[tauri::command(async)]
pub fn copie_faire<R: Runtime>(fenetre: WebviewWindow<R>, etat: State<'_, Etat>, copies: State<'_, Copies>) -> Resultat<Option<CopieFaite>> {
    let nom = etat.avec("copie_faire", |b| Ok(nom_propose(b.lire_dossier()?.prenom.as_str(), &b.date_locale()?)))?;
    let dossier = etat.dossier()?;
    let choix = choix_d_essai(dossier, Some(&nom))
        .unwrap_or_else(|| chemin(boite(&fenetre, "Faire une copie").set_file_name(&nom).blocking_save_file()));
    let Some(vers) = choix.map(avec_extension) else { return Ok(None) };
    let mut ouvertes = prendre(&copies.ouvertes);
    // La base n'est retenue que le temps de la lire : sur une clé lente, la saisie continue pendant l'écriture.
    let p = etat.avec("copie_faire", |b| avec_place(dossier, &mut ouvertes, "", |_, lieu| b.preparer_copie(lieu)))?;
    let r = signaler(dossier, "copie_faire", livrer(&p, &vers));
    let _ = fs::remove_file(&p.fichier);
    let faite = r?;
    // La copie est bonne même si sa date ne peut pas être notée.
    if noter_copie(dossier, &faite).is_err() {
        noter(dossier, "date de la dernière copie non notée");
    }
    Ok(Some(faite))
}

#[tauri::command(async)]
pub fn copie_derniere(etat: State<'_, Etat>) -> Resultat<Option<CopieFaite>> {
    Ok(derniere_copie(etat.dossier()?))
}

fn ouvrir(etat: &Etat, copies: &Copies, fichier: &Path) -> Resultat<CopieOuverte> {
    let dossier = etat.dossier()?;
    let mut ouvertes = prendre(&copies.ouvertes);
    let p = signaler(dossier, "copie_ouvrir", avec_place(dossier, &mut ouvertes, "", |_, lieu| controler(fichier, lieu)))?;
    let reference = p.empreinte.clone();
    let nom_fichier = fichier.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let ouverte = CopieOuverte { reference: reference.clone(), nom_fichier, resume: p.resume.clone() };
    ouvertes.insert(reference, p);
    Ok(ouverte)
}

#[tauri::command(async)]
pub fn copie_choisir<R: Runtime>(fenetre: WebviewWindow<R>, etat: State<'_, Etat>, copies: State<'_, Copies>) -> Resultat<Option<CopieOuverte>> {
    choix_d_essai(etat.dossier()?, None)
        .unwrap_or_else(|| chemin(boite(&fenetre, "Ouvrir une copie").blocking_pick_file()))
        .map(|f| ouvrir(&etat, &copies, &f))
        .transpose()
}

#[tauri::command(async)]
pub fn copie_demandee(etat: State<'_, Etat>, copies: State<'_, Copies>) -> Resultat<Option<CopieOuverte>> {
    let f = prendre(&copies.demandees).pop_front();
    f.map(|f| ouvrir(&etat, &copies, &f)).transpose()
}

#[tauri::command(async)]
pub fn copie_restaurer(etat: State<'_, Etat>, copies: State<'_, Copies>, reference: String) -> Resultat<()> {
    let mut ouvertes = prendre(&copies.ouvertes);
    let absente = || Erreur::nouvelle(Code::Introuvable, "Cette copie n'est plus ouverte. Choisissez-la de nouveau.", "");
    etat.agir("copie_restaurer", |base, dossier| {
        let base = Mutex::new(base);
        avec_place(dossier, &mut ouvertes, &reference, |ouvertes, lieu| {
            Base::restaurer(&mut prendre(&base), dossier, lieu, ouvertes.get(&reference).ok_or_else(absente)?)
        })
    })
}

#[tauri::command(async)]
pub fn copie_annuler_restauration(etat: State<'_, Etat>, copies: State<'_, Copies>) -> Resultat<bool> {
    let mut ouvertes = prendre(&copies.ouvertes);
    etat.agir("copie_annuler_restauration", |base, dossier| {
        let base = Mutex::new(base);
        avec_place(dossier, &mut ouvertes, "", |_, lieu| Base::annuler_restauration(&mut prendre(&base), dossier, lieu))
    })
}

#[tauri::command(async)]
pub fn copie_etats(etat: State<'_, Etat>, copies: State<'_, Copies>) -> Resultat<Vec<EtatGarde>> {
    let _une_a_la_fois = prendre(&copies.ouvertes);
    let dossier = etat.dossier()?;
    // Aussi quand la base ne s'ouvre plus : c'est là qu'ils servent le plus.
    etat.agir("copie_etats", |base, _| {
        if base.is_none() {
            *base = Base::ouvrir(dossier).ok();
        }
        Base::etats_gardes(base.as_ref(), dossier)
    })
}

#[tauri::command(async)]
pub fn copie_remettre_etat(etat: State<'_, Etat>, copies: State<'_, Copies>, reference: String) -> Resultat<()> {
    let mut ouvertes = prendre(&copies.ouvertes);
    etat.agir("copie_remettre_etat", |base, dossier| {
        let base = Mutex::new(base);
        avec_place(dossier, &mut ouvertes, "", |_, lieu| Base::remettre_etat(&mut prendre(&base), dossier, lieu, &reference))
    })
}

#[tauri::command(async)]
pub fn copie_oublier_etat(etat: State<'_, Etat>, copies: State<'_, Copies>, reference: String) -> Resultat<()> {
    let _une_a_la_fois = prendre(&copies.ouvertes);
    let dossier = etat.dossier()?;
    etat.avec("copie_oublier_etat", |b| b.oublier_etat(dossier, &reference))
}

/// Les copies ouvertes partent aussi : elles contiennent les mêmes données.
#[tauri::command(async)]
pub fn tout_effacer<R: Runtime>(fenetre: WebviewWindow<R>, etat: State<'_, Etat>, copies: State<'_, Copies>) -> Resultat<()> {
    let mut ouvertes = prendre(&copies.ouvertes);
    ouvertes.clear();
    prendre(&copies.demandees).clear();
    // Écrit avant d'effacer : après une coupure, l'ouverture suivante finira aussi ce côté-là.
    let repere = etat.dossier()?.join(NAVIGATION);
    fs::write(&repere, "")?;
    let r = etat.agir("tout_effacer", |base, dossier| {
        let base = Mutex::new(base);
        avec_place(dossier, &mut ouvertes, "", |_, lieu| Base::tout_effacer(&mut prendre(&base), dossier, lieu))
    });
    // Un échec peut laisser les données entières : la navigation reste alors aussi.
    let intactes = r.is_err()
        && etat.avec("tout_effacer", |b| b.lire_dossier()).map_or(true, |d| !(d.mois.is_empty() && d.enfants.is_empty() && d.prenom.as_str().is_empty()));
    if intactes {
        let _ = fs::remove_file(&repere);
    } else {
        finir_navigation(&fenetre, &repere);
    }
    r
}

/// La page garde un brouillon de première ouverture, prénoms compris, dans les fichiers du navigateur intégré.
/// Ils sont vidés par lui-même : la fenêtre continue de servir.
fn finir_navigation<R: Runtime>(fenetre: &WebviewWindow<R>, repere: &Path) {
    match fenetre.clear_all_browsing_data() {
        Ok(()) => {
            let _ = fs::remove_file(repere);
        }
        Err(_) => {
            if let Some(dossier) = repere.parent() {
                noter(dossier, "données de navigation à effacer à la prochaine ouverture");
            }
        }
    }
}
/// À l'ouverture, si le premier passage n'est pas allé au bout.
pub fn reprendre_navigation<R: Runtime>(app: &AppHandle<R>) {
    let Ok(repere) = app.state::<Etat>().dossier().map(|d| d.join(NAVIGATION)) else { return };
    if let (true, Some(fenetre)) = (repere.exists(), app.get_webview_window("main")) {
        finir_navigation(&fenetre, &repere);
    }
}

// --- Dossier de copie de l'ancien outil

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DossierPrepare {
    nom: String,
    crees: u32,
    /// Années dont l'ancien outil a déjà écrit les présences ici.
    deja_la: Vec<i64>,
    /// Fichiers qui feraient échouer l'ancien outil, ou lui feraient reprendre un mois plus ancien : rien n'est posé.
    a_retirer: Vec<String>,
    /// Fichiers restés en ligne (iCloud, OneDrive) : les lire les ferait venir, sans fin si la connexion manque. Rien n'est posé.
    a_telecharger: Vec<String>,
}

fn dossier_refuse(e: &std::io::Error) -> Erreur {
    use std::io::ErrorKind::{QuotaExceeded, StorageFull};
    let cause = format!("dossier : {:?}, système {:?}", e.kind(), e.raw_os_error());
    if matches!(e.kind(), StorageFull | QuotaExceeded) {
        return Erreur::nouvelle(Code::DisquePlein, "Il n'y a plus de place dans ce dossier. Libérez de la place, puis recommencez. Vos fichiers n'ont pas changé.", cause);
    }
    Erreur::nouvelle(Code::LectureSeule, "Impossible d'écrire dans ce dossier. Vérifiez que c'est bien celui de la copie de secours, puis recommencez.", cause)
}

/// Une copie d'année ou de photos de l'ancien outil. Un mois seul (très ancien format) y serait repris sans regarder
/// sa date, et tout autre fichier arrêterait la reprise : `None`.
fn copie_ancienne(texte: &[u8]) -> Option<(i64, bool)> {
    let v: serde_json::Value = serde_json::from_slice(texte.strip_prefix(b"\xef\xbb\xbf").unwrap_or(texte)).ok()?;
    let annee = v["year"].as_i64()?;
    match v["format"].as_str()? {
        "abmat-year" => Some((annee, v["demande"] != true)),
        "abmat-fiches" if v["photos"].is_object() => Some((annee, false)),
        _ => None,
    }
}

/// Nom du fichier s'il n'est pas encore sur l'ordinateur. Regardé sans l'ouvrir.
fn reste_en_ligne(nom: &str, infos: &fs::Metadata) -> Option<String> {
    if let Some(vrai) = nom.strip_prefix('.').and_then(|n| n.strip_suffix(".icloud")) {
        return Some(vrai.to_owned());
    }
    en_ligne(infos).then(|| nom.to_owned())
}
#[cfg(windows)]
fn en_ligne(infos: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    // OFFLINE, RECALL_ON_OPEN, RECALL_ON_DATA_ACCESS.
    infos.file_attributes() & (0x1000 | 0x4_0000 | 0x40_0000) != 0
}
/// Les Mac récents gardent le vrai nom, avec la marque SF_DATALESS.
#[cfg(target_os = "macos")]
fn en_ligne(infos: &fs::Metadata) -> bool {
    use std::os::macos::fs::MetadataExt;
    infos.st_flags() & 0x4000_0000 != 0
}
#[cfg(not(any(windows, target_os = "macos")))]
fn en_ligne(_: &fs::Metadata) -> bool {
    false
}
fn est_json(nom: &str) -> bool {
    Path::new(nom).extension().is_some_and(|e| e.eq_ignore_ascii_case("json"))
}

/// Le fichier n'apparaît sous son nom que complet, et jamais à la place d'un autre.
fn poser_demande(lieu: &Path, nom: &str, texte: &str) -> std::io::Result<u32> {
    let vers = lieu.join(nom);
    if vers.try_exists()? {
        return Ok(0);
    }
    let partiel = lieu.join("abassmat-demande.partiel");
    let r = fs::File::create(&partiel).and_then(|mut f| f.write_all(texte.as_bytes()).and_then(|()| f.sync_all())).and_then(|()| {
        // Un lien échoue si le nom est pris, même depuis un instant ; un changement de nom, lui, remplacerait.
        match fs::hard_link(&partiel, &vers) {
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => Ok(0),
            Ok(()) => Ok(1),
            Err(_) if vers.try_exists()? => Ok(0),
            Err(_) => fs::rename(&partiel, &vers).map(|()| 1),
        }
    });
    let _ = fs::remove_file(&partiel);
    r
}

/// L'ancien outil n'écrit les photos d'une année dans son dossier que lorsqu'une photo change, ou lorsqu'il relit un
/// fichier de photos de cette année. On y pose donc les fichiers qui manquent, vides et marqués `demande` : relus par
/// « Reprendre une copie (fichier) », ils n'ajoutent, ne changent et ne suppriment rien chez lui, et il les remplace
/// par les vrais.
#[tauri::command(async)]
pub fn copie_preparer_dossier<R: Runtime>(fenetre: WebviewWindow<R>, etat: State<'_, Etat>, annees: Vec<NumeroAnnee>) -> Resultat<Option<DossierPrepare>> {
    let dossier = etat.dossier()?;
    let choix = choix_d_essai(dossier, None).unwrap_or_else(|| {
        chemin(fenetre.dialog().file().set_parent(&fenetre).set_title("Dossier de la copie de secours").blocking_pick_folder())
    });
    choix.map(|lieu| signaler(dossier, "copie_preparer_dossier", preparer_dossier(&lieu, &annees))).transpose()
}

fn preparer_dossier(lieu: &Path, annees: &[NumeroAnnee]) -> Resultat<DossierPrepare> {
    let (mut deja_la, mut a_retirer, mut a_telecharger, mut reconnus) = (Vec::new(), Vec::new(), Vec::new(), 0);
    for f in fs::read_dir(lieu).map_err(|e| dossier_refuse(&e))? {
        let f = f.map_err(|e| dossier_refuse(&e))?;
        let (chemin, nom) = (f.path(), f.file_name().to_string_lossy().into_owned());
        if let Some(vrai) = f.metadata().ok().and_then(|i| reste_en_ligne(&nom, &i)) {
            a_telecharger.extend(est_json(&vrai).then_some(vrai));
            continue;
        }
        if !est_json(&nom) || nom.starts_with('.') || chemin.is_dir() {
            continue;
        }
        match fs::read(&chemin).ok().as_deref().and_then(copie_ancienne) {
            Some((annee, vraie)) => {
                reconnus += 1;
                deja_la.extend(vraie.then_some(annee));
            }
            None => a_retirer.push(nom),
        }
    }
    deja_la.sort_unstable();
    deja_la.dedup();
    a_retirer.sort();
    a_telecharger.sort();
    if reconnus == 0 && a_telecharger.is_empty() {
        return Err(Erreur::nouvelle(
            Code::Introuvable,
            "Ce dossier ne contient aucun fichier de l'ancien outil. Choisissez celui où se trouvent les fichiers « abattement-assmat-… ».",
            "",
        ));
    }
    let mut crees = 0;
    if a_retirer.is_empty() && a_telecharger.is_empty() {
        for a in annees.iter().map(|a| a.valeur()) {
            for (nom, texte) in [
                (format!("abattement-assmat-{a}.json"), format!(r#"{{"format":"abmat-year","version":2,"year":{a},"months":{{}},"demande":true}}"#)),
                (format!("abattement-assmat-{a}-fiches.json"), format!(r#"{{"format":"abmat-fiches","version":1,"year":{a},"photos":{{}},"demande":true}}"#)),
            ] {
                crees += poser_demande(lieu, &nom, &texte).map_err(|e| dossier_refuse(&e))?;
            }
        }
    }
    let nom = lieu.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    Ok(DossierPrepare { nom, crees, deja_la, a_retirer, a_telecharger })
}

// --- Double-clic sur une copie. Rien n'est restauré ici : la fenêtre demande toujours confirmation.

pub fn demander<R: Runtime>(app: &AppHandle<R>, fichier: PathBuf) {
    prendre(&app.state::<Copies>().demandees).push_back(fichier);
    devant(app);
    // Si la page n'est pas encore prête, elle demandera elle-même.
    let _ = app.emit(DEMANDE, ());
}

fn devant<R: Runtime>(app: &AppHandle<R>) {
    if let Some(f) = app.get_webview_window("main") {
        let _ = f.unminimize();
        let _ = f.show();
        let _ = f.set_focus();
    }
}

/// Premier fichier « .abbmat » parmi les arguments ; `lieu` : dossier de départ, pour un chemin relatif.
fn dans_les_arguments<'a>(arguments: impl Iterator<Item = &'a Path>, lieu: &Path) -> Option<PathBuf> {
    arguments.skip(1).find(|a| est_une_copie(a)).map(|a| lieu.join(a))
}

pub fn ouverture_au_demarrage<R: Runtime>(app: &AppHandle<R>) {
    let arguments: Vec<PathBuf> = std::env::args_os().map(PathBuf::from).collect();
    if let Some(f) = dans_les_arguments(arguments.iter().map(PathBuf::as_path), Path::new("")) {
        demander(app, f);
    }
}

/// Le logiciel a été lancé une seconde fois : la fenêtre déjà ouverte revient devant, avec le fichier s'il y en a un.
pub fn autre_ouverture<R: Runtime>(app: &AppHandle<R>, arguments: &[String], lieu: &Path) {
    match dans_les_arguments(arguments.iter().map(Path::new), lieu) {
        Some(f) => demander(app, f),
        None => devant(app),
    }
}
