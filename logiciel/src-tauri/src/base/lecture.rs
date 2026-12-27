use std::collections::HashMap;
use std::hash::Hash;

use rusqlite::{Connection, OptionalExtension, Row};

use super::modele::*;
use super::{Base, Erreur, Resultat};

fn liste<T>(
    cx: &Connection,
    sql: &str,
    ligne: impl FnMut(&Row) -> rusqlite::Result<T>,
) -> Resultat<Vec<T>> {
    let mut requete = cx.prepare_cached(sql)?;
    let lignes = requete.query_map([], ligne)?.collect::<Result<_, _>>()?;
    Ok(lignes)
}

/// Lignes rangées par propriétaire, dans l'ordre de la requête.
struct Groupes<C, T>(HashMap<C, Vec<T>>);
impl<C: Hash + Eq, T> Groupes<C, T> {
    fn lire(
        cx: &Connection,
        sql: &str,
        ligne: impl FnMut(&Row) -> rusqlite::Result<(C, T)>,
    ) -> Resultat<Self> {
        let mut g: HashMap<C, Vec<T>> = HashMap::new();
        for (cle, valeur) in liste(cx, sql, ligne)? {
            g.entry(cle).or_default().push(valeur);
        }
        Ok(Self(g))
    }
    fn prendre(&mut self, cle: &C) -> Vec<T> {
        self.0.remove(cle).unwrap_or_default()
    }
}

fn creneau(l: &Row, colonne: usize) -> rusqlite::Result<Creneau> {
    Ok(Creneau {
        arrivee: l.get(colonne)?,
        depart: l.get(colonne + 1)?,
    })
}

impl Base {
    pub fn lire_dossier(&self) -> Resultat<Dossier> {
        dossier(&self.cx)
    }

    /// `None` : aucune reprise, ou base d'un ancien modèle ; toute différence est alors à décider.
    pub fn lire_base_reprise(&self) -> Resultat<Option<Dossier>> {
        base_reprise(&self.cx)
    }

    pub fn lire_photos_reprises(&self) -> Resultat<Vec<PhotoReprise>> {
        photos_reprises(&self.cx)
    }
}

pub(super) fn photos_reprises(cx: &Connection) -> Resultat<Vec<PhotoReprise>> {
    liste(
        cx,
        "SELECT annee, mois, face, modifie_le, etat FROM reprise_photo ORDER BY annee, mois, face",
        |l| {
            Ok(PhotoReprise {
                annee: l.get(0)?,
                mois: l.get(1)?,
                face: l.get(2)?,
                modifie_le: l.get(3)?,
                etat: l.get(4)?,
            })
        },
    )
}

pub(super) fn base_reprise(cx: &Connection) -> Resultat<Option<Dossier>> {
    let Some(texte) = cx
        .query_row("SELECT base FROM reprise", [], |l| l.get::<_, String>(0))
        .optional()?
    else {
        return Ok(None);
    };
    let illisible = |_| Erreur::abime("base de reprise illisible");
    let v: serde_json::Value = serde_json::from_str(&texte).map_err(illisible)?;
    if v["version"]
        .as_u64()
        .is_some_and(|n| n < u64::from(VERSION_DONNEES))
    {
        return Ok(None);
    }
    serde_json::from_value(v).map(Some).map_err(illisible)
}

pub(super) fn dossier(cx: &Connection) -> Resultat<Dossier> {
    let (prenom, nom, employeur) =
        cx.query_row("SELECT prenom, nom, employeur FROM assistante", [], |l| {
            Ok((l.get(0)?, l.get(1)?, l.get(2)?))
        })?;
    let reglages = cx.query_row(
        "SELECT taille_texte, animations, vue_saisie, chercher_mises_a_jour FROM reglages",
        [],
        |l| {
            Ok(Reglages {
                taille_texte: l.get(0)?,
                animations: l.get(1)?,
                vue_saisie: l.get(2)?,
                chercher_mises_a_jour: l.get(3)?,
            })
        },
    )?;
    Ok(Dossier {
        version: VERSION_DONNEES,
        prenom,
        nom,
        employeur,
        enfants: enfants(cx)?,
        absences: liste(
            cx,
            "SELECT id, du, au, motif, modifie_le, supprime_le FROM absence ORDER BY rang",
            |l| {
                Ok(AbsencePrevue {
                    id: l.get(0)?,
                    du: l.get(1)?,
                    au: l.get(2)?,
                    motif: l.get(3)?,
                    modifie_le: l.get(4)?,
                    supprime_le: l.get(5)?,
                })
            },
        )?,
        smic_ajoutes: liste(
            cx,
            "SELECT du, montant_centimes FROM smic_ajoute ORDER BY rang",
            |l| {
                Ok(SmicAjoute {
                    du: l.get(0)?,
                    montant: l.get(1)?,
                })
            },
        )?,
        reglages,
        annees: annees(cx)?,
        mois: mois(cx)?,
    })
}

fn enfants(cx: &Connection) -> Resultat<Vec<Enfant>> {
    let mut jours: Groupes<(Id, i64), (usize, Creneau)> = Groupes::lire(
        cx,
        "SELECT enfant, rang, jour_semaine - 1, arrivee_minutes, depart_minutes FROM horaire_jour",
        |l| Ok(((l.get(0)?, l.get(1)?), (l.get(2)?, creneau(l, 3)?))),
    )?;
    let mut horaires: Groupes<Id, Horaire> = Groupes::lire(
        cx,
        "SELECT enfant, rang, du FROM horaire ORDER BY enfant, rang",
        |l| {
            let cle: (Id, i64) = (l.get(0)?, l.get(1)?);
            let mut semaine = Semaine::default();
            for (jour, c) in jours.prendre(&cle) {
                if let Some(case) = semaine.get_mut(jour) {
                    *case = Some(c);
                }
            }
            Ok((
                cle.0,
                Horaire {
                    du: l.get(2)?,
                    semaine,
                },
            ))
        },
    )?;
    let periodes = |genre: &str| -> Resultat<Groupes<Id, Periode>> {
        let sql = format!("SELECT enfant, du, au FROM periode_enfant WHERE genre = '{genre}' ORDER BY enfant, rang");
        Groupes::lire(cx, &sql, |l| {
            Ok((
                l.get(0)?,
                Periode {
                    du: l.get(1)?,
                    au: l.get(2)?,
                },
            ))
        })
    };
    let (mut majore, mut repas) = (periodes("salaire-majore")?, periodes("repas-fournis")?);
    liste(
        cx,
        "SELECT id, prenom, premier_jour, dernier_jour, ancien_id, modifie_le, supprime_le FROM enfant ORDER BY rang",
        |l| {
            let id: Id = l.get(0)?;
            Ok(Enfant {
                prenom: l.get(1)?,
                premier_jour: l.get(2)?,
                dernier_jour: l.get(3)?,
                horaires: horaires.prendre(&id),
                salaire_majore: majore.prendre(&id),
                repas_fournis: repas.prendre(&id),
                ancien_id: l.get(4)?,
                modifie_le: l.get(5)?,
                supprime_le: l.get(6)?,
                id,
            })
        },
    )
}

fn annees(cx: &Connection) -> Resultat<Vec<Annee>> {
    liste(
        cx,
        "SELECT annee, declaree, regle_smic, smic_impose_centimes, rtt_jours, rtt_du, rtt_au, modifie_le, supprime_le,
                rtt_actif, declare_recu_centimes, declare_abattement_centimes, declare_reste_imposable_centimes,
                forfait_repas_centimes
         FROM annee ORDER BY rang",
        |l| {
            let rtt = match (l.get(9)?, l.get(5)?, l.get(6)?) {
                (Some(actif), Some(du), Some(au)) => Some(Rtt { actif, jours: l.get(4)?, du, au }),
                _ => None,
            };
            let montants_declares = match (l.get(10)?, l.get(11)?, l.get(12)?) {
                (Some(recu), Some(abattement), Some(reste_imposable)) => {
                    Some(MontantsDeclares { recu, abattement, reste_imposable })
                }
                _ => None,
            };
            Ok(Annee {
                annee: l.get(0)?,
                declaree: l.get(1)?,
                regle_smic: l.get(2)?,
                smic_impose: l.get(3)?,
                forfait_repas: l.get(13)?,
                rtt,
                montants_declares,
                modifie_le: l.get(7)?,
                supprime_le: l.get(8)?,
            })
        },
    )
}

fn mois(cx: &Connection) -> Resultat<Vec<Mois>> {
    let mut creneaux: Groupes<i64, Creneau> = Groupes::lire(
        cx,
        "SELECT presence, arrivee_minutes, depart_minutes FROM creneau ORDER BY presence, rang",
        |l| Ok((l.get(0)?, creneau(l, 1)?)),
    )?;
    let mut presences: Groupes<DateIso, Presence> = Groupes::lire(
        cx,
        "SELECT jour, id, enfant, relais_prenom, relais_ancien_id, motif_absence FROM presence ORDER BY jour, rang",
        |l| {
            let qui = match l.get(2)? {
                Some(enfant) => QuiEstLa::Enfant { enfant },
                None => QuiEstLa::Relais { prenom: l.get(3)?, ancien_id: l.get(4)? },
            };
            let venue = match l.get(5)? {
                Some(motif) => Venue::Absent(motif),
                None => Venue::Present(creneaux.prendre(&l.get(1)?)),
            };
            Ok((l.get(0)?, Presence { qui, venue }))
        },
    )?;
    let mut reunions: Groupes<DateIso, Creneau> = Groupes::lire(
        cx,
        "SELECT jour, debut_minutes, fin_minutes FROM reunion ORDER BY jour, rang",
        |l| Ok((l.get(0)?, creneau(l, 1)?)),
    )?;
    let mut jours: Groupes<(NumeroAnnee, NumeroMois), Jour> = Groupes::lire(
        cx,
        "SELECT annee, mois, date, sans_accueil, confirme FROM jour ORDER BY annee, mois, rang",
        |l| {
            let date: DateIso = l.get(2)?;
            let (presences, reunions) = (presences.prendre(&date), reunions.prendre(&date));
            Ok((
                (l.get(0)?, l.get(1)?),
                Jour {
                    date,
                    sans_accueil: l.get(3)?,
                    confirme: l.get(4)?,
                    presences,
                    reunions,
                },
            ))
        },
    )?;
    let mut relues: Groupes<(NumeroAnnee, NumeroMois), DateIso> = Groupes::lire(
        cx,
        "SELECT annee, mois, lundi FROM semaine_relue ORDER BY annee, mois, rang",
        |l| Ok(((l.get(0)?, l.get(1)?), l.get(2)?)),
    )?;
    liste(
        cx,
        "SELECT annee, mois, net_imposable_centimes, indemnites_centimes, presences_validees, cloture, modifie_le, supprime_le
         FROM mois ORDER BY rang",
        |l| {
            let cle = (l.get(0)?, l.get(1)?);
            Ok(Mois {
                annee: cle.0,
                mois: cle.1,
                net_imposable: l.get(2)?,
                indemnites: l.get(3)?,
                presences_validees: l.get(4)?,
                semaines_relues: relues.prendre(&cle),
                cloture: l.get(5)?,
                jours: jours.prendre(&cle),
                modifie_le: l.get(6)?,
                supprime_le: l.get(7)?,
            })
        },
    )
}
