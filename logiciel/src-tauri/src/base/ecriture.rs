use std::collections::HashSet;
use std::hash::Hash;

use rusqlite::{params, Params, Transaction, TransactionBehavior};

use super::modele::*;
use super::{Base, Code, Erreur, Resultat};

fn faire(tx: &Transaction, sql: &str, valeurs: impl Params) -> Resultat<usize> {
    Ok(tx.prepare_cached(sql)?.execute(valeurs)?)
}

/// Une liste où le même élément figure deux fois est refusée : en garder un seul serait une perte.
fn sans_doublon<C: Hash + Eq>(cles: impl Iterator<Item = C>) -> Resultat<()> {
    let mut vues = HashSet::new();
    for c in cles {
        if !vues.insert(c) {
            return Err(Erreur::refusee("élément en double"));
        }
    }
    Ok(())
}

impl Base {
    /// Tout ou rien : la moindre erreur annule l'ensemble.
    pub(super) fn ecrire(&mut self, f: impl FnOnce(&Transaction) -> Resultat<()>) -> Resultat<()> {
        self.reprendre_journal()?;
        let tx = self
            .cx
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        f(&tx)?;
        tx.commit()?;
        self.alleger_journal();
        Ok(())
    }

    pub fn ecrire_identite(&mut self, i: &Identite) -> Resultat<()> {
        self.ecrire(|tx| identite(tx, &i.prenom, &i.nom, &i.employeur))
    }

    pub fn ecrire_reglages(&mut self, r: &Reglages) -> Resultat<()> {
        self.ecrire(|tx| reglages(tx, r))
    }

    pub fn ecrire_employeur(&mut self, e: &Employeur) -> Resultat<()> {
        self.ecrire(|tx| employeur(tx, e))
    }

    /// Remplace toute la liste. Les données des modules retirés de la liste restent.
    pub fn ecrire_modules(&mut self, l: &[ModuleRegle]) -> Resultat<()> {
        sans_doublon(l.iter().map(|m| &m.id))?;
        self.ecrire(|tx| modules(tx, l))
    }

    /// Une valeur vide retire la donnée.
    pub fn ecrire_donnee_module(&mut self, d: &DonneeModule) -> Resultat<()> {
        self.ecrire(|tx| {
            if d.valeur.est_vide() {
                faire(
                    tx,
                    "DELETE FROM module_donnee WHERE module = ? AND cle = ?",
                    params![d.module, d.cle],
                )?;
                return Ok(());
            }
            donnee_module(tx, d)
        })
    }

    pub fn ecrire_smic_ajoutes(&mut self, l: &[SmicAjoute]) -> Resultat<()> {
        self.ecrire(|tx| smic_ajoutes(tx, l))
    }

    pub fn ecrire_ensemble(&mut self, l: &Ensemble) -> Resultat<()> {
        if let Some(liste) = &l.modules {
            sans_doublon(liste.iter().map(|m| &m.id))?;
        }
        self.ecrire(|tx| {
            if let Some(e) = &l.employeur {
                employeur(tx, e)?;
            }
            if let Some(liste) = &l.modules {
                modules(tx, liste)?;
            }
            for e in &l.enfants {
                enfant(tx, e)?;
            }
            for a in &l.absences {
                absence(tx, a)?;
            }
            for a in &l.annees {
                annee(tx, a, a.annee.valeur())?;
            }
            for m in &l.mois {
                mois(tx, m, 0)?;
            }
            // Écrire une année ou un mois remet la liste dans l'ordre du calendrier.
            if !l.annees.is_empty() {
                faire(tx, "UPDATE annee SET rang = annee WHERE rang <> annee", [])?;
            }
            if !l.mois.is_empty() {
                faire(
                    tx,
                    "UPDATE mois SET rang = annee * 12 + mois WHERE rang <> annee * 12 + mois",
                    [],
                )?;
            }
            Ok(())
        })
    }

    /// Les photos ne changent pas.
    pub fn remplacer_dossier(&mut self, d: &Dossier) -> Resultat<()> {
        self.remplacer(d, None)
    }

    /// Reprise de l'ancien outil, en une seule fois. `base` absente : celle d'avant reste.
    pub fn enregistrer_reprise(
        &mut self,
        d: &Dossier,
        base: Option<&Dossier>,
        photos: &[PhotoReprise],
    ) -> Resultat<()> {
        sans_doublon(
            photos
                .iter()
                .map(|p| (p.annee, p.mois, p.face == Face::Recto)),
        )?;
        self.remplacer(d, Some((base, photos)))
    }

    fn remplacer(
        &mut self,
        d: &Dossier,
        reprise: Option<(Option<&Dossier>, &[PhotoReprise])>,
    ) -> Resultat<()> {
        verifier_dossier(d)?;
        self.ecrire(|tx| {
            faire(tx, "DELETE FROM reprise_photo", [])?;
            // Remplacer tout sans reprise : la base d'avant ne décrit plus ces données.
            if !matches!(reprise, Some((None, _))) {
                faire(tx, "DELETE FROM reprise", [])?;
            }
            if let Some((base, photos)) = reprise {
                if let Some(base) = base {
                    verifier_dossier(base)?;
                    // Rangée un instant à la place des données : elle subit ainsi les mêmes contrôles qu'elles.
                    poser(tx, base)?;
                    let base = serde_json::to_string(base).map_err(|_| Erreur::refusee("base de reprise"))?;
                    faire(tx, "INSERT INTO reprise (id, base) VALUES (1, ?)", [base])?;
                }
                for p in photos {
                    faire(
                        tx,
                        "INSERT INTO reprise_photo (annee, mois, face, modifie_le, etat) VALUES (?, ?, ?, ?, ?)",
                        params![p.annee, p.mois, p.face, p.modifie_le, p.etat],
                    )?;
                }
            }
            poser(tx, d)
        })
    }
}

/// Ce que les types ne contrôlent pas déjà.
fn verifier_dossier(d: &Dossier) -> Resultat<()> {
    if d.version > VERSION_DONNEES {
        return Err(Erreur::nouvelle(
            Code::VersionRecente,
            "Ces données viennent d'une version plus récente du logiciel. Installez la dernière version pour les reprendre. Rien n'a été modifié.",
            format!("version {}", d.version),
        ));
    }
    if d.version < VERSION_DONNEES {
        return Err(Erreur::refusee(format!("version {}", d.version)));
    }
    sans_doublon(d.enfants.iter().map(|e| &e.id))?;
    sans_doublon(d.absences.iter().map(|a| &a.id))?;
    sans_doublon(d.annees.iter().map(|a| a.annee))?;
    sans_doublon(d.mois.iter().map(|m| (m.annee, m.mois)))?;
    sans_doublon(d.modules.iter().map(|m| &m.id))?;
    sans_doublon(d.donnees_modules.iter().map(|x| (&x.module, &x.cle)))?;
    if d.donnees_modules.iter().any(|x| x.valeur.est_vide()) {
        return Err(Erreur::refusee("donnée de module vide"));
    }
    Ok(())
}

fn poser(tx: &Transaction, d: &Dossier) -> Resultat<()> {
    // Les présences citent les enfants : les mois partent en premier.
    for table in ["mois", "enfant", "absence", "annee", "module_donnee"] {
        faire(tx, &format!("DELETE FROM {table}"), [])?;
    }
    identite(tx, &d.prenom, &d.nom, &d.employeur)?;
    employeur(tx, &d.fiche_employeur)?;
    reglages(tx, &d.reglages)?;
    modules(tx, &d.modules)?;
    for x in &d.donnees_modules {
        donnee_module(tx, x)?;
    }
    smic_ajoutes(tx, &d.smic_ajoutes)?;
    for e in &d.enfants {
        enfant(tx, e)?;
    }
    for a in &d.absences {
        absence(tx, a)?;
    }
    for (rang, a) in (0..).zip(&d.annees) {
        annee(tx, a, rang)?;
    }
    for (rang, m) in (0..).zip(&d.mois) {
        mois(tx, m, rang)?;
    }
    Ok(())
}

fn identite(
    tx: &Transaction,
    prenom: &Libelle,
    nom: &Libelle,
    employeur: &Libelle,
) -> Resultat<()> {
    faire(
        tx,
        "UPDATE assistante SET prenom = ?, nom = ?, employeur = ?",
        params![prenom, nom, employeur],
    )?;
    Ok(())
}

fn employeur(tx: &Transaction, e: &Employeur) -> Resultat<()> {
    faire(
        tx,
        "UPDATE assistante SET employeur_fiche = ?, employeur_type = ?, employeur_indemnites = ?",
        params![e.fiche, e.type_, e.indemnites],
    )?;
    Ok(())
}

fn modules(tx: &Transaction, l: &[ModuleRegle]) -> Resultat<()> {
    faire(tx, "DELETE FROM module", [])?;
    for (rang, m) in (0i64..).zip(l) {
        faire(
            tx,
            "INSERT INTO module (id, rang, actif, reglages) VALUES (?, ?, ?, ?)",
            params![m.id, rang, m.actif, m.reglages],
        )?;
    }
    Ok(())
}

/// Une donnée connue garde sa place.
fn donnee_module(tx: &Transaction, d: &DonneeModule) -> Resultat<()> {
    faire(
        tx,
        "INSERT INTO module_donnee (module, cle, rang, valeur, modifie_le)
         VALUES (?1, ?2, (SELECT ifnull(max(rang) + 1, 0) FROM module_donnee), ?3, ?4)
         ON CONFLICT (module, cle) DO UPDATE SET valeur = ?3, modifie_le = ?4",
        params![d.module, d.cle, d.valeur, d.modifie_le],
    )?;
    Ok(())
}

fn reglages(tx: &Transaction, r: &Reglages) -> Resultat<()> {
    faire(
        tx,
        "INSERT OR REPLACE INTO reglages (id, taille_texte, animations, vue_saisie, declarant, enfants_max, chercher_mises_a_jour) VALUES (1, ?, ?, ?, ?, ?, ?)",
        params![r.taille_texte, r.animations, r.vue_saisie, r.declarant, r.enfants_max, r.chercher_mises_a_jour],
    )?;
    Ok(())
}

fn smic_ajoutes(tx: &Transaction, l: &[SmicAjoute]) -> Resultat<()> {
    faire(tx, "DELETE FROM smic_ajoute", [])?;
    for (rang, s) in (0i64..).zip(l) {
        faire(
            tx,
            "INSERT INTO smic_ajoute (rang, du, montant_centimes) VALUES (?, ?, ?)",
            params![rang, s.du, s.montant],
        )?;
    }
    Ok(())
}

/// Un enfant connu garde sa place et sa ligne : ses présences y sont attachées.
fn enfant(tx: &Transaction, e: &Enfant) -> Resultat<()> {
    faire(
        tx,
        "INSERT INTO enfant (id, rang, prenom, premier_jour, dernier_jour, ancien_id, modifie_le, supprime_le)
         VALUES (?1, (SELECT ifnull(max(rang) + 1, 0) FROM enfant), ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (id) DO UPDATE SET prenom = ?2, premier_jour = ?3, dernier_jour = ?4, ancien_id = ?5, modifie_le = ?6, supprime_le = ?7",
        params![e.id, e.prenom, e.premier_jour, e.dernier_jour, e.ancien_id, e.modifie_le, e.supprime_le],
    )?;
    faire(tx, "DELETE FROM horaire WHERE enfant = ?", [&e.id])?;
    faire(tx, "DELETE FROM periode_enfant WHERE enfant = ?", [&e.id])?;
    for (rang, h) in (0i64..).zip(&e.horaires) {
        faire(
            tx,
            "INSERT INTO horaire (enfant, rang, du) VALUES (?, ?, ?)",
            params![e.id, rang, h.du],
        )?;
        for (jour, c) in (1i64..).zip(&h.semaine) {
            if let Some(c) = c {
                faire(
                    tx,
                    "INSERT INTO horaire_jour (enfant, rang, jour_semaine, arrivee_minutes, depart_minutes) VALUES (?, ?, ?, ?, ?)",
                    params![e.id, rang, jour, c.arrivee, c.depart],
                )?;
            }
        }
    }
    for (genre, periodes) in [
        ("salaire-majore", &e.salaire_majore),
        ("repas-fournis", &e.repas_fournis),
    ] {
        for (rang, p) in (0i64..).zip(periodes) {
            faire(
                tx,
                "INSERT INTO periode_enfant (enfant, genre, rang, du, au) VALUES (?, ?, ?, ?, ?)",
                params![e.id, genre, rang, p.du, p.au],
            )?;
        }
    }
    Ok(())
}

fn absence(tx: &Transaction, a: &AbsencePrevue) -> Resultat<()> {
    faire(
        tx,
        "INSERT INTO absence (id, rang, du, au, motif, modifie_le, supprime_le)
         VALUES (?1, (SELECT ifnull(max(rang) + 1, 0) FROM absence), ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (id) DO UPDATE SET du = ?2, au = ?3, motif = ?4, modifie_le = ?5, supprime_le = ?6",
        params![a.id, a.du, a.au, a.motif, a.modifie_le, a.supprime_le],
    )?;
    Ok(())
}

fn annee(tx: &Transaction, a: &Annee, rang: i64) -> Resultat<()> {
    let (rtt, declares) = (a.rtt.as_ref(), a.montants_declares.as_ref());
    faire(
        tx,
        "INSERT OR REPLACE INTO annee (annee, rang, declaree, regle_smic, smic_impose_centimes, rtt_jours, rtt_du, rtt_au, modifie_le, supprime_le, rtt_actif, declare_recu_centimes, declare_abattement_centimes, declare_reste_imposable_centimes, forfait_repas_centimes, declare_employeur, declare_declarant)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        params![
            a.annee,
            rang,
            a.declaree,
            a.regle_smic,
            a.smic_impose,
            rtt.and_then(|r| r.jours),
            rtt.map(|r| &r.du),
            rtt.map(|r| &r.au),
            a.modifie_le,
            a.supprime_le,
            rtt.map(|r| r.actif),
            declares.map(|d| d.recu),
            declares.map(|d| d.abattement),
            declares.map(|d| d.reste_imposable),
            a.forfait_repas,
            a.employeur_declare,
            a.declarant_declare
        ],
    )?;
    Ok(())
}

/// Remplace le mois entier : supprimer sa ligne emporte ses jours, présences et réunions.
fn mois(tx: &Transaction, m: &Mois, rang: i64) -> Resultat<()> {
    faire(
        tx,
        "DELETE FROM mois WHERE annee = ? AND mois = ?",
        params![m.annee, m.mois],
    )?;
    faire(
        tx,
        "INSERT INTO mois (annee, mois, rang, net_imposable_centimes, indemnites_centimes, presences_validees, cloture, modifie_le, supprime_le)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        params![m.annee, m.mois, rang, m.net_imposable, m.indemnites, m.presences_validees, m.cloture, m.modifie_le, m.supprime_le],
    )?;
    for (rang, lundi) in (0i64..).zip(&m.semaines_relues) {
        faire(
            tx,
            "INSERT INTO semaine_relue (annee, mois, rang, lundi) VALUES (?, ?, ?, ?)",
            params![m.annee, m.mois, rang, lundi],
        )?;
    }
    for (rang, j) in (0i64..).zip(&m.jours) {
        faire(
            tx,
            "INSERT INTO jour (date, annee, mois, rang, sans_accueil, confirme) VALUES (?, ?, ?, ?, ?, ?)",
            params![j.date, m.annee, m.mois, rang, j.sans_accueil, j.confirme],
        )?;
        for (rang, p) in (0i64..).zip(&j.presences) {
            presence(tx, &j.date, rang, p)?;
        }
        for (rang, r) in (0i64..).zip(&j.reunions) {
            faire(
                tx,
                "INSERT INTO reunion (jour, rang, debut_minutes, fin_minutes) VALUES (?, ?, ?, ?)",
                params![j.date, rang, r.arrivee, r.depart],
            )?;
        }
    }
    Ok(())
}

fn presence(tx: &Transaction, jour: &DateIso, rang: i64, p: &Presence) -> Resultat<()> {
    let (enfant, prenom, ancien_id) = match &p.qui {
        QuiEstLa::Enfant { enfant } => (Some(enfant), None, None),
        QuiEstLa::Relais { prenom, ancien_id } => (None, Some(prenom), ancien_id.as_ref()),
    };
    let (motif, creneaux) = match &p.venue {
        Venue::Absent(motif) => (Some(motif), &[][..]),
        Venue::Present(creneaux) => (None, &creneaux[..]),
    };
    faire(
        tx,
        "INSERT INTO presence (jour, rang, enfant, relais_prenom, relais_ancien_id, absent, motif_absence) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params![jour, rang, enfant, prenom, ancien_id, motif.is_some(), motif],
    )?;
    let id = tx.last_insert_rowid();
    for (rang, c) in (0i64..).zip(creneaux) {
        faire(
            tx,
            "INSERT INTO creneau (presence, rang, arrivee_minutes, depart_minutes) VALUES (?, ?, ?, ?)",
            params![id, rang, c.arrivee, c.depart],
        )?;
    }
    Ok(())
}
