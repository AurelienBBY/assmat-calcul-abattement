/* app/ctrl/evo.js — Essais de grandes évolutions : saisie semaine par semaine,
   déclaration expliquée, dossier de contrôle, copie hors de l'ordinateur. */
(function () {
  "use strict";
  const A = window.ABMAT.app, R = window.ABMAT.render, S = window.ABMAT.storage, U = window.ABMAT.utils, C = window.ABMAT.calc, Compute = window.ABMAT.compute;
  const h = R.h, F = R.fmt, st = A.state;
  const btn = (text, on, cls, more) => h("button", Object.assign({ type: "button", class: "btn " + (cls || ""), text, on: { click: on } }, more || {}));
  const get = (k, d) => { try { const v = localStorage.getItem("evo:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem("evo:" + k, JSON.stringify(v)); } catch (e) { /* facultatif */ } };
  const T = (t) => String(t).replace(/^0/, "").replace(":", "h").replace(/h00$/, "h");
  const n0 = (v) => Math.round(v).toLocaleString("fr-FR");
  const eur = (v) => `${n0(v)}\u00a0€`;
  const ym = (y, m) => `${y}-${U.pad2(m + 1)}`;

  // ---------------------------------------------------------------- Semaine visuelle et fiche du jour
  const O = window.ABMAT.overtime, MIN = (t) => U.parseTimeToMinutes(t), HM = (m) => `${U.pad2(Math.floor(m / 60))}:${U.pad2(m % 60)}`;
  const kidRank = (profile, id) => { const i = profile.children.findIndex((c) => c.id === id); return String(i < 0 ? 4 : i % 4); };
  const usualOf = (profile, id, iso) => { const c = profile.children.find((x) => x.id === id); return c ? Compute.usualSlots(c, iso) : []; };
  const MOTIF = { malade: "malade", conges: "en congé" };
  const monday = (iso) => { const d = U.isoToDate(iso); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return U.toIsoDate(d); };

  A.weeks = (y, m) => {
    const out = [], data = A.loadMonth(y, m); let key = "";
    for (let n = 1; n <= U.daysInMonth(y, m); n++) {
      const iso = `${ym(y, m)}-${U.pad2(n)}`, dow = new Date(y, m, n).getDay();
      if ((dow === 0 || dow === 6) && !data.days[iso]) continue; // samedi : seulement s'il est travaillé
      const k = monday(iso); if (k !== key) { out.push([]); key = k; } out[out.length - 1].push(iso);
    }
    return out;
  };
  const keys = (y, m) => get("revu:" + ym(y, m), []);
  A.reviewed = (y, m) => { const k = keys(y, m); return A.weeks(y, m).map((w, i) => (k.includes(monday(w[0])) ? i : -1)).filter((i) => i >= 0); };
  const dayNo = (iso) => Number(iso.slice(8));
  const span = (w) => (w.length === 1 ? `du ${F.dateLong(w[0])}` : `du ${dayNo(w[0])} au ${dayNo(w[w.length - 1])} ${F.monthName(Number(w[0].slice(5, 7)) - 1)}`);
  A.weekSpan = span;

  /** Toute modification d'un jour passe par ici : annulation possible, semaine à relire. */
  function mutate(iso, what, fn, mem) {
    const [y, m] = A.monthOf(iso), d = mem || A.loadMonth(y, m);
    A.undo.push(iso, what); fn(d); d.verified = false; A.saveMonth(d);
    put("revu:" + ym(y, m), keys(y, m).filter((k) => k !== monday(iso)));
  }
  const missingOf = (p) => !p.absent && (!p.slots.length || p.slots.some((s) => !s.in || !s.out));
  const badOf = (p) => !p.absent && p.slots.some((s) => s.in && s.out && MIN(s.out) <= MIN(s.in));

  /** État d'un jour, partagé par la frise, la semaine et la fiche. */
  function dayState(data, profile, iso) {
    const d = data.days[iso], ferie = U.getFrenchHolidays(Number(iso.slice(0, 4)))[iso];
    if (d && d.off) return { k: "off", text: A.absences.label(A.absences.typeOf(iso)) };
    if (!d && ferie) return { k: "off", text: "Férié" };
    if (!d) return iso > A.todayIso() ? { k: "none", text: "Rien de prévu" } : { k: "todo", text: "Rien de noté" };
    const ids = Object.keys(d.children);
    if (iso <= A.todayIso() && ids.some((id) => missingOf(d.children[id]) || badOf(d.children[id]))) return { k: "todo", text: "À compléter" };
    if ((d.meetings || []).length || ids.some((id) => S.isRelaisId(id) || d.children[id].absent || !Compute.sameSlots(d.children[id].slots, usualOf(profile, id, iso)))) return { k: "diff", text: "Modifié" };
    return { k: "same", text: "" };
  }
  const describe = (data, profile, iso) => {
    const d = data.days[iso], s = dayState(data, profile, iso);
    if (!d || d.off) return `${F.dateLong(iso)} : ${s.text.toLowerCase()}`;
    return `${F.dateLong(iso)}${s.text ? `, ${s.text.toLowerCase()}` : ""} : ` + Object.keys(d.children).sort(Compute.compareChildIds).map((id) => { const p = d.children[id]; return `${Compute.childLabel(profile, id, p)} ${p.absent ? MOTIF[p.motif] || "absent" : p.slots.map((x) => `${x.in ? T(x.in) : "arrivée manquante"} à ${x.out ? T(x.out) : "départ manquant"}`).join(" puis ")}`; }).join(", ");
  };

  // --- La fiche du jour -------------------------------------------------------
  A.dayPanel = function dayPanel(iso, opt) {
    const [y, m] = A.monthOf(iso), host = opt.host;
    const mem = A.loadMonth(y, m); // garde aussi les lignes encore vides (réunion, relais, second horaire)
    const change = (what, fn) => mutate(iso, what, fn, mem);
    const redraw = (focus) => { opt.onChange(); draw(); if (focus) { const el = document.getElementById(focus); if (el) el.focus({ preventScroll: true }); } };
    // Le champ quitté enregistre, puis le clavier continue là où il allait.
    const minute = (value, dir, set, id) => { if (!value) return; set(HM(Math.min(1439, Math.max(0, MIN(value) + dir)))); redraw(id); };
    const me = host.__dp = {}; // un autre jour a pu s'ouvrir entre-temps
    const stops = () => Array.from(host.querySelectorAll(".dp-time input, .dp-empty.is-todo .btn"));
    const tabGo = (e) => { const l = stops(), n = l[l.indexOf(e.currentTarget) + (e.shiftKey ? -1 : 1)]; if (n) { e.preventDefault(); n.focus(); return; } if (!opt.onTab) return; const t = e.currentTarget; if (opt.onTab(e.shiftKey ? -1 : 1, true)) { e.preventDefault(); t.blur(); opt.onTab(e.shiftKey ? -1 : 1); } };
    const later = () => setTimeout(() => { if (host.__dp !== me) { opt.onChange(); return; } const id = document.activeElement && document.activeElement.id; redraw(host.contains(document.activeElement) || !document.activeElement ? id : null); }, 0);
    const edit = (what, fn, focus) => { change(what, fn); redraw(focus); };

    function timeBox(id, label, value, usual, set) {
      const step = (dir) => { const base = value ? MIN(value) : (usual ? MIN(usual) - dir * 15 : 720); const v = Math.min(1425, Math.max(0, (dir > 0 ? Math.floor(base / 15) : Math.ceil(base / 15)) * 15 + dir * 15)); set(HM(v)); redraw(`${id}-${dir > 0 ? "p" : "m"}`); };
      const input = h("input", { id, type: "text", autocomplete: "off", value: value ? T(value) : "", placeholder: "?", "aria-label": label, data: { v0: value ? T(value) : "" }, on: {
        focus: (e) => e.target.select(),
        change: (e) => { const v = R.parseHour(e.target.value); if (v === null) { R.toast("Heure non comprise. Exemple : 8h30."); e.target.value = value ? T(value) : ""; return; } if (v === value) { e.target.value = T(v); return; } set(v); later(); },
        keydown: (e) => { if (e.key === "Tab") tabGo(e); else if (e.key === "Enter") { e.preventDefault(); const l = Array.from(host.querySelectorAll(".dp-time input")), n = l[l.indexOf(e.target) + 1]; if (n) n.focus(); else e.target.blur(); } else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); if (e.target.value === e.target.dataset.v0) { minute(value, e.key === "ArrowUp" ? 1 : -1, set, id); } } }
      } });
      const pm = (dir, t) => h("button", { type: "button", id: `${id}-${dir > 0 ? "p" : "m"}`, tabindex: "-1", "aria-label": `${label} : ${dir > 0 ? "15 minutes plus tard" : "15 minutes plus tôt"}`, text: t, on: { click: () => step(dir) } });
      return h("div", { class: "dp-time" + (value ? "" : " is-void") }, [h("span", { "aria-hidden": "true", text: /départ|fin$/.test(label) ? (/fin$/.test(label) ? "Fin" : "Départ") : (/début$/.test(label) ? "Début" : "Arrivée") }), h("div", null, [pm(-1, "−"), input, pm(1, "+")])]);
    }

    // --- Frise horizontale de l'enfant (écran large) : mêmes gestes que dans la semaine
    function kidLine(d, p, id, us, name) {
      const all = p.slots.concat(us).concat(Object.values(d.children).flatMap((c) => c.slots || [])).flatMap((s) => [MIN(s.in), MIN(s.out)]).filter((v) => Number.isFinite(v));
      const from = Math.max(0, Math.floor(Math.min(...all.map((v) => v - 15), 420) / 60) * 60), to = Math.min(1440, Math.ceil(Math.max(...all.map((v) => v + 30), 1140) / 60) * 60), pc = (v) => (v - from) / (to - from) * 100;
      const box = h("div", { class: "dpl", "aria-hidden": "true", style: `--n:${(to - from) / 60}` }), tag = h("span", { class: "dpl-tag num", hidden: true });
      R.append(box, [h("div", { class: "dpl-h num" }, Array.from({ length: (to - from) / 60 + 1 }, (_, i) => h("span", { style: `left:${i / ((to - from) / 60) * 100}%`, text: `${from / 60 + i}h` }))),
        S.isRelaisId(id) || Compute.sameSlots(p.slots, us) ? null : us.map((u) => h("i", { class: "dpl-u", style: `left:${pc(MIN(u.in))}%;width:${pc(MIN(u.out)) - pc(MIN(u.in))}%` })), tag]);
      const track = h("div", { class: "dpl-t" }); box.appendChild(track);
      p.slots.forEach((s, i) => {
        const u = us[i] || {}, v = { in: MIN(s.in || u.in || "08:00"), out: MIN(s.out || u.out || "17:00") }; if (!Number.isFinite(v.in)) return; if (v.out <= v.in) v.out = v.in + 30;
        const b = h("span", { class: "dpl-b" + (s.out ? "" : " no-out") + (s.in ? "" : " no-in") }), knob = {};
        const put2 = () => { b.style.left = `${pc(v.in)}%`; b.style.width = `${pc(v.out) - pc(v.in)}%`; ["in", "out"].forEach((k) => { knob[k].style.left = `${pc(v[k])}%`; }); };
        track.appendChild(b);
        ["in", "out"].forEach((key) => {
          const el = knob[key] = h("span", { class: "dpl-k" + (s[key] ? "" : " is-miss") }); track.appendChild(el);
          el.addEventListener("pointerdown", (ev) => {
            if (ev.button) return; ev.preventDefault();
            const v0 = v[key], px = (to - from) / track.getBoundingClientRect().width, lo = key === "out" ? v.in + 1 : (i ? MIN(p.slots[i - 1].out) || from : from), hi = Math.min(1439, key === "in" ? v.out - 1 : (p.slots[i + 1] ? MIN(p.slots[i + 1].in) || to : to));
            let x0 = ev.clientX, x1 = x0, base = v0, fine = false, moved = false, timer = 0;
            const show = () => { put2(); tag.hidden = false; tag.classList.toggle("is-fine", fine); tag.style.left = `${pc(v[key])}%`; tag.textContent = T(HM(v[key])).replace(/h$/, "h00") + (fine ? " · à la minute" : ""); const f = document.getElementById(`dp-${id}-${i}-${key}`); if (f) f.value = T(HM(v[key])); };
            const still = () => { clearTimeout(timer); if (!fine) timer = setTimeout(() => { fine = true; base = v[key]; x0 = x1; show(); }, 450); };
            const move = (e) => { if (Math.abs(e.clientX - x1) > 2) { x1 = e.clientX; still(); } const dx = e.clientX - x0; if (!moved && Math.abs(dx) < 3) return; moved = true; b.classList.remove("no-" + key); v[key] = Math.min(hi, Math.max(lo, fine ? base + Math.round(dx / 5) : Math.round((base + dx * px) / 5) * 5)); show(); };
            const end = (keep) => { clearTimeout(timer); document.documentElement.classList.remove("is-pulling-x"); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", no); window.removeEventListener("keydown", esc, true); if (keep && moved) change(name, (dd) => { dd.days[iso].children[id].slots[i][key] = HM(v[key]); }); redraw(); };
            const up = () => end(true), no = () => end(false), esc = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(false); } };
            document.documentElement.classList.add("is-pulling-x"); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", no); window.addEventListener("keydown", esc, true); show(); still();
          });
        });
        put2();
      });
      return box;
    }

    function kidCard(d, profile, id) {
      const p = d.children[id], relais = S.isRelaisId(id), name = Compute.childLabel(profile, id, p), us = usualOf(profile, id, iso), k = `dp-${id}`;
      const child = (dd) => dd.days[iso].children[id];
      const f = A.forfait(y, m), r = p.absent ? null : C.computeChildDay(p, f * C.coef(id, iso));
      const same = !relais && !p.absent && Compute.sameSlots(p.slots, us), usText = us.map((s) => `${T(s.in)} – ${T(s.out)}`).join(", ");
      const go = (motif) => edit(name, (dd) => { const c = child(dd); if (motif === null) { c.absent = false; c.motif = ""; if (!c.slots.length) c.slots = A.kept.get(iso, id) || (us.length ? us.map((s) => Object.assign({}, s)) : [{ in: "", out: "" }]); } else { if (!c.absent) A.kept.set(iso, id, c.slots); c.absent = true; c.motif = motif; c.slots = []; } }, `${k}-s-${motif === null ? "ok" : motif || "x"}`);
      const seg = (v, t) => h("button", { type: "button", id: `${k}-s-${v === null ? "ok" : v || "x"}`, "aria-pressed": String(v === null ? !p.absent : p.absent && (p.motif || "") === v), text: t, on: { click: () => go(v) } });
      const slots = p.absent ? null : (p.slots.length ? p.slots : [{ in: "", out: "" }]).map((s, i) => {
        const set = (key) => (v) => change(name, (dd) => { const c = child(dd); if (!c.slots[i]) c.slots[i] = { in: "", out: "" }; c.slots[i][key] = v; });
        const u = us[i] || {}, need = !s.out && s.in ? ["out", "Départ"] : (!s.in ? ["in", "Arrivée"] : null);
        return [h("div", { class: "dp-slot" }, [timeBox(`${k}-${i}-in`, `${name}, arrivée${i ? " (second horaire)" : ""}`, s.in, u.in, set("in")), h("i", { "aria-hidden": "true", text: "→" }), timeBox(`${k}-${i}-out`, `${name}, départ`, s.out, u.out, set("out")),
          i ? h("button", { type: "button", class: "lnk", text: "Retirer", "aria-label": `Retirer le second horaire de ${name}`, on: { click: () => edit(name, (dd) => child(dd).slots.splice(i, 1), `${k}-0-in`) } }) : null]),
          need && u[need[0]] && iso <= A.todayIso() ? h("button", { type: "button", class: "btn btn-primary dp-fill", id: `${k}-${i}-fill`, text: `${need[1]} habituel : ${T(u[need[0]])}`, on: { click: () => { set(need[0])(u[need[0]]); redraw(`${k}-${i}-${need[0]}`); } } }) : null];
      });
      const info = p.absent ? "Pas d'abattement ce jour-là" : (r.status === "ok" ? `${F.dur(Math.round(r.hours * 60))} · ${F.euro(r.abatt)}` : (badOf(p) ? "Le départ doit être après l'arrivée" : "Heure à compléter"));
      return h("section", { class: "dp-kid" + (missingOf(p) || badOf(p) ? " needs" : ""), data: { k: kidRank(profile, id) }, "aria-label": name }, [
        h("div", { class: "dp-kh" }, [relais ? h("input", { class: "dp-name", id: `${k}-name`, type: "text", value: p.name || "", placeholder: "Prénom", "aria-label": "Prénom de l'enfant en relais", on: { change: (e) => { const v = e.target.value.trim(); change("relais", (dd) => { child(dd).name = v; }); later(); } } }) : h("h4", { text: name }),
          h("div", { class: "seg dp-seg", role: "group", "aria-label": `${name} ce jour-là` }, relais ? h("button", { type: "button", text: "Retirer", on: { click: () => edit("relais", (dd) => { delete dd.days[iso].children[id]; }) } }) : [seg(null, "Présent"), seg("malade", "Malade"), seg("conges", "Congé"), seg("", "Autre")])]),
        p.absent || !p.slots.length ? null : kidLine(d, p, id, us, name),
        h("div", { class: "dp-kb" }, [slots ? h("div", { class: "dp-ks" }, slots) : null,
        h("div", { class: "dp-kf" }, [h("span", { class: "num", text: info }), !p.absent && !relais && us.length ? (same ? h("span", { class: "dp-same" }, [R.icon("check"), "Horaire habituel"]) : (missingOf(p) ? null : h("button", { type: "button", class: "lnk", text: `Remettre ${usText}`, "aria-label": `${name} : remettre l'horaire habituel, ${usText}`, on: { click: () => edit(name, (dd) => { child(dd).slots = us.map((s) => Object.assign({}, s)); }, `${k}-0-in`) } }))) : null,
          !p.absent && p.slots.length === 1 && p.slots[0].out ? h("button", { type: "button", class: "lnk dp-more", text: "+ Second horaire", "aria-label": `${name} : ajouter un second horaire`, on: { click: () => edit(name, (dd) => child(dd).slots.push({ in: "", out: "" }), `${k}-1-in`) } }) : null])])
      ]);
    }

    function draw() {
      const data = mem, profile = A.profile(), d = data.days[iso], s = dayState(data, profile, iso), f = A.forfait(y, m), on = Boolean(d && !d.off);
      const ot = on ? O.computeDay(d) : null, tot = on ? C.computeDayTotal(d, f, iso).dayTotal : 0;
      const usualDay = () => edit("horaire habituel", (dd) => { Compute.setDayUsual(dd, iso, profile); A.absences.carve([iso]); A.absences.setType(iso, null); }, "dp-title");
      const off = (type) => edit("assistante maternelle", (dd) => { Compute.setDayOff(dd, iso, true, profile); A.absences.setType(iso, type); }, "dp-title");
      const start = (dd) => { if (!dd.days[iso] || dd.days[iso].off) dd.days[iso] = { off: false, children: {}, meetings: [] }; return dd.days[iso]; };
      const idle = on ? Compute.childrenActiveOn(profile, iso).filter((c) => !d.children[c.id]) : [];
      const addKid = (c) => edit(c.name, (dd) => { const us = Compute.usualSlots(c, iso); start(dd).children[c.id] = { absent: false, motif: "", slots: us.length ? us : [{ in: "", out: "" }], punched: false }; }, `dp-${c.id}-0-in`);
      const relais = () => { const id = A.relais.freeId(); edit("relais", (dd) => { start(dd).children[id] = { relais: true, name: "", absent: false, motif: "", slots: [{ in: "", out: "" }], punched: false }; }, `dp-${id}-name`); };
      const meet = () => edit("réunion", (dd) => { const x = start(dd); x.meetings = (x.meetings || []).concat({ in: "", out: "" }); }, `dp-r-${on ? (d.meetings || []).length : 0}-in`);
      const list = on ? Object.keys(d.children).sort(Compute.compareChildIds) : [];
      const nav = (dir, t) => { const run = dir < 0 ? opt.onPrev : opt.onNext; return h("button", { type: "button", class: "nav-btn", "aria-label": t, disabled: !run, on: { click: run } }, R.icon(dir < 0 ? "prev" : "next")); };
      R.clear(host);
      R.append(host, [
        h("div", { class: "dp-h" }, [nav(-1, "Jour précédent"), h("div", null, [h("h3", { id: "dp-title", tabindex: "-1", text: F.cap(F.dateLong(iso)) }), h("span", { class: `dp-st is-${s.k}`, text: s.k === "same" ? "Comme d'habitude" : s.text })]), nav(1, "Jour suivant")]),
        !on ? h("div", { class: "dp-empty is-" + s.k }, [h("b", { text: s.k === "todo" ? "Rien n'est noté ce jour-là" : (s.k === "none" ? "Rien de prévu" : `Pas d'accueil : ${s.text.toLowerCase()}`) }), h("p", { class: "muted", text: s.k === "todo" ? "La fiche papier indique-t-elle des présences\u00a0?" : "Aucun abattement ne compte pour cette journée." }),
          h("button", { type: "button", class: "btn " + (s.k === "todo" ? "btn-primary" : ""), text: s.k === "todo" ? "Journée habituelle" : (s.text === "Férié" ? "Saisir une journée travaillée" : "Rétablir l'accueil"), on: { click: usualDay, keydown: (e) => { if (e.key === "Tab" && s.k === "todo") tabGo(e); } } })])
          : [h("div", { class: "dp-kids" }, list.map((id) => kidCard(d, profile, id))),
            idle.map((c) => h("div", { class: "dp-idle", data: { k: kidRank(profile, c.id) } }, [h("span", null, [h("b", { text: c.name }), ` : pas d'accueil le ${F.DAYS[U.isoToDate(iso).getDay()]}`]), h("button", { type: "button", class: "lnk", text: "Ajouter", "aria-label": `Ajouter ${c.name} ce jour-là`, on: { click: () => addKid(c) } })])),
            (d.meetings || []).map((x, i) => { const set = (key) => (v) => change("réunion", (dd) => { dd.days[iso].meetings[i][key] = v; }); return h("section", { class: "dp-kid is-meet", "aria-label": "Réunion" }, [h("div", { class: "dp-kh" }, [h("h4", { text: "Réunion" }), h("button", { type: "button", class: "lnk", text: "Retirer", "aria-label": "Retirer la réunion", on: { click: () => edit("réunion", (dd) => dd.days[iso].meetings.splice(i, 1)) } })]), h("div", { class: "dp-slot" }, [timeBox(`dp-r-${i}-in`, "Réunion, début", x.in, "18:00", set("in")), h("i", { "aria-hidden": "true", text: "→" }), timeBox(`dp-r-${i}-out`, "Réunion, fin", x.out, "19:30", set("out"))])]); }),
            h("dl", { class: "dp-sum num" }, [h("div", null, [h("dt", { text: "Abattement du jour" }), h("dd", { text: F.euro(tot) })]), h("div", null, [h("dt", { text: "Heures sup." }), h("dd", { text: ot && ot.dueMin ? F.dur(ot.dueMin) : (ot && ot.status === "invalid" ? "à compléter" : "0 h") })])])],
        h("div", { class: "dp-add" }, [h("div", null, [h("span", { text: "Ajouter" }), btn("Réunion", meet), S.loadYearSettings(y).relais ? btn("Relais", relais) : null]),
          !(d && d.off) && s.text !== "Férié" ? h("div", null, [h("span", { text: "Pas d'accueil" }), [["conges", "Congés"], ["maladie", "Arrêt maladie"], A.absences.rttOn(iso) ? ["rtt", "RTT"] : null, ["autre", "Autre"]].filter(Boolean).map(([v, t]) => btn(t, () => off(v)))]) : null])
      ]);
      A.bump(host, iso);
      A.slide(host);
    }
    draw();
  };

  A.setTime = (iso, id, key, v) => { mutate(iso, "heure", (d) => { d.days[iso].children[id].slots[0][key] = v; }); st.weekDay = iso; A.render(); };

  // --- La semaine -------------------------------------------------------------
  A.weekView = function weekView(refresh) {
    const y = st.year, m = st.monthIndex, key = ym(y, m);
    let weeks = A.weeks(y, m);
    const issues = () => Compute.monthIssues(A.loadMonth(y, m), A.profile(), A.todayIso());
    const issuesOf = (w, l) => (l || issues()).filter((x) => w.includes(x.iso));
    const firstOf = (w) => { const data = A.loadMonth(y, m), p = A.profile(), by = (k) => w.find((iso) => dayState(data, p, iso).k === k); return by("todo") || by("diff") || w[0]; };
    if (st.weekOf !== key || !weeks[st.week]) { st.weekOf = key; const done = A.reviewed(y, m), i = weeks.findIndex((w, k) => !done.includes(k)); st.week = i < 0 ? 0 : i; st.weekDay = null; }
    if (!weeks[st.week].includes(st.weekDay)) st.weekDay = firstOf(weeks[st.week]);
    const nav = h("ol", { class: "wkv-nav", "aria-label": "Semaines du mois" }), head = h("div", { class: "wkv-head" }), board = h("div", { class: "wkb-in" }), panel = h("section", { class: "dp", "aria-label": "Jour sélectionné" }), end = h("div", { class: "wkv-end" });
    const box = h("div", { class: "wkv" }, [nav, h("div", { class: "wkv-main" }, [h("div", { class: "wkb" }, [head, board, h("ul", { class: "legend wkb-l" }, [["l-us", "Horaire habituel"], ["l-miss", "À compléter"], ["l-off", "Pas d'accueil"]].map(([c, t]) => h("li", null, [h("i", { class: "k " + c }), t])).concat(h("li", { class: "l-pull", text: "Tirer le haut ou le bas d'une barre pour changer l'heure" }))), end]), panel])]);
    const focusOn = (sel) => { const el = sel.split(", ").map((q) => box.querySelector(q)).find(Boolean); if (el) el.focus({ preventScroll: true }); };

    let scale = { from: 420, to: 1140 };
    // --- Tirer les horaires : 5 minutes en glissant, à la minute en restant immobile ou avec − et +
    const pop = h("div", { class: "pull", hidden: true });
    const root0 = document.documentElement;
    let drag = null, last = null, skipClick = false;
    const slotOf = (d, e) => (e.r === "meet" ? (d.meetings || [])[e.i] : (d.children[e.id] || { slots: [] }).slots[e.i]);
    const slotsOf = (d, e) => (e.r === "meet" ? d.meetings : d.children[e.id].slots);
    function whoIs(e) { return e.r === "meet" ? "Réunion" : Compute.childLabel(A.profile(), e.id, A.loadMonth(y, m).days[e.iso].children[e.id]); }
    function commit(e, v) {
      mutate(e.iso, whoIs(e), (dd) => { const l = slotsOf(dd.days[e.iso], e); if (!l[e.i]) l[e.i] = { in: "", out: "" }; l[e.i][e.key] = HM(v); });
      st.weekDay = e.iso; last = e; draw(); refresh(); showPop(e, v, false);
    }
    /** Bornes : l'autre bout de la barre, l'horaire voisin, le tableau. */
    function limits(e) {
      const d = A.loadMonth(y, m).days[e.iso], l = slotsOf(d, e), s = l[e.i] || {}, prev = l[e.i - 1], next = l[e.i + 1];
      let lo = scale.from, hi = Math.min(1439, scale.to);
      if (e.key === "out") { if (s.in) lo = MIN(s.in) + 1; if (next && next.in) hi = MIN(next.in); } else { if (s.out) hi = MIN(s.out) - 1; if (prev && prev.out) lo = MIN(prev.out); }
      return [lo, hi, s];
    }
    function showPop(e, v, live, fine) {
      const knob = board.querySelector(`[data-edge="${e.ref}"]`); if (!knob) { pop.hidden = true; return; }
      const [lo, hi, s] = limits(e), a = e.key === "in" ? v : MIN(s.in), b = e.key === "out" ? v : MIN(s.out), us = e.r === "meet" ? null : (usualOf(A.profile(), e.id, e.iso)[e.i] || {})[e.key];
      const name = e.r === "meet" ? "Réunion" : whoIs(e), dur = Number.isFinite(a) && Number.isFinite(b) ? F.dur(b - a) : "";
      const nudge = (dv) => h("button", { type: "button", "aria-label": `${name}, ${e.key === "in" ? "début" : "fin"} : ${dv > 0 ? "1 minute plus tard" : "1 minute plus tôt"}`, text: dv > 0 ? "+" : "−", disabled: v + dv < lo || v + dv > hi, on: { click: () => { const n = dv > 0 ? 1 : 0; commit(e, v + dv); const q = pop.querySelectorAll("button")[n]; if (q) q.focus({ preventScroll: true }); } } });
      R.clear(pop);
      R.append(pop, [h("span", { class: "pull-n", text: `${name}, ${e.r === "meet" ? (e.key === "in" ? "début" : "fin") : (e.key === "in" ? "arrivée" : "départ")}` }),
        h("div", { class: "pull-t" }, [live ? null : nudge(-1), h("b", { class: "num", text: T(HM(v)).replace(/h$/, "h00") }), live ? null : nudge(1)]),
        h("span", { class: "pull-d", text: live ? (fine ? "Réglage à la minute" : "Immobile un instant : à la minute") : [dur, us && MIN(us) === v ? "habituel" : ""].filter(Boolean).join(" · ") })]);
      pop.hidden = false; pop.classList.toggle("is-live", live); pop.classList.toggle("is-fine", Boolean(fine));
      const z = A.zoom(), B = board.getBoundingClientRect(), K = knob.getBoundingClientRect(), w = pop.offsetWidth, right = (K.right - B.left) / z + 8, left = (K.left - B.left) / z - w - 8;
      pop.style.left = `${right + w <= B.width / z ? right : Math.max(0, left)}px`;
      pop.style.top = `${Math.max(0, Math.min(B.height / z - pop.offsetHeight, (K.top + K.height / 2 - B.top) / z - pop.offsetHeight / 2))}px`;
    }
    const readEdge = (el) => { const [iso, r, id, i, key] = el.dataset.edge.split("|"); return { iso, r, id, i: Number(i), key, ref: el.dataset.edge }; };
    const hit = (ev) => document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => x.dataset && x.dataset.edge);
    board.addEventListener("pointerdown", (ev) => {
      if (ev.button || pop.contains(ev.target)) return;
      const el = hit(ev); if (!el) return;
      ev.preventDefault();
      const e = readEdge(el), [lo, hi, s] = limits(e), v = Number(el.dataset.v);
      drag = { e, el, lo, hi, v0: v, v, y0: ev.clientY, y1: ev.clientY, base: v, fine: false, moved: false, missing: !s[e.key], pid: ev.pointerId, px: (scale.to - scale.from) / el.parentElement.getBoundingClientRect().height };
      drag.bar = board.querySelector(`[data-bar="${e.ref.slice(0, e.ref.lastIndexOf("|"))}"]`);
      try { board.setPointerCapture(ev.pointerId); } catch (x) { /* sans capture, le glissement reste possible */ }
      root0.classList.add("is-pulling"); el.classList.add("is-on"); still(); showPop(e, v, true, false);
    });
    function still() { clearTimeout(drag.timer); if (!drag.fine) drag.timer = setTimeout(() => { if (!drag) return; drag.fine = true; drag.base = drag.v; drag.y0 = drag.y1; paint(); }, 450); }
    function paint() {
      const { e, el, v, bar: b } = drag, pct = (x) => (x - scale.from) / (scale.to - scale.from) * 100;
      el.style.top = `${pct(v)}%`; el.dataset.v = v;
      if (b) { const o = e.key === "in" ? Number(b.dataset.b) : Number(b.dataset.a), a = e.key === "in" ? v : o, z = e.key === "in" ? o : v; b.style.top = `${pct(a)}%`; b.style.height = `${Math.max(1, pct(z) - pct(a))}%`; const t = b.querySelectorAll(".t"); if (t.length) t[e.key === "in" ? 0 : t.length - 1].textContent = T(HM(v)); if (drag.moved) b.classList.remove(e.key === "in" ? "no-in" : "no-out"); }
      const f = document.getElementById(`dp-${e.r === "meet" ? "r" : e.id}-${e.i}-${e.key}`); if (f && st.weekDay === e.iso) f.value = T(HM(v));
      showPop(e, v, true, drag.fine);
    }
    board.addEventListener("pointermove", (ev) => {
      if (!drag || ev.pointerId !== drag.pid) return;
      if (Math.abs(ev.clientY - drag.y1) > 2) { drag.y1 = ev.clientY; still(); }
      const dy = ev.clientY - drag.y0; if (!drag.moved && Math.abs(dy) < 3) return;
      drag.moved = true;
      const raw = drag.fine ? drag.base + Math.round(dy / 5) : Math.round((drag.base + dy * drag.px) / 5) * 5;
      const v = Math.min(drag.hi, Math.max(drag.lo, raw)); if (v !== drag.v) { drag.v = v; paint(); }
    });
    function stop(keep) {
      if (!drag) return; const g = drag; drag = null; clearTimeout(g.timer); root0.classList.remove("is-pulling");
      skipClick = true; setTimeout(() => { skipClick = false; }, 60);
      if (keep && (g.v !== g.v0 || (g.missing && g.moved))) commit(g.e, g.v);
      else { st.weekDay = g.e.iso; draw(); if (keep && !g.missing) { last = g.e; showPop(g.e, g.v0, false); } }
    }
    board.addEventListener("pointerup", (ev) => { if (drag && ev.pointerId === drag.pid) stop(true); });
    board.addEventListener("pointercancel", () => stop(false));
    board.addEventListener("click", (ev) => { if (skipClick) { ev.preventDefault(); ev.stopPropagation(); } }, true);
    box.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { if (drag) stop(false); else pop.hidden = true; } });
    box.addEventListener("pointerdown", (ev) => { if (!pop.hidden && !drag && !pop.contains(ev.target)) pop.hidden = true; });

    const knob = (ref, key, v, from, to, miss) => h("span", { class: `knob is-${key}` + (miss ? " is-miss" : ""), style: `top:${(v - from) / (to - from) * 100}%`, data: { edge: `${ref}|${key}`, v } });
    function bar(cls, a, b, from, to, kids, ref) { return h("span", { class: "bar " + cls, data: ref ? { bar: ref, a, b } : {}, style: `top:${(a - from) / (to - from) * 100}%;height:${Math.max(3, (b - a) / (to - from) * 100)}%` }, kids); }
    function column(data, profile, iso, from, to) {
      const d = data.days[iso], s = dayState(data, profile, iso), on = d && !d.off, ot = on ? O.computeDay(d) : null, lanes = [];
      if (on) Object.keys(d.children).sort(Compute.compareChildIds).forEach((id) => {
        const p = d.children[id], us = usualOf(profile, id, iso), rel = S.isRelaisId(id), name = Compute.childLabel(profile, id, p), dif = !rel && (p.absent || !Compute.sameSlots(p.slots, us));
        const parts = dif && !missingOf(p) ? us.map((u) => bar("ghost", MIN(u.in), MIN(u.out), from, to)) : [];
        if (p.absent) { const a = us.length ? MIN(us[0].in) : from, b = us.length ? MIN(us[us.length - 1].out) : to; parts.push(bar("gone", a, b, from, to, [h("b", { text: name }), h("em", { text: MOTIF[p.motif] || "absent" })])); }
        else (p.slots.length ? p.slots : [{ in: "", out: "" }]).forEach((x, i) => {
          const u = us[i] || {}, a = x.in ? MIN(x.in) : (u.in ? MIN(u.in) : from), b0 = x.out ? MIN(x.out) : (u.out ? MIN(u.out) : to), b = b0 > a ? b0 : a + 60;
          parts.push(bar((x.in ? "" : "no-in ") + (x.out ? "" : "no-out ") + (dif || rel ? "is-dif" : ""), a, b, from, to, [h("span", { class: "t num", text: x.in ? T(x.in) : "?" }), i ? null : h("b", { text: name }), h("span", { class: "t num", text: x.out ? T(x.out) : "?" })], `${iso}|kid|${id}|${i}`), knob(`${iso}|kid|${id}|${i}`, "in", a, from, to, !x.in), knob(`${iso}|kid|${id}|${i}`, "out", b, from, to, !x.out));
        });
        lanes.push(h("span", { class: "lane", data: { k: kidRank(profile, id) } }, parts));
      });
      const meets = on ? (d.meetings || []).map((x, i) => (x.in && x.out && MIN(x.out) > MIN(x.in) ? h("span", { class: "lane is-meet" }, [bar("meet", MIN(x.in), MIN(x.out), from, to, h("b", { text: "Réunion" }), `${iso}|meet|r|${i}`), knob(`${iso}|meet|r|${i}`, "in", MIN(x.in), from, to), knob(`${iso}|meet|r|${i}`, "out", MIN(x.out), from, to)]) : null)) : [];
      const note = s.k === "todo" ? "à compléter" : (ot && ot.dueMin ? `+${F.dur(ot.dueMin)} sup.` : (s.k === "diff" ? "modifié" : ""));
      return h("button", { type: "button", class: `wkb-day is-${s.k}`, tabindex: iso === st.weekDay ? "0" : "-1", "aria-pressed": String(iso === st.weekDay), "aria-label": describe(data, profile, iso) + (ot && ot.dueMin ? `, ${F.dur(ot.dueMin)} supplémentaires` : ""), data: { iso }, on: { click: () => { if (iso !== st.weekDay) fx(panel, "fx-day", 400); st.weekDay = iso; draw(); focusOn(`.wkb-day[data-iso='${iso}']`); if (window.innerWidth / A.zoom() < 1180) panel.scrollIntoView({ block: "start" }); },
        keydown: (e) => { if (e.key === "Tab" && !e.shiftKey && iso === st.weekDay && stopAt(1)) { e.preventDefault(); return; } const to2 = e.key === "ArrowRight" ? 1 : (e.key === "ArrowLeft" ? -1 : 0); if (!to2) return; e.preventDefault(); const w = weeks[st.week], n = w[w.indexOf(iso) + to2]; if (n) { st.weekDay = n; draw(); focusOn(`.wkb-day[data-iso='${n}']`); } } } }, [
        h("span", { class: "wkb-dh", "aria-hidden": "true" }, [h("small", { class: "w-l", text: F.DAYS[U.isoToDate(iso).getDay()] }), h("small", { class: "w-s", text: F.DAYS[U.isoToDate(iso).getDay()].slice(0, 3) }), h("b", { class: "num", text: String(dayNo(iso)) }), h("em", { class: s.k === "todo" ? "is-todo" : "", text: note })]),
        h("span", { class: "wkb-body" + (lanes.length > 2 ? " many" : ""), "aria-hidden": "true" }, on ? [lanes, meets] : h("span", { class: "wkb-x", text: s.text }))]);
    }
    const FIRST = ".dp-time input, .dp-empty.is-todo .btn", stopAt = (dir) => { const l = panel.querySelectorAll(FIRST), el = l[dir > 0 ? 0 : l.length - 1]; if (el) el.focus({ preventScroll: true }); return Boolean(el); };
    const hasStop = (iso) => { const d = A.loadMonth(y, m).days[iso]; return d ? !d.off && Object.values(d.children).some((p) => !p.absent) : dayState(A.loadMonth(y, m), A.profile(), iso).k === "todo"; };
    function tabDay(dir, test) { const w = weeks[st.week], i = w.indexOf(st.weekDay), n = (dir > 0 ? w.slice(i + 1) : w.slice(0, i).reverse()).find(hasStop); if (test) return Boolean(n) || dir > 0; if (n) { st.weekDay = n; draw(); stopAt(dir); } else focusOn(".wkv-end .btn"); return true; }
    function pick(iso, focus) { if (iso !== st.weekDay) fx(panel, "fx-day", 400); st.weekDay = iso; draw(); focusOn(focus || "#dp-title"); }
    function openWeek(k, iso) { const dir = k > st.week ? "fx-next" : (k < st.week ? "fx-prev" : ""); if (dir) { board.classList.remove("fx-next", "fx-prev"); fx(board, dir, 600); fx(panel, "fx-day", 400); } st.week = k; st.weekDay = iso || firstOf(weeks[k]); draw(); }
    function next() {
      const w = weeks[st.week], bad = issuesOf(w);
      if (bad.length) { pick(bad[0].iso, ".dp-fill, .dp-empty .btn, #dp-title"); fx(panel.querySelector(".dp-kid.needs, .dp-empty.is-todo"), "fx-need", 950); R.toast(`Il reste ${F.plural(bad.length, "jour")} à compléter dans cette semaine.`); return; }
      put("revu:" + key, Array.from(new Set(keys(y, m).concat(monday(w[0])))));
      const l = A.reviewed(y, m), to = weeks.findIndex((x, k) => !l.includes(k));
      if (to >= 0) { openWeek(to); refresh(); focusOn(".wkv-h"); window.scrollTo(0, 0); return; }
      const left = issues();
      if (left.length) { const k = weeks.findIndex((x) => x.includes(left[0].iso)); if (k >= 0) openWeek(k, left[0].iso); R.toast(`Il reste ${F.plural(left.length, "jour")} à compléter.`); return; }
      const d = A.loadMonth(y, m); d.verified = true; A.saveMonth(d); st.step = "pay"; A.render(); R.toast("Présences validées. Étape suivante : le salaire.");
    }
    function drawBoard() {
      const data = A.loadMonth(y, m), profile = A.profile(), done = A.reviewed(y, m), w = weeks[st.week], all = issues();
      const before = A.barsBefore(board);
      R.clear(nav); R.clear(head); R.clear(board); R.clear(end);
      R.append(nav, weeks.map((x, k) => { const bad = issuesOf(x, all).length, ok = done.includes(k) && !bad; return h("li", null, h("button", { type: "button", "aria-current": k === st.week ? "step" : null, class: ok ? "is-ok" : (bad ? "is-bad" : ""), "aria-label": `${dayNo(x[0])}–${dayNo(x[x.length - 1])} : semaine ${span(x)}${ok ? ", relue" : (bad ? `, ${F.plural(bad, "jour")} à compléter` : ", à relire")}`, on: { click: () => { openWeek(k); focusOn(".wkv-h"); } } }, [h("span", { "aria-hidden": "true", text: `${dayNo(x[0])}–${dayNo(x[x.length - 1])}` }), h("span", { class: "wkv-dots", "aria-hidden": "true" }, x.map((iso) => h("i", { class: "d-" + dayState(data, profile, iso).k }))), h("i", { class: "wkv-m", "aria-hidden": "true", text: ok ? "✓" : (bad ? "?" : "") })])); }));
      const ahead = w[w.length - 1] > A.todayIso(), nd = w.filter((iso) => dayState(data, profile, iso).k === "diff").length, bad = issuesOf(w, all).length;
      R.append(head, [h("h3", { class: "wkv-h", tabindex: "-1", text: `Semaine ${span(w)}` }), h("p", { class: "muted", text: ahead ? "Semaine à venir, préremplie avec les horaires habituels." : [bad ? `${F.plural(bad, "jour")} à compléter` : "", nd ? `${F.plural(nd, "jour")} ${nd > 1 ? "différents" : "différent"} de l'habitude` : ""].filter(Boolean).join(", ") || "Tout correspond aux horaires habituels." })]);
      const ts = []; w.forEach((iso) => { const d = data.days[iso]; profile.children.forEach((c) => Compute.usualSlots(c, iso).forEach((s) => ts.push(MIN(s.in), MIN(s.out)))); if (d && !d.off) { Object.values(d.children).forEach((p) => p.slots.forEach((s) => ts.push(MIN(s.in), MIN(s.out)))); (d.meetings || []).forEach((s) => ts.push(MIN(s.in), MIN(s.out))); } });
      const ok = ts.filter((v) => Number.isFinite(v)), from = Math.max(0, Math.floor(Math.min(...ok.map((v) => v - 15), 420) / 60) * 60), to = Math.min(1440, Math.ceil(Math.max(...ok.map((v) => v + 30), 1140) / 60) * 60), hours = (to - from) / 60;
      scale = { from, to }; pop.hidden = true; board.style.setProperty("--h", hours); board.style.setProperty("--n", Math.max(5, w.length));
      const lead = w.length < 5 && dayNo(w[0]) < 7 ? (U.isoToDate(w[0]).getDay() + 6) % 7 : 0;
      R.append(board, [h("span", { class: "wkb-ax num", "aria-hidden": "true" }, Array.from({ length: hours + 1 }, (_, i) => (i % 2 ? null : h("span", { style: `top:${i / hours * 100}%`, text: `${from / 60 + i}h` })))), Array.from({ length: Math.min(4, lead) }, () => h("span", { class: "wkb-void" })), w.map((iso) => column(data, profile, iso, from, to)), pop]);
      A.barsAfter(board, before); requestAnimationFrame(() => { if (nav.isConnected) A.slide(box); });
      const last = done.filter((k) => k !== st.week).length >= weeks.length - 1;
      R.append(end, [ahead ? h("p", { class: "muted", text: "Relecture possible à la fin de la semaine." }) : btn(last ? "Conforme, terminer les présences" : "Conforme, semaine suivante", next, "btn-primary big"), btn("Arrêter ici", () => { A.go("home"); R.toast(`Tout est enregistré. Reprise prévue : semaine ${span(weeks[st.week])}.`); })]);
    }
    function draw() {
      drawBoard();
      const w = weeks[st.week], i = w.indexOf(st.weekDay);
      A.dayPanel(st.weekDay, { host: panel, onTab: tabDay, onChange: () => { drawBoard(); refresh(); },
        onPrev: i > 0 ? () => pick(w[i - 1]) : (st.week > 0 ? () => { openWeek(st.week - 1, weeks[st.week - 1][weeks[st.week - 1].length - 1]); focusOn("#dp-title"); } : null),
        onNext: i < w.length - 1 ? () => pick(w[i + 1]) : (st.week < weeks.length - 1 ? () => { openWeek(st.week + 1, weeks[st.week + 1][0]); focusOn("#dp-title"); } : null) });
    }
    draw();
    return box;
  };

  // ---------------------------------------------------------------- Sauvegarde
  A.away = () => get("ailleurs", null);
  A.setAway = () => put("ailleurs", A.todayIso());
  A.saveCard = () => h("section", { class: "card saveline", "aria-label": "Sauvegarde" }, [R.icon("disk"), h("p", null, [h("b", { text: "Sauvegarde" }), h("span", { class: "muted", text: A.backup.last() })]), btn("Faire une copie", A.backup.copy)]);

  // ---------------------------------------------------------------- Déclaration expliquée
  const say = (text) => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = "fr-FR"; u.rate = .92; speechSynthesis.speak(u); return true; } catch (e) { return false; } };
  A.declareCard2 = (m, handlers) => {
    const without = m.net, win = m.imposable <= without, second = get("declarant", 1) === 2, gross = m.dec.percu + m.dec.meals;
    const cAb = second ? "1HA" : "1GA", cRev = second ? "1BJ" : "1AJ";
    const field = (code, v, note) => h("span", { class: "case" }, [h("span", { class: "case-c", text: code }), h("span", { class: "case-v num" + (v === null ? " is-void" : ""), text: v === null ? "laisser vide" : n0(v) }), note ? h("span", { class: "sr", text: note }) : null]);
    const steps = win ? [
      m.meals ? [h("div", null, [h("b", { text: "Remplacer le montant prérempli" }), h("p", { text: `Salaires et indemnités (${eur(m.dec.percu)}), plus les repas fournis par les parents (${eur(m.dec.meals)}), avantage en nature.` })]), field(cRev, gross)]
        : [h("div", null, [h("b", { text: "Garder le montant prérempli" }), h("p", { text: `Il doit être proche de ${eur(gross)}. S'il est différent, comparer les fiches de paie avec la synthèse mensuelle.` })]), field(cRev, gross)],
      [h("div", null, [h("b", { text: "Écrire l'abattement" }), h("p", { text: m.meals ? "Dans le cadre « Abattement forfaitaire »." : "Dans le cadre « Abattement forfaitaire ». C'est le seul montant à saisir." })]), field(cAb, m.dec.abatt)],
      [h("div", null, [h("b", { text: "Vérifier le résultat" }), h("p", { text: `Après l'abattement, le site doit afficher ${eur(m.dec.imposable)}.` })]), h("span", { class: "case-r num", text: eur(m.dec.imposable) })]
    ] : [
      [h("div", null, [h("b", { text: "Remplacer le montant prérempli" }), h("p", { text: "Salaire seul, sans les indemnités." })]), field(cRev, without)],
      [h("div", null, [h("b", { text: "Ne pas remplir l'abattement" }), h("p", { text: "Cette année, il n'est pas avantageux." })]), field(cAb, null)]
    ];
    const speech = win ? `Pour les revenus de ${m.year}. Reçu : ${Math.round(gross)} euros. Abattement : ${Math.round(m.dec.abatt)} euros. Reste imposable : ${Math.round(m.dec.imposable)} euros. Écrire ${Math.round(m.dec.abatt)} dans la case ${cAb.split("").join(" ")}.` : `Pour les revenus de ${m.year}. L'abattement n'est pas avantageux. Écrire ${Math.round(without)} dans la case ${cRev.split("").join(" ")}.`;
    const part = (cls, t, v, d) => h("div", { class: "eq-p " + cls }, [h("span", { text: t }), h("b", { class: "num", text: eur(v) }), h("small", { text: d })]);
    const pick = (n, t) => h("button", { type: "button", "aria-pressed": String((second ? 2 : 1) === n), text: t, on: { click: () => { put("declarant", n); A.render(); } } });
    return h("section", { class: "declare decl2" }, [
      h("div", { class: "decl-h" }, [h("div", null, [h("h2", { text: `Déclaration ${m.year + 1}` }), h("p", { text: win ? `Revenus de ${m.year}. L'abattement est l'option la plus avantageuse.` : `Revenus de ${m.year}. Cette année, mieux vaut déclarer sans abattement.` })]), "speechSynthesis" in window ? btn("Écouter", () => { if (!say(speech)) R.toast("La lecture à voix haute n'est pas disponible sur cet ordinateur."); }) : null]),
      win ? h("div", { class: "eq", role: "group", "aria-label": "Le calcul en une ligne" }, [part("is-in", "Reçu dans l'année", gross, "Les 12 fiches de paie : salaires et indemnités"), h("i", { "aria-label": "moins", text: "−" }), part("is-ab", "Abattement", m.dec.abatt, "Calculé avec les présences, prévu par la loi"), h("i", { "aria-label": "égale", text: "=" }), part("is-out", "Reste imposable", m.dec.imposable, `Contre ${eur(without)} sans l'abattement`)]) : null,
      h("div", { class: "who" }, [h("b", { id: "who-l", text: "Sur la déclaration, l'assistante maternelle est" }), h("div", { class: "seg", role: "group", "aria-labelledby": "who-l" }, [pick(1, "le premier nom"), pick(2, "le second nom")])]),
      h("ol", { class: "todo-declare" }, steps.map((x) => h("li", null, x))),
      win ? h("p", { class: "small muted", text: `Sur une déclaration papier : ${eur(m.dec.imposable)} en ${cRev} et ${eur(m.dec.abatt)} en ${cAb}.` }) : null,
      h("div", { class: "row" }, [m.viewing ? null : btn("Marquer comme déclarée", () => handlers.onDeclared(true), "btn-primary"), btn("Dossier justificatif", () => A.openDossier(m.year))])
    ]);
  };

  // ---------------------------------------------------------------- PDF : le mois, l'année, le dossier
  const M12 = Array.from({ length: 12 }, (_, m) => m);
  function perKid(y, m) {
    const data = A.loadMonth(y, m), f = A.forfait(y, m), profile = A.profile(), by = {};
    Object.keys(data.days).sort().forEach((iso) => { const d = data.days[iso]; if (d.off) return; Object.keys(d.children).sort(Compute.compareChildIds).forEach((id) => {
      const p = d.children[id], coef = C.coef(id, iso), r = C.computeChildDay(p, f * coef); if (r.status !== "ok") return;
      const name = Compute.childLabel(profile, id, p), x = by[name] = by[name] || { name, k: kidRank(profile, id), full: 0, part: 0, hours: 0, sum: 0, majo: false };
      if (r.hours >= 8) x.full++; else { x.part++; x.hours += r.hours; } x.sum += r.abatt; if (coef > 1) x.majo = true;
    }); });
    return by;
  }
  const missing = (y) => M12.filter((m) => A.started(y, m)).map((m) => [m, ["recto", "verso"].filter((s) => !S.fiches.has(y, m, s))]).filter((x) => x[1].length);
  const th = (l) => h("thead", null, h("tr", null, l.map((t, i) => h("th", { scope: "col", class: i ? "r" : "", text: t }))));
  const who = () => { const p = A.profile(); return `${p.firstName || ""} ${p.lastName || ""}`.trim(); };
  function sheet(cls, title, sub, body, n, of) {
    const p = A.profile();
    return h("article", { class: "pp " + cls }, [h("header", { class: "pp-h" }, [h("div", null, [h("h2", { text: title }), h("p", { text: sub })]), h("p", { class: "pp-who" }, [h("b", { text: who() }), h("span", { text: `Assistante maternelle${p.employer ? `, ${p.employer}` : ""}` })])]),
      h("div", { class: "pp-b" }, body), h("footer", null, [h("span", { text: `AB’assmat, le ${F.dateLong(A.todayIso()).replace(/^\S+ /, "")} ${A.todayIso().slice(0, 4)}` }), of > 1 ? h("span", { class: "num", text: `Page ${n} sur ${of}` }) : null])]);
  }
  const figs = (l) => h("div", { class: "pp-figs" }, l.filter(Boolean).map(([t, v, c]) => h("div", { class: c || "" }, [h("span", { text: t }), h("b", { class: "num", text: v })])));
  const kidTable = (list, total) => h("table", { class: "num" }, [th(["Enfant", "Jours de 8 h ou plus", "Jours de moins de 8 h", "Abattement"]), h("tbody", null, list.map((x) => h("tr", null, [h("th", { scope: "row" }, [h("i", { class: "pp-dot", data: { k: x.k } }), x.name + (x.majo ? " (majoré)" : "")]), h("td", { class: "r", text: String(x.full) }), h("td", { class: "r", text: x.part ? `${x.part} (${F.dur(Math.round(x.hours * 60))})` : "0" }), h("td", { class: "r", text: F.euro(U.round2(x.sum)) })]))), h("tfoot", null, h("tr", null, [h("th", { scope: "row", colSpan: 3, text: "Total" }), h("td", { class: "r", text: F.euro(total) })]))]);

  function monthPage(y, m, n, of) {
    const data = A.loadMonth(y, m), profile = A.profile(), rec = Compute.computeMonthRecap(y, m), f = A.forfait(y, m), by = perKid(y, m), hs = A.hsDays(data, "9999-12-31").reduce((a, x) => a + x.r.dueMin, 0), weeks = A.weeks(y, m), sat = weeks.some((w) => w.some((iso) => [0, 6].includes(U.isoToDate(iso).getDay())));
    const cell = (iso) => {
      const d = data.days[iso], s = dayState(data, profile, iso), on = d && !d.off, tot = on ? C.computeDayTotal(d, f, iso).dayTotal : 0, ot = on ? O.computeDay(d) : null;
      return h("div", { class: "pp-d is-" + s.k }, [h("p", null, [h("b", { class: "num" }, [String(dayNo(iso)), ot && ot.dueMin ? h("small", { text: ` +${F.dur(ot.dueMin)}` }) : null]), tot ? h("span", { class: "num", text: F.euro(tot) }) : null]),
        on ? Object.keys(d.children).sort(Compute.compareChildIds).map((id) => { const p = d.children[id]; return h("span", { class: "pp-k" + (p.absent ? " is-abs" : ""), data: { k: kidRank(profile, id) } }, [h("b", { text: Compute.childLabel(profile, id, p) }), h("span", { class: "num", text: p.absent ? MOTIF[p.motif] || "absent" : p.slots.map((x) => `${x.in ? T(x.in) : "?"}–${x.out ? T(x.out) : "?"}`).join(", ") })]); }) : h("em", { text: s.text }),
        on && (d.meetings || []).length ? h("small", { class: "pp-m num", text: `Réunion ${F.slots(d.meetings)}` }) : null]);
    };
    const row = (w) => { const out = Array.from({ length: sat ? 6 : 5 }, () => h("div", { class: "pp-d is-void" })); w.forEach((iso) => { const i = Math.min(out.length - 1, (U.isoToDate(iso).getDay() + 6) % 7); out[i] = cell(iso); }); return out; };
    const abs = A.absences.summary(data);
    return sheet("is-month", `${F.cap(F.monthName(m))} ${y}`, data.done ? "Mois clôturé" : "Mois non clôturé, montants provisoires", [
      figs([["Abattement", F.euro(rec.abatt), "is-main"], ["Net imposable", rec.net ? F.euro(rec.net) : "–"], ["Indemnités", data.irf !== null ? F.euro(rec.irf) : "–"], rec.meals ? ["Repas fournis", F.euro(rec.meals)] : null, ["Heures sup.", hs ? F.dur(hs) : "0 h"]]),
      h("div", { class: "pp-cal" + (sat ? " has-sat" : "")+ ((n) => (n > 36 ? " is-dense is-xdense" : (n > 27 ? " is-dense" : "")))(weeks.length * (1.6 + Math.max(0, ...Object.values(data.days).map((d) => (d.off ? 0 : Object.keys(d.children).length + (d.meetings || []).length)))) ) }, [["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", sat ? "Week-end" : null].filter(Boolean).map((t) => h("div", { class: "pp-dn", text: t })), weeks.map(row)]),
      kidTable(Object.values(by), rec.abatt),
      h("p", { class: "pp-note", text: `Calcul : SMIC horaire ${F.euro(Compute.smicForYear(y, m))} × 3 = ${F.euro(f)} par enfant pour 8 h ou plus, en proportion en dessous.${hs ? " À côté de la date : heures supplémentaires." : ""}${abs ? ` Absences : ${abs}.` : ""}` })
    ], n, of);
  }

  function yearPage(y, n, of) {
    const rec = Compute.computeYearRecap(y), t = rec.totals, hs = Compute.hsCompare(y), done = M12.filter((m) => A.loadMonth(y, m).done).length, full = done === 12 || S.isYearDeclared(y), win = t.imposable <= t.net, second = get("declarant", 1) === 2, top = Math.max(...rec.months.map((r) => r.abatt), 1), total = {};
    M12.forEach((m) => Object.values(perKid(y, m)).forEach((k) => { const a = total[k.name] = total[k.name] || { name: k.name, k: k.k, full: 0, part: 0, hours: 0, sum: 0, majo: false }; a.full += k.full; a.part += k.part; a.hours += k.hours; a.sum += k.sum; a.majo = a.majo || k.majo; }));
    const gross = t.declare.percu + t.declare.meals, box = (c, v) => h("span", { class: "case" }, [h("span", { class: "case-c", text: c }), h("span", { class: "case-v num", text: n0(v) })]);
    return sheet("is-year", `Année ${y}`, full ? `Déclaration ${y + 1}` : `${done} mois clôturés sur 12, montants provisoires`, [
      h("div", { class: "eq" }, [h("div", { class: "eq-p is-in" }, [h("span", { text: "Reçu" }), h("b", { class: "num", text: eur(gross) })]), h("i", { text: "−" }), h("div", { class: "eq-p is-ab" }, [h("span", { text: "Abattement" }), h("b", { class: "num", text: eur(t.declare.abatt) })]), h("i", { text: "=" }), h("div", { class: "eq-p is-out" }, [h("span", { text: "Reste imposable" }), h("b", { class: "num", text: eur(t.declare.imposable) })])]),
      full ? h("div", { class: "pp-case" }, win ? [h("p", null, [h("b", { text: "À écrire sur la déclaration" }), h("span", { text: `Case ${second ? "1BJ" : "1AJ"} : ${eur(gross)}, en principe déjà prérempli.` })]), box(second ? "1HA" : "1GA", t.declare.abatt)] : [h("p", null, [h("b", { text: "Cette année, sans abattement" }), h("span", { text: "Salaire seul, à la place du montant prérempli." })]), box(second ? "1BJ" : "1AJ", t.net)]) : null,
      h("table", { class: "num pp-y" }, [th(["Mois", "Jours", "Net imposable", "Indemnités", "Heures sup.", "Abattement", ""]), h("tbody", null, rec.months.map((r, m) => { const data = A.loadMonth(y, m), nd = Object.values(data.days).filter((d) => !d.off && Object.values(d.children).some((k) => !k.absent)).length; return h("tr", { class: A.started(y, m) ? "" : "is-nil" }, [h("th", { scope: "row", text: F.cap(F.monthName(m)) }), h("td", { class: "r", text: nd || "–" }), h("td", { class: "r", text: r.net ? F.euro(r.net) : "–" }), h("td", { class: "r", text: r.irf ? F.euro(r.irf) : "–" }), h("td", { class: "r", text: hs.rows[m].calc ? F.dur(hs.rows[m].calc) : "–" }), h("td", { class: "r" }, h("b", { text: r.abatt ? F.euro(r.abatt) : "–" })), h("td", { class: "pp-bar" }, h("i", { style: `width:${r.abatt / top * 100}%` }))]); })),
        h("tfoot", null, h("tr", null, [h("th", { scope: "row", colSpan: 2, text: "Total" }), h("td", { class: "r", text: F.euro(t.net) }), h("td", { class: "r", text: F.euro(t.irf) }), h("td", { class: "r", text: hs.calc ? F.dur(hs.calc) : "–" }), h("td", { class: "r", text: F.euro(t.abatt) }), h("td")]))]),
      kidTable(Object.values(total), t.abatt)
    ], n, of);
  }

  function rulePage(y, n, of) {
    const miss = missing(y), smics = []; M12.forEach((m) => { const s = Compute.smicForYear(y, m), l = smics[smics.length - 1]; if (l && l[1] === s) l[2] = m; else smics.push([m, s, m]); });
    const majo = M12.some((m) => Object.values(perKid(y, m)).some((x) => x.majo));
    return sheet("is-year", "Comment le montant est calculé", `Revenus de ${y}`, [
      h("p", { class: "pp-big", text: "La loi accorde aux assistantes maternelles un abattement pour chaque enfant et chaque jour d'accueil (article 80 sexies du Code général des impôts)." }),
      h("div", { class: "pp-rules" }, [["8 h ou plus", "3 × le SMIC horaire", "par enfant et par jour"], ["Moins de 8 h", "En proportion", "7 h donnent 7/8 du montant"], majo ? ["Salaire majoré", "4 × le SMIC horaire", "pour l'enfant concerné"] : ["Enfant absent", "Rien", "même si le jour est payé"]].map(([a, b, c]) => h("div", null, [h("span", { text: a }), h("b", { text: b }), h("small", { text: c })]))),
      h("h3", { text: "SMIC utilisé" }), h("table", { class: "num" }, [th(["Période", "SMIC horaire", "Par enfant et par jour"]), h("tbody", null, smics.map(([a, s, b]) => h("tr", null, [h("th", { scope: "row", text: a === b ? F.cap(F.monthName(a)) : `${F.cap(F.monthName(a))} à ${F.monthName(b)}` }), h("td", { class: "r", text: F.euro(s) }), h("td", { class: "r", text: F.euro(A.forfait(y, a)) })])))]),
      h("h3", { text: "Dans ce dossier" }), h("ul", { class: "pp-list" }, [h("li", { text: "Le résumé de l'année" }), h("li", { text: "Une page par mois, avec les horaires et le montant de chaque jour" })]),
      h("h3", { text: "À joindre" }), h("ul", { class: "pp-list is-box" }, [h("li", { text: "Les fiches de présence signées" }), h("li", { text: "Les fiches de paie" }), majo ? h("li", { text: "Le justificatif du salaire majoré" }) : null]),
      miss.length ? h("p", { class: "pp-miss", text: `Fiches de présence à retrouver : ${miss.map(([m, s]) => `${F.monthName(m)} (${s.join(" et ")})`).join(", ")}.` }) : null
    ], n, of);
  }
  const PDF = {
    month: (y, m) => [monthPage(y, m, 1, 1)],
    year: (y) => [yearPage(y, 1, 1)],
    dossier: (y) => { const ms = M12.filter((m) => A.started(y, m)), of = ms.length + 2; return [yearPage(y, 1, of), rulePage(y, 2, of)].concat(ms.map((m, i) => monthPage(y, m, i + 3, of))); }
  };
  A.pdfMount = (kind, y, m, eco) => { const old = document.getElementById("print-root"); if (old) old.remove(); const root = h("div", { id: "print-root", class: "pp-root" + (eco ? " is-eco" : "") }, PDF[kind](y, m)); document.body.appendChild(root); document.documentElement.classList.add("is-printing"); return root; };
  const unmount = () => { const r = document.getElementById("print-root"); if (r) r.remove(); document.documentElement.classList.remove("is-printing"); };
  window.addEventListener("afterprint", unmount);
  /** Aperçu : ce qui est à l'écran est ce qui s'imprime. */
  A.pdf = (kind, y, m) => {
    let eco = get("eco", false);
    const view = h("div", { class: "pp-view", tabindex: "0", role: "group", "aria-label": "Aperçu des pages" }), title = { month: () => `${F.cap(F.monthName(m))} ${y}`, year: () => `Année ${y}`, dossier: () => `Dossier ${y}` };
    const mm = m === undefined ? null : m, pages = h("span", { class: "muted", role: "status" });
    const kinds = h("div", { class: "seg strong", role: "group", "aria-label": "Document" });
    const draw = () => {
      const l = PDF[kind](y, mm); R.clear(view); view.classList.toggle("is-eco", eco); R.append(view, l); pages.textContent = `${F.plural(l.length, "page")} A4`; view.scrollTop = 0;
      R.clear(kinds); R.append(kinds, [mm !== null ? ["month", title.month()] : null, ["year", "Résumé de l'année"], ["dossier", "Dossier complet"]].filter(Boolean).map(([k, t]) => h("button", { type: "button", "aria-pressed": String(k === kind), text: t, on: { click: () => { kind = k; draw(); } } })));
    };
    R.openSheet({ wide: true, title: "PDF à imprimer ou à garder", body: [h("div", { class: "row" }, [kinds, pages]), view, h("div", { class: "row pp-act" }, [btn("Imprimer ou enregistrer en PDF", () => { A.pdfMount(kind, y, mm, eco); setTimeout(() => { try { window.print(); } catch (e) { R.toast("L'impression est bloquée dans cette fenêtre."); } setTimeout(unmount, 1500); }, 60); }, "btn-primary"),
      h("label", { class: "pp-eco" }, [h("input", { type: "checkbox", checked: eco, on: { change: (e) => { eco = e.target.checked; put("eco", eco); draw(); } } }), "Économiser l'encre"])])] });
    draw();
  };
  A.openDossier = (y) => A.pdf("dossier", y);
  A.print = { month: (y, m) => A.pdf("month", y, m), year: (y) => A.pdf("year", y), dossier: (y) => A.pdf("dossier", y) };
  A.dossierCard = (y) => { const miss = missing(y); return h("section", { class: "card dos" }, [h("div", null, [h("h2", { text: "En cas de contrôle" }), h("p", { class: "muted", text: `Le dossier ${y} réunit le résumé de l'année, la règle de calcul et une page par mois.${miss.length ? ` Il manque des fiches de présence pour ${miss.length} mois.` : ""}` })]), btn("Voir le dossier", () => A.openDossier(y), "btn-primary")]); };

  // ---------------------------------------------------------------- Choisir un mois, revenir à l'année
  const stateOfMonth = (y, m) => { const k = ym(y, m), now = A.todayIso().slice(0, 7); if (!A.started(y, m)) return k > now ? ["later", "À venir"] : ["void", "Vide"]; if (A.loadMonth(y, m).done || S.isYearDeclared(y)) return ["done", "Clôturé"]; return k < now ? ["todo", "À finir"] : (k === now ? ["now", "En cours"] : ["later", "À venir"]); };
  A.pickMonth = () => {
    const from = st.from; let y = st.year;
    const known = A.storedYears().filter((v) => M12.some((m) => A.started(v, m))), min = Math.min(...known, st.year) - 1, max = Math.max(...known, new Date().getFullYear());
    const head = h("div", { class: "mp-y" }), grid = h("div", { class: "mp-g" }), first = A.toFinish()[0];
    const go = (yy, m) => { R.closeSheet(); if (from === "years") { st.selYear = yy; A.openMonth(yy, m, "read", "years"); } else A.openMonth(yy, m, "edit", "entry"); const b = document.querySelector(".month-pick"); if (b) b.focus({ preventScroll: true }); };
    const draw = (focus) => {
      R.clear(head); R.clear(grid);
      const arrow = (d, t) => h("button", { type: "button", id: `mp-${d}`, class: "nav-btn", "aria-label": t, disabled: y + d < min || y + d > max, on: { click: () => { y += d; draw(`mp-${d}`); } } }, R.icon(d < 0 ? "prev" : "next"));
      R.append(head, [arrow(-1, "Année précédente"), h("b", { class: "num", role: "status", text: String(y) }), arrow(1, "Année suivante")]);
      R.append(grid, M12.map((m) => { const [k, t] = stateOfMonth(y, m); return h("button", { type: "button", class: `mp-m is-${k}`, "aria-current": y === st.year && m === st.monthIndex ? "date" : null, on: { click: () => go(y, m) } }, [h("b", { text: F.cap(F.monthName(m)) }), h("span", { text: (k === "done" ? "✓ " : "") + t })]); }));
      if (focus) { const el = document.getElementById(focus); if (el && !el.disabled) el.focus(); }
    };
    R.openSheet({ title: "Choisir un mois", body: [head, grid, first && from !== "years" ? h("div", null, btn(`Mois à finir : ${F.monthName(first.monthIndex)} ${first.year}`, () => go(first.year, first.monthIndex))) : null] });
    draw(); const c = grid.querySelector("[aria-current]") || grid.querySelector("button"); if (c) c.focus();
  };
  A.backToYear = () => { const y = st.year, m = st.monthIndex; A.go("years", { selYear: y }); const row = Array.from(document.querySelectorAll("#main .rtable th .lnk")).find((b) => b.textContent === F.cap(F.monthName(m))); if (row) { row.focus({ preventScroll: true }); row.scrollIntoView({ block: "center" }); } };
  A.yearStrip = () => h("nav", { class: "ystrip", "aria-label": `Mois de ${st.year}` }, [h("button", { type: "button", class: "btn yback", on: { click: A.backToYear } }, [R.icon("prev"), `Année ${st.year}`]), h("div", { class: "ystrip-m" }, M12.map((m) => { const [k] = stateOfMonth(st.year, m), name = F.monthName(m); return h("button", { type: "button", disabled: !A.started(st.year, m), "aria-current": m === st.monthIndex ? "page" : null, "aria-label": F.cap(name), class: "is-" + k, text: F.cap(name.length > 5 ? { 0: "janv.", 1: "févr.", 6: "juil.", 8: "sept.", 9: "oct.", 10: "nov.", 11: "déc." }[m] || name : name), on: { click: () => { A.openMonth(st.year, m, "read", "years"); const b = document.querySelector(".ystrip [aria-current]"); if (b) b.focus({ preventScroll: true }); } } }); }))]);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && st.tab === "month" && st.from === "years" && !R.isSheetOpen()) A.backToYear(); });

  // ---------------------------------------------------------------- Les trois étapes du mois, jusqu'à la déclaration
  const toStep = (k) => { st.step = k; A.render(); window.scrollTo(0, 0); };
  A.monthSteps = ({ ok, f, issues, progress, ahead, done }) => {
    const item = (k, n, title, sub, good, alert) => h("li", null, h("button", { type: "button", "aria-current": st.step === k ? "step" : null, on: { click: () => { toStep(k); const b = document.querySelector(".mstep [aria-current]"); if (b) b.focus({ preventScroll: true }); } } }, [
      h("span", { class: "mk" + (good ? " ok" : ""), text: good ? "✓" : String(n) }), h("span", { class: "ms-t" }, [h("b", { text: title }), h("span", { class: alert ? "is-alert" : "", text: sub })])]));
    return A.stepFx(h("ol", { class: "mstep", "aria-label": "Étapes du mois" }, [
      item("days", 1, "Présences", issues.length ? `${F.plural(issues.length, "jour")} à compléter` : (ok.days ? "validées" : (ahead ? "mois en cours" : "à relire")), ok.days, issues.length > 0),
      item("pay", 2, "Salaire", progress.payDone ? "saisi" : "2 montants à saisir", ok.pay),
      item("sum", 3, "Bilan", done ? "clôturé" : (ok.days && ok.pay ? "à clôturer" : "pour la déclaration"), done)]), { days: ok.days, pay: ok.pay, sum: done });
  };

  /** Repère sur la fiche de paie : quels montants recopier, et lequel ne pas prendre. */
  A.paySample = () => h("figure", { class: "slip" }, [h("figcaption", { text: "Où les trouver sur la fiche de paie" }), h("div", { class: "slip-p num", role: "img", "aria-label": "Exemple de fiche de paie : recopier le net imposable du mois et les indemnités d'entretien et de repas, pas le net payé ni le cumul." }, [
    ["", "Salaire brut", "1 580,00"], ["", "Cotisations", "– 345,44"], ["is-1", "Net imposable", "1 234,56"], ["is-2", "Indemnités d'entretien", "73,45"], ["is-2", "Indemnités de repas", "50,00"], ["is-no", "Net payé", "1 311,20"], ["is-no", "Net imposable cumulé", "7 407,36"]
  ].map(([c, a, b]) => h("p", { class: c }, [h("span", { text: a }), h("b", { text: b }), h("i", { text: c === "is-1" ? "1" : (c === "is-2" ? "2" : (c ? "non" : "")) })]))), h("p", { class: "small muted", text: "Exemple. Les noms peuvent varier un peu. Les deux indemnités s'additionnent." })]);

  /** Étape 3 : ce que le mois apporte à la déclaration, et ce qui manque encore. */
  A.monthSummary = ({ data, f, issues, progress, ahead, onDetail, onHours, hours, fiche }) => {
    const y = st.year, m = st.monthIndex, name = F.monthName(m), paid = progress.payDone, days = data.verified && !issues.length;
    const part = (cls, from, t, v, link) => h("div", { class: "eq-p " + cls }, [h("small", { text: from }), h("span", { text: t }), h("b", { class: "num", text: v }), link]);
    const doneN = M12.filter((k) => A.loadMonth(y, k).done).length;
    const check = (good, t, s, b, run) => h("li", { class: good ? "is-ok" : "is-no" }, [h("span", { class: "sv-i", "aria-hidden": "true" }, good ? R.icon("check") : "!"), h("span", null, [h("b", { text: t }), h("span", { class: "muted", text: s })]), good ? null : btn(b, run)]);
    return h("div", { class: "msum" }, [
      h("section", { class: "card" }, [h("h2", { text: `Le bilan ${F.de(name)}` }),
        h("div", { class: "eq" }, [part("is-in", "Étape 2, la fiche de paie", "Reçu", paid ? F.euro(f.percu) : "à saisir", h("small", { text: "Net imposable et indemnités" })), h("i", { "aria-label": "moins", text: "−" }), part("is-ab", "Étape 1, les présences", issues.length ? "Abattement provisoire" : "Abattement", F.euro(f.abatt), h("button", { type: "button", class: "lnk", text: "Voir le calcul", on: { click: onDetail } })), h("i", { "aria-label": "égale", text: "=" }), part("is-out", "Pour la déclaration", "Reste imposable", paid ? F.euro(f.apres) : "–", h("small", { text: paid && f.apres < 0 ? "Négatif : se déduit des autres mois" : "S'ajoute aux autres mois" }))]),
        h("p", { class: "muted" }, ["Heures supplémentaires, pour information : ", h("b", { class: "num", text: hours ? F.dur(hours) : "0 h" }), hours ? [" ", h("button", { type: "button", class: "lnk", text: "Détail", "aria-label": "Détail des heures supplémentaires du mois", on: { click: onHours } })] : null, "."])]),
      h("div", { class: "msum-2" }, [
        h("section", { class: "card" }, [h("h2", { text: ahead ? "Mois en cours" : "Avant de clôturer" }), h("ul", { class: "mcheck" }, [
          check(days, "Présences", issues.length ? `${F.plural(issues.length, "jour")} à compléter` : (days ? "validées" : (ahead ? "à valider en fin de mois" : "à relire avec la fiche papier")), "Ouvrir", () => toStep("days")),
          check(paid, "Salaire", paid ? "deux montants saisis" : "deux montants à saisir", "Saisir", () => toStep("pay")),
          check(!A.docsMissing(y, m).length, "Fiche de présence", A.docsMissing(y, m).length ? "photo à ajouter, peut attendre" : "ajoutée", "Ajouter", fiche)])]),
        h("section", { class: "card" }, [h("h2", { text: `Vers la déclaration ${y + 1}` }), h("div", { class: "bars12", role: "img", "aria-label": `${doneN} mois clôturés sur 12` }, M12.map((k) => h("span", { class: (A.loadMonth(y, k).done ? "on" : "") + (k === m ? " is-here" : "") }))),
          h("p", { text: doneN === 12 ? "Les 12 mois sont clôturés : les montants à déclarer sont prêts." : `${F.plural(doneN, "mois", "mois")} sur 12. Rien à déclarer chaque mois : la déclaration se fait une seule fois, au printemps ${y + 1}, avec le total de l'année.` })])])
    ]);
  };

  // ---------------------------------------------------------------- Animations : courtes, utiles, désactivables
  const fx = A.fx = (el, cls, ms) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); clearTimeout(el["_" + cls]); el["_" + cls] = setTimeout(() => el.classList.remove(cls), ms || 700); };
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  A.motion = (v) => { if (v !== undefined) put("anim", v); const on = get("anim", true); document.documentElement.classList.toggle("no-motion", !on); return on && !still.matches; };
  A.motion();
  let fxKey = "", fxAt = 0, okBefore = {};
  const pageKey = () => [st.onboarding ? "onb" : st.tab, st.step, st.tab === "month" ? `${st.year}-${st.monthIndex}-${st.entryView}` : "", st.tab === "years" ? `${st.selYear}-${st.yearView}` : ""].join("|");
  /** Fondu enchaîné : l'ancienne page reste posée au-dessus de la nouvelle et s'efface. Jamais de vide entre les deux. */
  function ghost(main) {
    if (!A.motion() || !main.firstChild || !fxKey || fxKey === pageKey() || A.tour.running()) return;
    document.querySelectorAll(".ghost").forEach((g) => g.remove());
    const top = main.querySelector(".entry-top"), card = top && top.nextElementSibling, keep = card && st.tab === "month" && st.mode === "edit" && fxKey.startsWith("month|") && fxKey.split("|")[2].startsWith(`${st.year}-${st.monthIndex}-`);
    const cut = keep ? (card.getBoundingClientRect().top - main.getBoundingClientRect().top) / A.zoom() : 0;
    const r = main.getBoundingClientRect(), z = A.zoom(), g = main.cloneNode(true), cs = getComputedStyle(main);
    g.removeAttribute("id"); g.className = "ghost"; g.inert = true; g.setAttribute("aria-hidden", "true"); g.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
    g.style.cssText = `position:fixed;left:${r.left / z}px;top:${r.top / z}px;width:${r.width / z}px;padding:${cs.padding};margin:0;max-width:none;box-sizing:border-box;min-height:100vh;--ch:${cs.getPropertyValue("--ch")};background:${getComputedStyle(document.body).backgroundColor};box-shadow:0 0 0 100vmax ${getComputedStyle(document.body).backgroundColor};clip-path:inset(${cut}px -100vw -100vh -100vw)`;
    document.body.appendChild(g);
    const a = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: "ease-out", fill: "forwards" }), end = () => g.remove(); a.onfinish = end; a.oncancel = end; setTimeout(end, 500);
  }
  function pageFx(main) {
    const key = pageKey(), now = performance.now(), wait = st.tab === "home" ? 3600 : 1300;
    if (key !== fxKey) { fxKey = key; fxAt = now; main.style.setProperty("--el", "0ms"); main.classList.add("fx-page"); clearTimeout(main._t); main._t = setTimeout(() => main.classList.remove("fx-page"), wait); fx(document.querySelector(".brand .logo"), "fx-tick", 950); }
    else if (now - fxAt < wait) main.style.setProperty("--el", `${Math.round(now - fxAt)}ms`); // redessin en cours d'animation : elle continue
    if (A.justClosed && st.tab === "home") { const m = A.justClosed.m; A.justClosed = null; setTimeout(() => { fx(document.querySelectorAll("#main .bars12 span")[m], "fx-pop", 600); fx(document.querySelector("#main .task .art"), "fx-joy", 3500); }, 450); }
  }
  /** Coche d'une étape : elle « saute » au moment où l'étape est terminée. */
  A.stepFx = (root, ok) => { const id = ym(st.year, st.monthIndex), b = okBefore[id] || ok; ["days", "pay", "sum"].forEach((k, i) => { if (ok[k] && !b[k]) fx(root.querySelectorAll(".mk")[i], "fx-pop", 600); }); okBefore[id] = Object.assign({}, ok); return root; };
  A.motionInit = () => { const c = A.backup.changed; A.backup.changed = (...a) => { c(...a); fx(document.getElementById("backup-pill"), "fx-saved", 600); }; };
  const LOGO = '<svg class="logo" viewBox="0 0 128 128" aria-hidden="true"><path d="M50 28c0-9 6-9 7-14 1-6 13-6 14 0 1 5 7 5 7 14z" fill="#fff"/><path d="M41 42h46c8 6 11 14 11 23v35c0 11-7 18-18 18H48c-11 0-18-7-18-18V65c0-9 3-17 11-23z" fill="#fff"/><path class="liq" d="M30 77c11-7 23-7 34 0s23 7 34 0v23c0 11-7 18-18 18H48c-11 0-18-7-18-18z"/><rect x="36" y="27" width="56" height="16" rx="6" fill="#201b2e"/><path d="M64 60v22" stroke="#201b2e" stroke-width="9" stroke-linecap="round"/><path class="hd" d="M64 82l15 9" stroke="#201b2e" stroke-width="9" stroke-linecap="round"/></svg>';
  const brand = document.querySelector(".brand img"); if (brand) { const t = document.createElement("template"); t.innerHTML = LOGO; brand.replaceWith(t.content.firstChild); }
  const motionSeg = () => { const b = (v, t) => h("button", { type: "button", "aria-pressed": String(get("anim", true) === v), text: t, on: { click: (e) => { A.motion(v); e.currentTarget.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === e.currentTarget))); } } }); return h("div", { class: "disp-row" }, [h("b", { text: "Animations" }), h("div", null, h("div", { class: "seg", role: "group", "aria-label": "Animations" }, [b(true, "Oui"), b(false, "Non")]))]); };
  A.motionSeg = motionSeg;

  // ---------------------------------------------------------------- Décors vivants et transitions
  const svgEl = (html) => { const t = document.createElement("template"); t.innerHTML = html; return t.content.firstChild; };
  const closedIn = (y) => M12.map((m) => A.started(y, m) && (A.loadMonth(y, m).done || S.isYearDeclared(y)));
  let handAt = -90;
  /** Années : les 12 points sont les mois, colorés quand ils sont clôturés ; l'aiguille montre l'avancement. */
  A.bandArt = (page) => {
    if (page === "years") {
      const on = closedIn(st.selYear || new Date().getFullYear()), n = on.filter(Boolean).length, a1 = -90 + 180 * n / 12, a0 = handAt; handAt = a1;
      const dots = on.map((v, k) => { const t = Math.PI * k / 11, x = 270 - 92 * Math.cos(t), y = 146 - 92 * Math.sin(t); return `<circle class="dt" style="--s:${k}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${v ? 13 : 10}" ${v ? `fill="${["#ff7a5c", "#201b2e", "#ffffff", "#5aa9ff"][k % 4]}"` : 'fill="none" stroke="#201b2e" stroke-width="4"'}/>`; }).join("");
      return `<svg viewBox="0 0 420 150" aria-hidden="true"><g class="dts">${dots}</g><path class="dsun" d="M206 150a64 64 0 0 1 128 0z" fill="#ff9d2e"/><path class="dhand" style="--a0:${a0}deg;--a1:${a1}deg" d="M270 146v-44" stroke="#201b2e" stroke-width="8" stroke-linecap="round"/></svg>`;
    }
    if (page === "settings") return '<svg viewBox="0 0 420 150" aria-hidden="true"><g class="cb" style="--s:0;--r:-5deg"><path d="M150 74h76v76h-76z" fill="#ff7a5c"/></g><g class="cb" style="--s:1;--r:4deg"><path d="M226 74h62v76h-62z" fill="#ffd45e"/><circle cx="257" cy="112" r="17" fill="#201b2e"/></g><g class="cb" style="--s:2;--r:3deg"><path d="M288 150a48 48 0 0 1 96 0z" fill="#5aa9ff"/></g><g class="cb" style="--s:3;--r:-14deg"><path d="m150 74 38-46 38 46z" fill="#201b2e"/></g><g class="cb" style="--s:4;--r:16deg"><path d="M236 24h42v50h-42z" fill="#fff" transform="rotate(8 257 50)"/></g></svg>';
    return null;
  };

  /** Saisie : le train avance avec le mois. Un wagon se charge à chaque étape finie. */
  const wheel = (x, r) => `<g class="wh" style="transform-origin:${x}px 50px"><circle cx="${x}" cy="50" r="${r}" fill="#201b2e"/><path d="M${x - r + 3} 50h${2 * r - 6}M${x} ${50 - r + 3}v${2 * r - 6}" stroke="#ffd45e" stroke-width="2.4"/></g>`;
  // Un seul train, gardé d'un écran à l'autre : il roule de là où il est jusqu'à l'étape choisie.
  const rail = { box: null, train: null, x: 0, goal: null, raf: 0, spin: 0, id: "", ok: {} };
  function railBuild() {
    const train = svgEl(`<svg class="train" viewBox="0 0 250 62" aria-hidden="true"><path d="M58 42h14M140 42h14" stroke="#201b2e" stroke-width="4"/>
      <g class="ld" data-l="pay">${'<circle cx="31" cy="21" r="12" fill="#ffd45e"/><path d="M35.500 15a7 7 0 1 0 0 12M23 19h10M23 23h9" stroke="#201b2e" stroke-width="2.600" fill="none"/>'}</g><path d="M4 30h54v14a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#fff"/>${wheel(17, 9)}${wheel(45, 9)}
      <g class="ld" data-l="days">${'<path d="M80 12h22v20H80z" fill="#ff7a5c"/><path d="M106 32a13 13 0 0 1 26 0z" fill="#8bd9b0"/>'}</g><path d="M72 30h68v14a4 4 0 0 1-4 4H76a4 4 0 0 1-4-4z" fill="#ffd45e"/>${wheel(88, 9)}${wheel(124, 9)}
      <path d="M154 10h34v38h-34z" fill="#ff7a5c"/><path d="M160 17h20v12h-20z" fill="#fff4d1"/><path d="M150 6h42v6h-42z" fill="#201b2e"/><path d="M188 24h38a12 12 0 0 1 12 12v12h-50z" fill="#ff7a5c"/><path d="M208 8h12v17h-12z" fill="#201b2e"/><path d="M204 4h20v6h-20z" fill="#201b2e"/>${wheel(168, 11)}${wheel(200, 9)}${wheel(225, 9)}<circle class="puff" cx="214" cy="-2" r="6" fill="#fff"/><circle class="puff p2" cx="214" cy="-2" r="4" fill="#fff"/></svg>`);
    const stop = svgEl(`<svg class="halt" viewBox="0 0 74 62" aria-hidden="true"><path d="M10 28h50v32H10z" fill="#fff"/><path d="m4 30 31-24 31 24z" fill="#201b2e"/><path d="M28 60V44a7 7 0 0 1 14 0v16z" fill="#ff7a5c"/><g class="flag"><path d="M64 60V14" stroke="#201b2e" stroke-width="3"/><path d="M64 14h-15l4 5-4 5h15z" class="fl" fill="#cfe3ff"/></g></svg>`);
    rail.box = h("div", { class: "rail", "aria-hidden": "true" }, [train, stop]); rail.train = train;
    window.addEventListener("resize", () => { if (rail.box.isConnected) railGo(true); });
  }
  const railPut = () => { rail.train.style.left = `${rail.x.toFixed(1)}px`; rail.train.style.setProperty("--wh", `${rail.spin.toFixed(1)}deg`); };
  /** Où s'arrêter : sous l'étape affichée ; pendant les présences, le train approche à chaque semaine relue. */
  function railTarget() {
    const W = rail.box.clientWidth, w = rail.train.getBoundingClientRect().width / A.zoom(), halt = rail.box.lastChild.getBoundingClientRect().width / A.zoom(), max = Math.max(0, W - w - halt - 8), L = rail.box.getBoundingClientRect().left, steps = Array.from(rail.box.parentElement.querySelectorAll(".mstep button"));
    const under = (n) => { const r = steps[n].getBoundingClientRect(); return Math.min(max, Math.max(0, (r.left + r.width / 2 - L) / A.zoom() - w / 2)); };
    if (!steps.length || !W) return rail.x;
    if (st.step === "sum") return max;
    if (st.step === "pay") return Math.min(max, Math.max(under(1), max * .55));
    const weeks = A.weeks(st.year, st.monthIndex).length, seen = rail.ok.days ? weeks : A.reviewed(st.year, st.monthIndex).length;
    return Math.min(under(0), max * .45) * (seen / Math.max(1, weeks));
  }
  function railGo(now) {
    if (!rail.box.isConnected) return;
    const to = railTarget(); if (rail.goal !== null && Math.abs(to - rail.goal) < 1 && !now) return;
    rail.goal = to; cancelAnimationFrame(rail.raf);
    const from = rail.x, d = to - from;
    if (now || !A.motion() || Math.abs(d) < 1) { rail.x = to; railPut(); return; }
    const t0 = performance.now(), T = Math.min(1500, 700 + Math.abs(d) * 1.1), spin0 = rail.spin;
    fx(rail.train, "fx-roll", T);
    const step = (t) => { const k = Math.min(1, (t - t0) / T), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; rail.x = from + d * e; rail.spin = spin0 + d * e * 5; railPut(); if (k < 1) rail.raf = requestAnimationFrame(step); };
    rail.raf = requestAnimationFrame(step);
  }
  A.rail = (ok, done) => {
    if (!rail.box) railBuild();
    const id = ym(st.year, st.monthIndex), same = rail.id === id;
    rail.box.querySelectorAll(".ld").forEach((g) => { const k = g.dataset.l; g.style.opacity = ok[k] ? "1" : "0"; if (same && ok[k] && !rail.ok[k]) fx(g, "fx-pop", 600); });
    rail.box.querySelector(".fl").setAttribute("fill", done || (ok.days && ok.pay) ? "#ffd45e" : "#cfe3ff");
    rail.id = id; rail.ok = Object.assign({}, ok);
    requestAnimationFrame(() => railGo(false));
    return rail.box;
  };

  // --- Accueil : bonjour ou bonsoir, le prénom, et une phrase tirée de l'avancement réel (jamais au hasard).
  let evening = null;
  /** Heure réelle de l'ordinateur : la date de la maquette est fictive, pas le moment de la journée. */
  const isEvening = () => { if (evening !== null) return evening; const t = new Date(performance.timeOrigin + performance.now()).getHours(); return t >= 18 || t < 5; };
  function helloText() {
    const now = new Date(), name = (A.profile().firstName || "").trim(), left = A.toFinish(), ready = A.yearToDeclare();
    const wish = now.getMonth() === 0 && now.getDate() <= 15 ? `${name ? "," : ""} et bonne année` : "";
    let text;
    if (left.length === 1) { const x = left[0], n = closedIn(x.year).filter(Boolean).length; text = n === 11 ? `Plus que ${F.monthName(x.monthIndex)}, et l'année ${x.year} sera complète.` : "Il reste un seul mois à terminer."; }
    else if (left.length) text = `${left.length} mois à terminer, un à la fois.`;
    else text = ready ? "Le plus long est fait." : "Rien à faire pour le moment.";
    return [`${isEvening() ? "Bonsoir" : "Bonjour"}${name ? ` ${name}` : ""}${wish}`, text];
  }
  const homeRender = A.views.home.render;
  A.views.home.render = (main) => {
    homeRender(main);
    const task = main.querySelector(".task"); if (!task) return;
    const [hi, text] = helloText();
    task.classList.toggle("eve", isEvening());
    task.firstElementChild.prepend(h("p", { class: "hello" }, [h("b", { text: hi }), h("span", { text })]));
  };
  const demoBar = document.getElementById("demo-first");
  if (demoBar) { const b = h("button", { type: "button", id: "demo-eve", on: { click: () => { evening = !isEvening(); label(); A.go("home"); A.render(); } } }), label = () => { b.textContent = isEvening() ? "Voir le matin" : "Voir le soir"; }; label(); demoBar.before(b); }

  // --- Défilement et survol : un seul calcul par image, seulement quand quelque chose bouge
  let ticking = false; const root1 = document.documentElement;
  const onScroll = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; const v = A.motion() ? Math.min(1, window.scrollY / 320) : 0; if (root1.style.getPropertyValue("--sc") !== v.toFixed(3)) root1.style.setProperty("--sc", v.toFixed(3)); }); };
  window.addEventListener("scroll", onScroll, { passive: true });
  let lean = 0, leanT = false;
  document.addEventListener("pointermove", (e) => { const t = e.target.closest && e.target.closest(".task, .ptitle, .entry-top"); if (!t || e.pointerType === "touch") return; lean = (e.clientX / window.innerWidth - .5) * 2; if (leanT) return; leanT = true; requestAnimationFrame(() => { leanT = false; if (A.motion()) root1.style.setProperty("--mx", lean.toFixed(2)); }); }, { passive: true });
  document.addEventListener("pointerover", (e) => { const t = e.target.closest && e.target.closest(".sw, .cb, .dt, .train, .halt"); if (!t || (e.relatedTarget && t.contains(e.relatedTarget))) return; fx(t, "fx-touch", t.matches(".sw") ? 2600 : 900); });

  // --- Glissement du repère actif : menu, onglets, semaines, étapes
  const lastPill = {};
  const GROUPS = ".tabs, .seg, .wkv-nav, .mstep, .ycards, .ystrip-m, .bottomtabs";
  A.slide = (root) => {
    const live = A.motion();
    (root || document).querySelectorAll(GROUPS).forEach((g) => {
      const act = g.querySelector('[aria-pressed="true"], [aria-current]'); if (!act || !g.offsetWidth) return;
      const key = (g.className.split(" ")[0]) + "|" + (g.getAttribute("aria-label") || ""), G = g.getBoundingClientRect(), r = act.getBoundingClientRect(), z = A.zoom(), now = { x: (r.left - G.left) / z, y: (r.top - G.top) / z, w: r.width / z, h: r.height / z, t: act.textContent.slice(0, 14), at: performance.now() }, old = lastPill[key];
      lastPill[key] = now;
      if (!live || !old || !old.w || (Math.abs(old.x - now.x) < 3 && Math.abs(old.y - now.y) < 3) || !act.animate) return;
      act.style.transition = "none"; const live2 = getComputedStyle(act), cs = { borderRadius: live2.borderRadius, backgroundColor: live2.backgroundColor, boxShadow: live2.boxShadow }; act.style.transition = "";
      const prev = g.querySelector(":scope > .pill, :scope > li > .pill"); if (prev) prev.remove();
      if (cs.backgroundColor === "rgba(0, 0, 0, 0)") return;
      const pill = h(g.tagName === "OL" ? "li" : "span", { class: "pill", "aria-hidden": "true", role: "presentation" });
      pill.style.cssText = `position:absolute;left:0;top:0;width:${now.w}px;height:${now.h}px;border-radius:${cs.borderRadius};background:${cs.backgroundColor};box-shadow:${cs.boxShadow};pointer-events:none;z-index:-1;margin:0`;
      g.classList.add("is-sliding"); g.appendChild(pill);
      const a = pill.animate([{ transform: `translate(${old.x}px,${old.y}px)`, width: `${old.w}px` }, { transform: `translate(${now.x}px,${now.y}px)`, width: `${now.w}px` }], { duration: 300, easing: "cubic-bezier(.3,.9,.3,1)" });
      const end = () => { pill.remove(); g.classList.remove("is-sliding"); }; a.onfinish = end; a.oncancel = end;
    });
  };
  // --- Une barre ou un montant qui change va de l'ancienne valeur à la nouvelle
  const seenVal = {};
  A.bump = (root, scope) => { root.querySelectorAll(".dp-sum dd, .fig1 b, .eq-p b").forEach((el, i) => { const lab = el.previousElementSibling || el.parentElement.previousElementSibling, k = `${scope}|${lab ? lab.textContent : i}`, v = el.textContent, o = seenVal[k]; seenVal[k] = v; if (o !== undefined && o !== v && A.motion() && el.animate) el.animate([{ transform: "translateY(7px)", opacity: .4 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2,.8,.3,1)" }); }); };
  A.barsBefore = (board) => { const o = {}; board.querySelectorAll("[data-bar]").forEach((b) => { o[b.dataset.bar] = [b.style.top, b.style.height]; }); return o; };
  A.barsAfter = (board, o) => { if (!A.motion()) return; board.querySelectorAll("[data-bar]").forEach((b) => { const p = o[b.dataset.bar]; if (p && (p[0] !== b.style.top || p[1] !== b.style.height) && b.animate) b.animate([{ top: p[0], height: p[1] }, { top: b.style.top, height: b.style.height }], { duration: 260, easing: "cubic-bezier(.2,.8,.3,1)" }); }); };
  const ORDER = { home: 0, month: 1, years: 2, settings: 3 };
  let lastTab = "";
  A.pageDir = (main) => { if (lastTab && lastTab !== st.tab) main.dataset.dir = ORDER[st.tab] > ORDER[lastTab] ? "r" : "l"; else delete main.dataset.dir; lastTab = st.tab; };

  // ---------------------------------------------------------------- Titre de la fenêtre et position du clavier
  const TITLES = { home: "Accueil", years: "Années", settings: "Paramètres" };
  const base = A.render; let lastStep = "";
  A.render = function render() {
    const main = document.getElementById("main"), had = main.contains(document.activeElement) && document.activeElement !== document.body;
    ghost(main); base(); A.pageDir(main); pageFx(main);
    A.slide(); A.bump(main, `${st.tab}|${st.year}-${st.monthIndex}`);
    document.title = `${st.tab === "month" ? `${F.cap(F.monthName(st.monthIndex))} ${st.year}, saisie` : TITLES[st.tab] || "Accueil"} – AB’assmat`;
    const here = `${st.tab} ${st.step}`; if (st.tab === "month" && lastStep !== here) window.scrollTo(0, 0); lastStep = here;
    if (had && document.activeElement === document.body && !R.isSheetOpen()) { const t = main.querySelector("h2, h1:not(.sr)") || main.querySelector("h1"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  };
})();
