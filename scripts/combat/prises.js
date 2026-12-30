// Prises de vue en jeu (outil de travail) : image par image, caméra libre, planches écrites dans captures/
export async function monter() {
  for (let i = 0; i < 160 && !window.__ile?.game?.buffle?.cerveau; i++) { if (window.__ile?.game) __ile.game.skipSave = true; await new Promise((r) => setTimeout(r, 250)); }
  const g = __ile.game; g.skipSave = true;
  const { ORIGIN } = await import('/src/core/globals.js');
  const b = g.buffle;
  const nav = await import('/src/world/navigation.js');
  const attendre = async (f) => { for (let i = 0; i < 200 && !f(); i++) { g.skipSave = true; await new Promise((r) => setTimeout(r, 250)); } };
  await attendre(() => Number.isFinite(g.player.pos.y) && nav.solCharge(g.player.pos.x, g.player.pos.z) && !g.titre?.actif);
  __ile.tp(b.x + 2, b.z + 13);
  await attendre(() => nav.solCharge(b.x, b.z) && Number.isFinite(b.y));
  __ile.tp(b.x + 2, b.z + 13);
  await new Promise((r) => setTimeout(r, __ile.choisir ? 300 : 3500));
  g.skipSave = true;
  g.renderer.setAnimationLoop(null); g.clock.getDelta = () => 1 / 60;
  // le film ne lit ni la manette ni le clavier : quelqu'un joue peut-être dans un autre onglet
  if (g.pad) { g.pad.poll = () => {}; for (const k of ['guard', 'jumpHeld', 'run']) try { g.pad[k] = false; } catch {} }
  g.input.axes = () => ({ x: 0, y: 0 }); g.input.moveVector = (f, out) => out.set(0, 0, 0);
  const p = g.pipeline, o = p.render.bind(p);
  const B = (window.B = { L: [], l: 460, h: 420, cam: null, g, b });
  p.render = (...a) => {
    if (!B.voir) return;
    const c = g.camera;
    if (B.cam) { const [x, y, z, tx, ty, tz] = B.cam(); c.position.set(x - ORIGIN.x, y - ORIGIN.y, z - ORIGIN.z); c.up.set(0, 1, 0); c.lookAt(tx - ORIGIN.x, ty - ORIGIN.y, tz - ORIGIN.z); c.updateMatrixWorld(true); }
    o(...a);
    const s = p.renderer.domElement, q = document.createElement('canvas'); q.width = B.l; q.height = B.h;
    const r = Math.max(B.l / s.width, B.h / s.height);
    q.getContext('2d').drawImage(s, (B.l - s.width * r) / 2, (B.h - s.height * r) / 2, s.width * r, s.height * r);
    B.img = q;
  };
  B.pas = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); B.voir = false; g.frame(); } };
  B.photo = (t = '', f) => { f?.(); B.voir = true; g.frame(); B.L.push([t, B.img]); B.voir = false; };
  B.planche = async (nom, col = 4) => {
    const n = B.L.length, c = document.createElement('canvas'); c.width = B.l * Math.min(col, n); c.height = B.h * Math.ceil(n / col);
    const x = c.getContext('2d'); x.font = '16px sans-serif';
    B.L.forEach(([t, q], i) => { const X = (i % col) * B.l, Y = Math.floor(i / col) * B.h; x.drawImage(q, X, Y); x.fillStyle = '#000a'; x.fillRect(X, Y, 9 * t.length + 10, 22); x.fillStyle = '#fff'; x.fillText(t, X + 5, Y + 16); });
    B.L = []; const r = await fetch('/__capture?name=' + nom, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) }); return r.status;
  };
  // caméra au large d'un point : angle az autour, distance, hauteurs
  B.autour = (f, az, dist, haut, cible) => () => { const q = f(); return [q.x + Math.sin(az) * dist, q.y + haut, q.z + Math.cos(az) * dist, q.x, q.y + cible, q.z]; };
  return B;
}
// les figures du joueur, seul : quatre esquives
export async function figures(n = 7, seules = null, fichier = 'zz-figures') {
  const B = window.B || (await monter());
  const { g } = B, P = g.player, K = g.input.keys, m = P.motor;
  const maj = g.majBuffle; g.majBuffle = () => {};
  const log = [];
  B.pas(20);
  for (const [nom, dir, fig, dur] of [['fleche', 1, 0, 0.8], ['balayage', 1, 1, 0.8], ['ouragan', 1, 2, 0.8], ['nuage', 0, 0, 1], ['flic-flac', 0, 1, 1], ['croissant', 0, 2, 1], ['vent', 1, 3, 0.9], ['arc', 1, 4, 0.9], ['vent-gauche', -1, 3, 0.9], ['arc-gauche', -1, 4, 0.9]].filter((f) => !seules || seules.includes(f[0]))) {
    K.add('KeyX'); B.pas(25);
    m.figCote = m.figDos = fig - 1;
    // l'intention directement au moteur : le cap ne change pas
    const c0 = P.pos.clone(), cap = P.facing;
    const I0 = g.input.consumeTap.bind(g.input); let saut = true;
    const pousse = dir ? cap + (dir * Math.PI) / 2 : cap + Math.PI;
    const f0 = P.free?.bind(P);
    B.cam = B.autour(() => P.pos, cap + (dir ? 0.35 : 1.35), 3.6, 1.1, 0.75);
    const step = P.update.bind(P);
    P.update = (dt, I, ...r) => { if (I) { I.move.set(saut ? Math.sin(pousse) : 0, 0, saut ? Math.cos(pousse) : 0); I.guard = true; I.jump = saut; I.menace = fig > 2 ? fig - 2 : 0; saut = false; } return step(dt, I, ...r); };
    let t = 0;
    for (let k = 0; k < n; k++) { const but = ((k + 0.5) / n) * dur; while (t + 1 / 60 < but) { B.pas(1); t += 1 / 60; } B.photo(`${nom} ${m.state} ${P.loco.t?.toFixed(2)}`); t += 1 / 60; }
    P.update = step; K.delete('KeyX');
    log.push([nom, m.state, P.pos.distanceTo(c0).toFixed(2), m.figure]);
    B.pas(30);
  }
  g.majBuffle = maj;
  return [log, await B.planche(fichier, n)];
}

// un coup du buffle, le joueur immobile à d mètres ; instants photographiés, caméra de côté. esq : instant d'une esquive de côté
export async function coups(liste, nom, col = 4) {
  const B = window.B || (await monter());
  const { g, b } = B, P = g.player, C = b.cerveau, m = P.motor;
  const log = [];
  for (const [geste, d, ts, o = {}] of liste) {
    g.vie.v.pv = 10;
    b.revenir(); C.etat = 'combat'; C.repit = 99; C.phase = o.phase || 1;
    const X = b.x, Z = b.z, a = o.a ?? 0.6;
    __ile.tp(X + Math.sin(a) * d, Z + Math.cos(a) * d);
    m.projete = 0;
    B.pas(40, () => { C.repit = 99; C.geste = null; C.etat = 'combat'; b.tirs?.vider?.(); });
    const f0 = g.locoFx.buffle, ev = []; g.locoFx.buffle = function (e) { ev.push(e.type); return f0.call(this, e); };
    const suivre = C.suivre; C.suivre = () => false;
    P.faceTowards(b.x, b.z);
    C.lancer(geste, []);
    const mx = () => ({ x: (b.x + P.pos.x) / 2, y: b.y, z: (b.z + P.pos.z) / 2 });
    const lui = () => ({ x: b.x, y: b.y + (b.foulee?.saut || 0) * 0.55, z: b.z });
    B.cam = o.suit ? null : o.lui ? B.autour(lui, a + (o.az ?? 1.35), o.dist ?? 7.5, o.haut ?? 1.9, o.cible ?? 1.6) : B.autour(mx, a + (o.az ?? 1.35), o.dist ?? Math.max(7.5, d * 1.05), o.haut ?? 1.9, o.cible ?? 1.4);
    const step = P.update.bind(P);
    let t = 0, saut = o.esq !== undefined;
    P.update = (dt, I, ...r) => { if (I && o.esq !== undefined) { P.faceTowards(b.x, b.z); const c = Math.atan2(b.x - P.pos.x, b.z - P.pos.z) + (o.arriere ? Math.PI : Math.PI / 2); I.guard = true; if (t >= o.esq && saut) { I.move.set(Math.sin(c), 0, Math.cos(c)); I.jump = true; saut = false; } } return step(dt, I, ...r); };
    if (o.esq !== undefined) B.pas(0);
    for (const q of ts) { while (t + 1 / 60 < q) { B.pas(1, () => { if (!C.geste) C.repit = 99; }); t += 1 / 60; } B.photo(`${geste} ${q}`, () => { if (!C.geste) C.repit = 99; }); t += 1 / 60; }
    P.update = step; C.suivre = suivre; g.locoFx.buffle = f0;
    log.push([geste, [...new Set(ev)].join(' '), 'pv ' + g.vie.v.pv]);
  }
  C.repit = 99;
  return [log, await B.planche(nom, col)];
}
// coups d'épée reçus par le buffle : [nom, coup (1 à 5), sens latéral (±1), instants (s), { phase, pv, geste }]
export async function plaies(liste, nom, col = 6) {
  const B = window.B || (await monter());
  const { g, b } = B, P = g.player, C = b.cerveau, log = [];
  for (const [titre, coup, s, ts, o = {}] of liste) {
    g.vie.v.pv = 10;
    b.revenir(); C.etat = 'combat'; C.repit = 99; C.phase = o.phase || 1; C.pv = o.pv ?? 36; C.rue = false;
    __ile.tp(b.x + Math.sin(b.cap) * 2, b.z + Math.cos(b.cap) * 2);
    P.motor.projete = 0;
    const calme = () => { if (C.etat === 'combat') { C.repit = 99; } C.suivre = () => false; };
    B.pas(o.attend ?? 45, calme);
    for (let i = 0; i < 400 && !(C.etat === 'combat' && !C.lance); i++) { C.repit = 99; B.pas(1, calme); if (i % 20 === 19) { __ile.tp(b.x + Math.sin(b.cap) * 2, b.z + Math.cos(b.cap) * 2); } }
    C.delais.flechit = 0;
    P.faceTowards(b.x, b.z);
    if (o.posture) C.posture = 0.5;
    const mx = () => ({ x: b.x, y: b.y, z: b.z });
    B.cam = B.autour(mx, b.cap + (o.az ?? 0.75), o.dist ?? 5.6, o.haut ?? 1.9, o.cible ?? 1.45);
    B.photo(`${titre} avant`, calme);
    const l = [Math.cos(b.cap) * s, -Math.sin(b.cap) * s];
    b.recevoir({ coup, point: [b.x + Math.sin(b.cap) * 0.6, b.y + 1.6, b.z + Math.cos(b.cap) * 0.6], sens: l });
    let t = 0;
    for (const q of ts) { while (t + 1 / 60 < q) { B.pas(1, calme); t += 1 / 60; } B.photo(`${titre} ${q}`, calme); t += 1 / 60; }
    log.push([titre, C.geste?.nom || C.etat, C.pv]);
    delete C.suivre;
  }
  return [log, await B.planche(nom, col)];
}
// le verrouillage, caméra du jeu : le joueur en garde tourne autour du buffle qui se bat vraiment ; mesure l'écart de cap et la place du buffle à l'image
export async function verrou(nom, n = 15, s = 0.4, o = {}) {
  const B = window.B || (await monter());
  const { g, b } = B, P = g.player, C = b.cerveau;
  const { ORIGIN } = await import('/src/core/globals.js');
  B.cam = null; b.revenir(); C.etat = 'combat'; C.repit = 0.3; C.rue = false;
  __ile.tp(b.x + Math.sin(b.cap) * 4, b.z + Math.cos(b.cap) * 4);
  P.facing = 2; P.motor.projete = 0;
  const step = P.update.bind(P); let t = 0; const L = [];
  P.update = (dt, I, ...r) => {
    g.vie.v.pv = 10;
    if (I) { const f = g.rig.forward; I.guard = !o.libre; const k = Math.floor(t / 1.6) % 2 ? 1 : -1; I.move.set(-f.y * k, 0, f.x * k); if (o.fuite) I.move.set(Math.sin(P.facing), 0, Math.cos(P.facing)), I.guard = false, I.sprint = true; if (!o.fuite && t % 1.3 < dt) I.jump = true; }
    return step(dt, I, ...r);
  };
  const V = g.camera.position.clone();
  for (let i = 0; i < n; i++) {
    B.pas(Math.round(s * 60) - 1, () => { t += 1 / 60; V.set(b.x - ORIGIN.x, b.y + 1.4 - ORIGIN.y, b.z - ORIGIN.z).project(g.camera); const e = Math.atan2(b.x - P.pos.x, b.z - P.pos.z) - P.facing; L.push([Math.abs(Math.atan2(Math.sin(e), Math.cos(e))), V.z < 1 ? Math.abs(V.x) : 9, P.loco.state]); });
    B.photo(`${P.loco.state} ${C.geste?.nom || C.etat}`); t += 1 / 60;
  }
  P.update = step; C.repit = 99;
  const G = L.slice(40).filter((x) => x[2] === 'GUARD' || x[2] === 'DODGE'), q = (k, p) => { const a = G.map((x) => x[k]).sort((x, y) => x - y); return +(a[Math.floor(a.length * p)] ?? -1).toFixed(2); };
  return [{ cap: [q(0, 0.5), q(0, 0.95)], x: [q(1, 0.5), q(1, 0.95)], n: G.length }, await B.planche(nom, 5)];
}
// tes coups d'épée qui portent, caméra du jeu, buffle immobile ; rend pour chacun l'arrêt, la secousse et le champ. o.cam : caméra de côté
export async function epee(nom, n = 130, o = {}) {
  const B = window.B || (await monter());
  const { g, b } = B, P = g.player, C = b.cerveau, chocs = [];
  g.combat.cibles.add(b.cible);
  b.revenir(); C.etat = 'combat'; C.geste = null; C.phase = o.phase || 1; C.pv = 36; P.motor.projete = 0;
  C.deplacer = () => {}; C.suivre = () => false;
  const calme = () => { C.repit = 99; g.vie.v.pv = 10; };
  __ile.tp(b.x + Math.sin(b.cap) * 1.8, b.z + Math.cos(b.cap) * 1.8);
  P.faceTowards(b.x, b.z);
  B.cam = o.cote ? B.autour(() => ({ x: (b.x + P.pos.x) / 2, y: b.y, z: (b.z + P.pos.z) / 2 }), b.cap + 1.35, 5, 1.8, 1.3) : null;
  const step = P.update.bind(P), f0 = g.locoFx.touche;
  let att = false, garde = true, t = 0, touche = -99;
  P.update = (dt, I, ...r) => { if (att) P._attaque = true; if (I && garde) I.guard = true; return step(dt, I, ...r); };
  B.pas(60, calme);
  garde = false; att = true;
  g.locoFx.touche = function (p, c, r) { const x = f0.call(this, p, c, r); touche = t; chocs.push({ coup: c, t: +(t / 60).toFixed(2), r, gelLui: +b.gel.toFixed(3), gelMoi: +P.motor.gel.toFixed(3), secousse: +g.rig.shakeAmp.toFixed(3), champ: +g.rig.coupAmp.toFixed(1), duel: g.combat.duel }); return x; };
  for (; t < n; t++) { calme(); const q = t - touche; if (t % 12 === 0 || q === 1 || q === 4 || q === 9) B.photo(`${P.motor.coup} ${(t / 60).toFixed(2)}${q === 1 ? ' CHOC' : ''}`); else B.pas(1); }
  g.locoFx.touche = f0; P.update = step; delete C.deplacer; delete C.suivre;
  return [chocs, await B.planche(nom, 5)];
}
// une botte sur le buffle immobile, caméra du jeu ou de côté. type : 'passe' (roulade vers lui), 'appui' (garde et saut vers lui), 'cote' ou
// 'dos' (esquive) ; l'attaque est appuyée à o.att (s), puis répétée. Un cliché toutes les o.pas images.
export async function botte(nom, type, n = 90, o = {}) {
  const B = window.B || (await monter());
  const { g, b } = B, P = g.player, C = b.cerveau, m = P.motor, log = [];
  g.combat.cibles.add(b.cible);
  b.revenir(); C.etat = 'combat'; C.geste = null; C.phase = 1; C.pv = 36; m.projete = 0; m.passeT = 9;
  if (!o.libre) { C.deplacer = () => {}; C.suivre = () => false; }
  const calme = () => { if (!o.libre) C.repit = 99; g.vie.v.pv = 10; };
  const d = o.d ?? 2.2;
  __ile.tp(b.x + Math.sin(b.cap) * d, b.z + Math.cos(b.cap) * d);
  P.faceTowards(b.x, b.z);
  const c0 = b.cap, X = b.x, Z = b.z, Y = b.y;
  B.cam = o.cote ? B.autour(() => ({ x: X, y: Y, z: Z }), c0 + (o.az ?? 1.5), o.dist ?? 6, 1.5, 1.05) : null;
  const step = P.update.bind(P);
  let t = -40, parti = false;
  P.update = (dt, I, ...r) => {
    if (I) {
      I.guard = type !== 'passe' || t < 0;
      if (t >= 0 && !parti) {
        parti = true;
        const v = Math.atan2(b.x - P.pos.x, b.z - P.pos.z) + (type === 'cote' ? Math.PI / 2 : type === 'dos' ? Math.PI : 0);
        I.move.set(Math.sin(v), 0, Math.cos(v));
        if (type === 'passe') I.roll = true; else I.jump = true;
      } else if (t >= 0) I.move.set(0, 0, 0);
    }
    if (o.att !== undefined && t / 60 >= o.att) P._attaque = true;
    return step(dt, I, ...r);
  };
  const f0 = g.locoFx.touche;
  g.locoFx.touche = function (p, c, r) { log.push([(t / 60).toFixed(2), 'coup ' + c, r]); return f0.call(this, p, c, r); };
  for (; t < 0; t++) B.pas(1, calme);
  const pas = o.pas ?? 6;
  let e = '';
  for (; t < n; t++) { calme(); if (t % pas === 0) B.photo(`${m.state}${m.coup || ''} ${(t / 60).toFixed(2)}`); else B.pas(1); if (m.state !== e) log.push([(t / 60).toFixed(2), (e = m.state), +Math.hypot(b.x - m.x, b.z - m.z).toFixed(2)]); }
  g.locoFx.touche = f0; P.update = step; delete C.deplacer; delete C.suivre; B.cam = null;
  return [log, await B.planche(nom, o.col ?? 5)];
}
// le gros plan au ralenti, sur le coup demandé (4 : l'ample ; 5 : le saut ; 6 : la remontée), joué par la vraie boucle du jeu
export async function portrait(nom, coup = 4, o = {}) {
  const B = window.B || (await monter());
  const { g, b } = B, P = g.player, C = b.cerveau, m = P.motor, Q = g.portrait, log = [];
  g.combat.cibles.add(b.cible);
  b.revenir(); C.etat = 'combat'; C.geste = null; C.phase = 1; C.pv = 36; m.projete = 0; m.passeT = 9;
  C.deplacer = () => {}; C.suivre = () => false;
  const calme = () => { C.repit = 99; g.vie.v.pv = 10; };
  __ile.tp(b.x + Math.sin(b.cap) * 1.7, b.z + Math.cos(b.cap) * 1.7);
  P.faceTowards(b.x, b.z); B.cam = null;
  const step = P.update.bind(P);
  let garde = true, att = false, tech = false;
  P.update = (dt, I, ...r) => { if (I && garde) I.guard = true; if (att) P._attaque = true; if (tech) { P._technique = true; tech = false; } return step(dt, I, ...r); };
  B.pas(40, calme);
  garde = false; att = true;
  const rang = () => (m.state === 'SLASH' ? m.coup : 0);
  const pret = () => { Q.duel = 99; Q.depuis = 99; Q.portes = 9; };
  for (let i = 0; i < 400 && !Q.actif; i++) { calme(); if (coup === 4 && rang() === 4) pret(); if (coup === 6) { if (rang() === 2) tech = true; pret(); } if (coup === 5) { if (rang() === 3) tech = true; if (rang() !== 4) pret(); } B.pas(1); }
  let ecran = 0;
  for (let i = 0; i < (o.n ?? 90); i++) { calme(); if (i % (o.pas ?? 6) === 0) B.photo(`${m.state}${m.coup || ''} ${ecran.toFixed(2)} ${Q.actif ? 'x' + Q.k.toFixed(2) : ''}`); else B.pas(1); ecran += 1 / 60; if (i === 0) log.push([m.state, m.coup, Q.k, Q.cote, Q.angle]); }
  P.update = step; delete C.deplacer; delete C.suivre;
  return [log, await B.planche(nom, o.col ?? 5)];
}
// une suite jouée comme à la manette, caméra du jeu : appuis [[s, 'c' | 't']…] ; une image toutes les `pas` images, à partir de `de` s
export async function suite(nom, appuis, { n = 20, pas = 4, de = 0, d = 1.8, col = 5, cam = null, az = 1.3, dist = 5 } = {}) {
  const B = window.B || (await monter());
  const { g, b } = B, P = g.player, C0 = () => b.cerveau, m = P.motor;
  __ile.choisir?.(2);
  g.combat.cibles.add(b.cible);
  b.revenir(); const C = C0(); C.etat = 'combat'; C.geste = null; m.projete = 0; m.passeT = 9;
  C.deplacer = () => {}; C.suivre = () => false;
  g.portrait.duel = 0;
  const calme = () => { C.repit = 99; g.vie.v.pv = g.vie.max ?? 10; if (C.pv < 30) C.pv = 60; };
  __ile.tp(b.x + Math.sin(b.cap) * d, b.z + Math.cos(b.cap) * d);
  P.faceTowards(b.x, b.z);
  const c0 = { x: b.x, z: b.z };
  B.cam = cam === 'cote' ? B.autour(() => ({ x: (P.pos.x + b.x) / 2, y: 0, z: (P.pos.z + b.z) / 2 }), b.cap + az, dist, 1.2, 1.0) : null;
  const step = P.update.bind(P);
  let garde = true, reste = [];
  let t = 0;
  P.update = (dt, I, ...r) => { if (I && garde) I.guard = true; while (reste.length && t >= reste[0][0]) { if (reste.shift()[1] === 'c') P._attaque = true; else P._technique = true; } return step(dt, I, ...r); };
  B.pas(45, calme);
  garde = false; reste = [...appuis];
  const log = [];
  const total = Math.round(de * 60) + n * pas;
  for (let i = 0; i < total; i++) {
    calme();
    if (i >= de * 60 && (i - Math.round(de * 60)) % pas === 0) B.photo(`${t.toFixed(2)} ${m.state}${m.coup || ''}${m.gel > 0.001 ? ' GEL' : ''}`); else B.pas(1);
    t += 1 / 60;
    if (log.at(-1) !== m.state + m.coup) log.push(m.state + m.coup);
  }
  P.update = step; delete C.deplacer; delete C.suivre;
  return [log.join(' '), await B.planche(nom, col)];
}
// un combo composé du buffle (gestes.js, COMBOS), joué en entier : le joueur esquive ou, sans esquive, reste intouchable à sa portée
export async function combo(nom, titre, { pas = 6, n = 24, col = 6, phase = 1, d = 2.6 } = {}) {
  const B = window.B || (await monter());
  const { COMBOS } = await import('/src/entities/buffle/gestes.js');
  const { g, b } = B, P = g.player, L = [];
  __ile.choisir?.(1); __ile.recommencer?.();
  const C = b.cerveau, c = COMBOS.find((q) => q.nom === titre);
  C.etat = 'combat'; C.phase = phase; C.repit = 99;
  __ile.tp(b.x + Math.sin(b.cap) * d, b.z + Math.cos(b.cap) * d); P.faceTowards(b.x, b.z);
  const vie = g.touchable, pro = P.projeter; P.projeter = () => false;
  B.cam = null; B.pas(20, () => { C.repit = 99; });
  C.combo = { liste: c.coups, i: 0 }; C.lancer(c.coups[0], []);
  let t = 0, dernier = '';
  for (let i = 0; i < n * pas; i++) {
    C.souffle = 100;
    const G = C.geste;
    if (G?.nom !== dernier) { L.push(`${t.toFixed(2)} ${G?.nom ?? '-'}`); dernier = G?.nom; }
    const fer = G?.actif && G.t >= G.actif[0] && G.t <= G.actif[1];
    if (i % pas === 0) B.photo(`${t.toFixed(2)} ${G?.nom ?? C.etat}${fer ? ' FER' : ''}`); else B.pas(1);
    t += 1 / 60;
  }
  P.projeter = pro;
  return [L.join(' · '), await B.planche(nom, col)];
}
// un exploit joué en vrai : 'course' (il plante sa hache, esquive, △), 'toupie' (il la lance, △), 'final' (le dernier coup)
export async function exploit(nom, lequel, { n = 24, pas = 5, col = 6, d = 2.7, avant = 3, cam = false } = {}) {
  const B = window.B || (await monter());
  __ile.choisir?.(1); __ile.recommencer?.();
  const { g, b } = B, P = g.player, C = b.cerveau, m = P.motor, L = [];
  C.etat = 'combat'; C.repit = 99;
  const D = lequel === 'toupie' ? 8 : lequel === 'final' ? 1.5 : lequel === 'fracas' ? 2.3 : d;
  __ile.tp(b.x + Math.sin(b.cap) * D, b.z + Math.cos(b.cap) * D); P.faceTowards(b.x, b.z);
  B.cam = cam ? B.autour(() => ({ x: (b.x + P.pos.x) / 2, y: b.y, z: (b.z + P.pos.z) / 2 }), b.cap + Math.PI / 2, 6.5, 1.8, 1.3) : null;
  B.pas(25, () => { C.repit = 99; });
  const I0 = g.buildIntent;
  let saute = false, garde = false;
  g.buildIntent = () => { const I = I0(); I.guard = garde; if (saute) { const q = m.heading + Math.PI / 2; I.move.set(Math.sin(q), 0, Math.cos(q)); I.jump = true; saute = false; } return I; };
  let part = false, i = 0;
  if (lequel === 'final') { C.phase = 2; C.pv = 1; P.attaquer(); }
  else C.lancer(lequel === 'course' ? 'fend' : lequel === 'fracas' ? 'empoigne' : 'lance', []);
  let vieux = m.state;
  const note = () => { if (m.state !== vieux) L.push(`${(i / 60).toFixed(2)} ${(vieux = m.state)}`); };
  for (; i < 600 && m.state !== 'EXPLOIT' && m.state !== 'PRIS'; i++) {
    const G = C.geste, q = g.verrou.proie;
    if (lequel === 'course') { garde = true; if (!part && G?.actif && G.actif[0] - G.t < 0.12) { saute = part = true; } }
    if (q.pont || q.hache) P.technique();
    B.pas(1); note();
    if (lequel !== 'final' && !G) break;
  }
  L.push(`pv ${C.pv}`);
  const t0 = i;
  for (let k = 0; k < n * pas; k++, i++) { if (k % pas === 0) B.photo(`${((i - t0) / 60).toFixed(2)} ${m.state} ${m.t.toFixed(2)} ${C.geste?.nom ?? C.etat}`); else B.pas(1); note(); }
  g.buildIntent = I0;
  L.push(`pv ${C.pv} vie ${g.vie?.pv ?? ''} ${C.etat}`);
  return [L.join(' · '), await B.planche(nom, col)];
}

/** Il encaisse debout : un coup moyen (nom) sans se défendre, puis il marche, blessé. pv : demi-cœurs avant le coup. */
export async function blesse(nom, coup = 'fauche', { d = 2.4, n = 24, pas = 5, col = 6, pv = 6, l = 3.4 } = {}) {
  const B = window.B || (await monter());
  __ile.choisir?.(1); __ile.recommencer?.();
  const { g, b } = B, P = g.player, C = b.cerveau, m = P.motor, L = [];
  C.etat = 'combat'; C.repit = 99; g.vie.v.pv = pv;
  __ile.tp(b.x + Math.sin(b.cap) * d, b.z + Math.cos(b.cap) * d); P.faceTowards(b.x, b.z);
  B.cam = B.autour(() => P.pos, b.cap + Math.PI * 0.62, l, 1.3, 0.75);
  B.pas(25, () => { C.repit = 99; });
  C.lancer(coup, []);
  let i = 0;
  for (; i < 200 && m.state !== 'TOUCHE' && m.state !== 'TRIP'; i++) B.pas(1);
  L.push(m.state);
  C.etat = 'combat'; C.geste = null; C.repit = 99;
  const I0 = g.buildIntent;
  let marche = false;
  g.buildIntent = () => { const I = I0(); I.guard = false; if (marche) { const q = b.cap + 1.9; I.move.set(Math.sin(q), 0, Math.cos(q)); I.walk = true; } return I; };
  for (let k = 0; k < n * pas; k++) { marche = k > n * pas * 0.6; C.repit = 99; if (k % pas === 0) B.photo(`${(k / 60).toFixed(2)} ${m.state} mal ${(g.character.malW || 0).toFixed(2)}`); else B.pas(1); }
  g.buildIntent = I0;
  return [L.join(' '), await B.planche(nom, col)];
}

/** Ses yeux, de près, au repos puis quand il arme. */
export async function yeux(nom, { n = 12, pas = 6, col = 6, l = 2.2, phase = 1, jeu = false } = {}) {
  const B = window.B || (await monter());
  __ile.choisir?.(1); __ile.recommencer?.();
  const { g, b } = B, P = g.player, C = b.cerveau;
  C.etat = 'combat'; C.repit = 99; C.phase = phase;
  __ile.tp(b.x + Math.sin(b.cap) * 5, b.z + Math.cos(b.cap) * 5); P.faceTowards(b.x, b.z);
  const o = [0, 0, 0];
  B.cam = B.autour(() => { b.oeil(0, o); return { x: o[0], y: o[1] - 0.5, z: o[2] }; }, b.cap + 0.5, l, 0.5, 0.45);
  if (jeu) B.cam = null;
  B.pas(40, () => { C.repit = 99; });
  C.lancer('fauche', []);
  for (let k = 0; k < n * pas; k++) { if (k % pas === 0) B.photo(`${(k / 60).toFixed(2)} ardeur ${(g.effetsBuffle.ardeur || 0).toFixed(2)}`); else B.pas(1); }
  return await B.planche(nom, col);
}
