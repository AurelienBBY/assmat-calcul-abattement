//! Remplacement de toutes les données, en une seule fois : par celles d'une copie, par un état gardé, ou par rien.
//!
//! La nouvelle base est construite et contrôlée à part, puis prend la place de l'ancienne par un seul
//! changement de nom : une coupure laisse soit tout l'ancien, soit tout le nouveau.

use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde::Serialize;
use sha2::{Digest, Sha256};

use super::copies::{copier_lignes, empreinte_contenu, preparer, resumer, Partiel, Preparee};
use super::modele::TailleTexte;
use super::ouverture::{
    a_cote, effacer, graver, insister, longueur, mettre_les_restes_de_cote, prendre_verrou,
    COPIE_EN_COURS, FICHIER, MONTEES, TEMOIN, VERROU,
};
use super::{noter, photos, Base, Code, Erreur, Resultat, ResumeCopie};

/// Suivi d'un numéro, et non d'une date : l'horloge de l'ordinateur peut reculer.
const AVANT: &str = "donnees-avant-restauration-";
const ABIMEES: &str = "donnees-abimees-";
/// La première, et les deux dernières.
const ABIMEES_GARDEES: usize = 3;

fn inchange(e: Erreur) -> Erreur {
    let message = match e.code {
        Code::DisquePlein => "Il n'y a pas assez de place sur l'ordinateur pour cette opération. Vos données n'ont pas changé.",
        Code::Autre | Code::FichierAbime => "Ces données n'ont pas pu être mises en place. Vos données d'ici n'ont pas changé.",
        _ => return e,
    };
    Erreur {
        message: message.into(),
        ..e
    }
}

/// État d'avant une restauration, toujours sur l'ordinateur.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EtatGarde {
    #[serde(rename = "ref")]
    pub reference: String,
    pub garde_le: String,
    pub octets: u64,
    /// Celui d'avant la toute dernière restauration.
    pub dernier: bool,
    /// `None` : ce fichier ne se lit plus.
    pub resume: Option<ResumeCopie>,
}

/// Ce que la restauration trouve à la place des données.
enum Avant {
    /// Le nom sous lequel l'état actuel est ou sera gardé ; vrai s'il l'est déjà.
    Sain {
        nom: String,
        deja: bool,
        empreinte: String,
    },
    Abime,
    Disparu,
}

/// Fichiers `debut` + numéro + « .sqlite », du plus ancien au plus récent.
fn numerotes(dossier: &Path, debut: &str) -> Resultat<Vec<(u64, String)>> {
    let mut l = Vec::new();
    for f in fs::read_dir(dossier)? {
        let Ok(nom) = f?.file_name().into_string() else {
            continue;
        };
        let numero = nom
            .strip_prefix(debut)
            .and_then(|n| n.strip_suffix(".sqlite"))
            .and_then(|n| n.parse().ok());
        l.extend(numero.map(|n| (n, nom)));
    }
    l.sort();
    Ok(l)
}
fn nom_suivant(dossier: &Path, debut: &str) -> Resultat<String> {
    let n = numerotes(dossier, debut)?.last().map_or(1, |(n, _)| n + 1);
    Ok(format!("{debut}{n:06}.sqlite"))
}
fn ouvrir_a_part(fichier: &Path) -> Resultat<Connection> {
    let cx = Connection::open_with_flags(fichier, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    cx.pragma_update(None, "trusted_schema", false)?;
    Ok(cx)
}
fn local(cx: &Connection, cle: &str) -> Resultat<Option<String>> {
    Ok(cx
        .query_row("SELECT valeur FROM local WHERE cle = ?", [cle], |l| {
            l.get(0)
        })
        .optional()?)
}
fn empreinte_gardee(fichier: &Path) -> Option<String> {
    ouvrir_a_part(fichier)
        .and_then(|cx| local(&cx, "garde_empreinte"))
        .ok()
        .flatten()
}

impl Base {
    fn retenir(&mut self, cle: &str, valeur: Option<&str>) -> Resultat<()> {
        self.ecrire(|tx| {
            match valeur {
                Some(v) => tx.execute(
                    "INSERT OR REPLACE INTO local (cle, valeur) VALUES (?, ?)",
                    params![cle, v],
                )?,
                None => tx.execute("DELETE FROM local WHERE cle = ?", [cle])?,
            };
            Ok(())
        })
    }

    fn ouverte<'a>(base: &'a mut Option<Self>, dossier: &Path) -> Resultat<&'a mut Self> {
        let b = match base.take() {
            Some(b) => b,
            None => Self::ouvrir(dossier)?,
        };
        Ok(base.insert(b))
    }

    /// Ferme la base si elle est ouverte, met la copie à sa place et l'ouvre. En cas d'échec, `base` peut rester
    /// vide : la prochaine demande rouvre les données, inchangées.
    pub fn restaurer(
        base: &mut Option<Self>,
        dossier: &Path,
        provisoire: &Path,
        p: &Preparee,
    ) -> Resultat<()> {
        // Contrôle fait à neuf : elles ont pu être abîmées ou rétablies depuis le dernier essai.
        if base.is_none() {
            match Self::ouvrir(dossier) {
                Ok(b) => *base = Some(b),
                Err(e)
                    if matches!(
                        e.code,
                        Code::FichierAbime | Code::DonneesDisparues | Code::Autre
                    ) => {}
                Err(e) => return Err(inchange(e)),
            }
        }
        let fichier = dossier.join(FICHIER);
        let avant = match base {
            Some(b) => b.nommer(dossier).map_err(inchange)?,
            None if fichier.try_exists()? => Avant::Abime,
            None => Avant::Disparu,
        };
        let neuve = neuve(provisoire, |lieu| {
            let source = ouvrir_a_part(&p.fichier)?;
            copier_lignes(&source, &lieu.join(FICHIER))?;
            drop(source);
            let mut b = Self::ouvrir(lieu)?;
            if b.lire_dossier()? != p.dossier || photos::verifier_toutes(&b.cx)? != p.resume.photos
            {
                return Err(Erreur::autre("base restaurée différente de la copie"));
            }
            if let Avant::Sain { nom, .. } = &avant {
                b.retenir("avant", Some(nom))?;
            }
            Ok(b)
        })
        .map_err(inchange)?;
        let verrou = match base.take() {
            Some(b) => b.fermer(),
            None => prendre_verrou(dossier),
        }
        .map_err(inchange)?;
        let creee = mettre_de_cote(dossier, &fichier, &avant).map_err(inchange)?;
        if let Err(e) = insister(|| fs::rename(&neuve, &fichier)) {
            if let Some(creee) = creee {
                let _ = effacer(&creee);
            }
            return Err(inchange(e.into()));
        }
        graver(dossier)?;
        let b = base.insert(Self::demarrer_avec(verrou, dossier, MONTEES, false)?);
        // Seulement du ménage : un échec ici ne change rien au résultat.
        if let Err(e) = b.menage(dossier, &p.contenu) {
            noter(dossier, &format!("ménage : {:?}, {}", e.code, e.cause));
        }
        Ok(())
    }

    /// L'état actuel est peut-être déjà gardé : essayer trois copies de suite n'en crée pas trois fois le même.
    fn nommer(&self, dossier: &Path) -> Resultat<Avant> {
        let empreinte = empreinte_contenu(&self.cx, &self.lire_dossier()?)?;
        let deja = numerotes(dossier, AVANT)?
            .into_iter()
            .rev()
            .find(|(_, n)| empreinte_gardee(&dossier.join(n)).as_ref() == Some(&empreinte));
        Ok(match deja {
            Some((_, nom)) => Avant::Sain {
                nom,
                deja: true,
                empreinte,
            },
            None => Avant::Sain {
                nom: nom_suivant(dossier, AVANT)?,
                deja: false,
                empreinte,
            },
        })
    }

    /// Remet l'état d'avant la dernière restauration. L'état actuel est gardé à son tour : rien n'est perdu.
    pub fn annuler_restauration(
        base: &mut Option<Self>,
        dossier: &Path,
        provisoire: &Path,
    ) -> Resultat<bool> {
        match local(&Self::ouverte(base, dossier)?.cx, "avant")? {
            Some(nom) if dossier.join(&nom).try_exists()? => {
                Self::remettre(base, dossier, provisoire, &nom).map(|()| true)
            }
            _ => Ok(false),
        }
    }

    /// Remet un état gardé, n'importe lequel.
    pub fn remettre_etat(
        base: &mut Option<Self>,
        dossier: &Path,
        provisoire: &Path,
        reference: &str,
    ) -> Resultat<()> {
        let nom = etat_nomme(dossier, reference)?;
        Self::remettre(base, dossier, provisoire, &nom)
    }

    fn remettre(
        base: &mut Option<Self>,
        dossier: &Path,
        provisoire: &Path,
        nom: &str,
    ) -> Resultat<()> {
        let essai = Partiel(provisoire.join("etat-avant.sqlite"));
        let p = (|| {
            for suffixe in ["", "-journal", "-wal", "-shm"] {
                effacer(&a_cote(&essai.0, suffixe))?;
            }
            fs::copy(dossier.join(nom), &essai.0)?;
            preparer(essai.0.clone(), String::new(), String::new())
        })()
        .map_err(inchange)?;
        Self::restaurer(base, dossier, provisoire, &p)
    }

    /// Du plus récent au plus ancien.
    pub fn etats_gardes(base: Option<&Self>, dossier: &Path) -> Resultat<Vec<EtatGarde>> {
        let cite = base.map(|b| local(&b.cx, "avant")).transpose()?.flatten();
        let mut l = Vec::new();
        for (numero, nom) in numerotes(dossier, AVANT)?.into_iter().rev() {
            let fichier = dossier.join(&nom);
            let lu = (|| {
                let cx = ouvrir_a_part(&fichier)?;
                let le = local(&cx, "garde_le")?.unwrap_or_default();
                let resume = resumer(&cx, le.clone())?;
                Resultat::Ok((le, resume))
            })()
            .ok();
            let (garde_le, resume) = lu.map_or_else(Default::default, |(le, r)| (le, Some(r)));
            l.push(EtatGarde {
                reference: numero.to_string(),
                garde_le,
                octets: longueur(&fichier)?,
                dernier: cite.as_ref() == Some(&nom),
                resume,
            });
        }
        Ok(l)
    }

    /// Sur demande de l'utilisatrice seulement.
    pub fn oublier_etat(&mut self, dossier: &Path, reference: &str) -> Resultat<()> {
        let nom = etat_nomme(dossier, reference)?;
        if local(&self.cx, "avant")?.as_ref() == Some(&nom) {
            self.retenir("avant", None)?;
        }
        effacer(&dossier.join(nom))?;
        graver(dossier)
    }

    /// Seul effacement d'office : un état identique à ce que la base contient maintenant. Une copie faite un jour n'est
    /// pas une raison suffisante, son fichier a pu être remplacé ou perdu depuis. Chaque contenu n'est gardé qu'une
    /// fois (voir `nommer`), et l'utilisatrice efface le reste elle-même.
    fn menage(&self, dossier: &Path, ici: &str) -> Resultat<()> {
        let cite = local(&self.cx, "avant")?;
        for (_, nom) in numerotes(dossier, AVANT)? {
            if cite.as_ref() != Some(&nom)
                && empreinte_gardee(&dossier.join(&nom)).as_deref() == Some(ici)
            {
                effacer(&dossier.join(nom))?;
            }
        }
        Ok(())
    }

    /// Efface tout, sauf la taille du texte et les animations. Une base neuve remplace l'ancienne : ni page libre, ni journal ne
    /// gardent quoi que ce soit, ce qu'un effacement ligne à ligne ne garantit pas aussi simplement.
    ///
    /// Limite : les fichiers supprimés ne sont pas réécrits. Un logiciel de récupération peut encore en trouver des
    /// morceaux sur le disque, tant que leur place n'a pas resservi ; sur un disque SSD, réécrire par-dessus n'y
    /// changerait rien, car il écrit ailleurs. Seul le chiffrement du disque par le système protège contre cela.
    pub fn tout_effacer(
        base: &mut Option<Self>,
        dossier: &Path,
        provisoire: &Path,
    ) -> Resultat<()> {
        let garde: (TailleTexte, bool) = Self::ouverte(base, dossier)?.cx.query_row(
            "SELECT taille_texte, animations FROM reglages",
            [],
            |l| Ok((l.get(0)?, l.get(1)?)),
        )?;
        let neuve = neuve(provisoire, |lieu| {
            let mut b = Self::ouvrir(lieu)?;
            b.ecrire(|tx| {
                tx.execute(
                    "UPDATE reglages SET taille_texte = ?, animations = ?",
                    params![garde.0, garde.1],
                )?;
                Ok(())
            })?;
            b.retenir("effacement", Some("à finir"))?;
            Ok(b)
        })
        .map_err(inchange)?;
        let verrou = match base.take() {
            Some(b) => b.fermer(),
            None => prendre_verrou(dossier),
        }
        .map_err(inchange)?;
        let fichier = dossier.join(FICHIER);
        insister(|| fs::rename(&neuve, &fichier)).map_err(|e| inchange(e.into()))?;
        graver(dossier)?;
        // L'ouverture finit l'effacement, comme elle le ferait après une coupure.
        let b = base.insert(Self::demarrer_avec(verrou, dossier, MONTEES, false)?);
        if local(&b.cx, "effacement")?.is_some() {
            return Err(Erreur::nouvelle(
                Code::Autre,
                "Vos données sont effacées, mais un ancien fichier est encore utilisé par l'ordinateur. Il sera effacé à la prochaine ouverture du logiciel.",
                "effacement à finir",
            ));
        }
        Ok(())
    }

    /// Ne bloque jamais l'ouverture : ce qui résiste est repris à la suivante.
    pub(super) fn finir_effacement(&mut self, dossier: &Path) -> Resultat<()> {
        if local(&self.cx, "effacement")?.is_none() {
            return Ok(());
        }
        match effacer_les_restes(dossier) {
            Ok(()) => self.retenir("effacement", None),
            Err(e) => {
                noter(
                    dossier,
                    &format!("effacement à finir : {:?}, {}", e.code, e.cause),
                );
                Ok(())
            }
        }
    }
}

/// Un fichier qui résiste n'empêche pas d'effacer les autres.
fn effacer_les_restes(dossier: &Path) -> Resultat<()> {
    let provisoire = dossier.join("provisoire");
    let mut r = if provisoire.try_exists()? {
        insister(|| fs::remove_dir_all(&provisoire)).map_err(Erreur::from)
    } else {
        Ok(())
    };
    for f in fs::read_dir(dossier)? {
        let nom = f?.file_name();
        let Some(n) = nom.to_str() else { continue };
        // Tout ce que le logiciel a pu mettre de côté commence ainsi ; un nom futur sera donc effacé aussi.
        let a_nous = n.starts_with("donnees") || n.starts_with("copies.");
        if a_nous && !n.starts_with(FICHIER) && n != VERROU && n != TEMOIN {
            r = r.and(effacer(&dossier.join(n)));
        }
    }
    r.and_then(|()| graver(dossier))
}

fn etat_nomme(dossier: &Path, reference: &str) -> Resultat<String> {
    let l = numerotes(dossier, AVANT)?;
    let trouve = l.into_iter().find(|(n, _)| n.to_string() == reference);
    trouve.map(|(_, nom)| nom).ok_or_else(|| {
        Erreur::nouvelle(
            Code::Introuvable,
            "Ces données gardées n'existent plus.",
            "",
        )
    })
}

/// Base neuve, aux réglages de sûreté du logiciel, dans un dossier de travail ; rend son fichier, fermé et sur le disque.
fn neuve(provisoire: &Path, remplir: impl FnOnce(&Path) -> Resultat<Base>) -> Resultat<PathBuf> {
    let lieu = provisoire.join("neuve");
    if lieu.try_exists()? {
        insister(|| fs::remove_dir_all(&lieu))?;
    }
    drop(Base::ouvrir(&lieu)?.fermer()?);
    drop(remplir(&lieu)?.fermer()?);
    let fichier = lieu.join(FICHIER);
    File::options().write(true).open(&fichier)?.sync_all()?;
    Ok(fichier)
}

fn empreinte_fichier(f: &Path) -> Resultat<Vec<u8>> {
    let (mut f, mut h, mut morceau) = (File::open(f)?, Sha256::new(), vec![0; 256 * 1024]);
    loop {
        match f.read(&mut morceau)? {
            0 => return Ok(h.finalize().to_vec()),
            n => h.update(&morceau[..n]),
        }
    }
}

/// L'état actuel est copié, pas déplacé : tant que le changement de nom n'a pas eu lieu, il reste en place.
/// Rend le fichier créé, à effacer si la suite échoue.
fn mettre_de_cote(dossier: &Path, fichier: &Path, avant: &Avant) -> Resultat<Option<PathBuf>> {
    let copier = |de: &Path, vers: &Path, dater: Option<&str>| -> Resultat<()> {
        // Ratée, elle s'efface : sur un disque plein, elle empêcherait même de rouvrir les données.
        let partiel = Partiel(dossier.join(COPIE_EN_COURS));
        fs::copy(de, &partiel.0)?;
        if let Some(empreinte) = dater {
            let cx = ouvrir_a_part(&partiel.0)?;
            cx.pragma_update_and_check(None, "journal_mode", "DELETE", |_| Ok(()))?;
            cx.execute("INSERT OR REPLACE INTO local VALUES ('garde_le', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), ('garde_empreinte', ?)", [empreinte])?;
            cx.close().map_err(|(_, e)| e)?;
        }
        File::options().write(true).open(&partiel.0)?.sync_all()?;
        insister(|| fs::rename(&partiel.0, vers))?;
        graver(dossier)
    };
    match avant {
        Avant::Sain { deja: true, .. } => Ok(None),
        Avant::Sain { nom, empreinte, .. } => {
            let vers = dossier.join(nom);
            copier(fichier, &vers, Some(empreinte))?;
            Ok(Some(vers))
        }
        Avant::Abime => {
            let gardees = numerotes(dossier, ABIMEES)?;
            // La même base abîmée, remplacée puis revenue : une fois suffit.
            let deja = empreinte_fichier(fichier).ok().filter(|e| {
                gardees
                    .iter()
                    .any(|(_, n)| empreinte_fichier(&dossier.join(n)).is_ok_and(|x| x == *e))
            });
            if deja.is_none() || longueur(&a_cote(fichier, "-wal"))? > 0 {
                let vers = dossier.join(nom_suivant(dossier, ABIMEES)?);
                for suffixe in ["-wal", "-journal", ""] {
                    let (de, vers) = (a_cote(fichier, suffixe), a_cote(&vers, suffixe));
                    if !de.try_exists()? {
                        continue;
                    }
                    match copier(&de, &vers, None) {
                        Ok(()) => {}
                        // Un disque malade ne laisse plus rien lire : la base illisible change alors seulement de nom.
                        Err(e) if e.code == Code::Autre => insister(|| fs::rename(&de, &vers))?,
                        Err(e) => return Err(e),
                    }
                }
                let trop = (gardees.len() + 1).saturating_sub(ABIMEES_GARDEES);
                for (_, nom) in gardees.iter().skip(1).take(trop) {
                    for suffixe in ["-wal", "-journal", ""] {
                        effacer(&a_cote(&dossier.join(nom), suffixe))?;
                    }
                    noter(dossier, "ancienne base abîmée effacée");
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
