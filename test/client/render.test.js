import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from '../../public/js/render.js';

const LOCAL = { flipped: false, everFlipped: false, v1: null, v2: null, finderPicking: false, customWord: false, kickConfirm: null };
const UI = { claimSheet: false, presenceSheet: false, muted: false };

const NAMES = { a: 'Alice', b: 'Bob', c: 'Carol', d: 'Dan', e: 'Eve', f: 'Fred' };

/**
 * Enveloppe minimale. Alice (a) est hôte par défaut.
 * @param {{ me?: string, online?: string[], phase?: string, host?: string, ids?: string[], actions?: string[], hostChange?: any, master?: string|null, result?: any, minPlayers?: number, role?: string|null, word?: string|null, finder?: string|null, candidates?: any, tallies?: any, traitorOptional?: boolean, names?: Record<string, string>, ballot?: any, hasVoted?: boolean }} [o]
 */
function envelope(o = {}) {
    const ids = o.ids ?? ['a', 'b', 'c'];
    const host = o.host ?? 'a';
    const names = { ...NAMES, ...(o.names ?? {}) };
    const players = ids.map((id) => ({ id, name: names[id], isHost: id === host, hasVoted: false, hasSeen: true }));
    const me = players.find((p) => p.id === (o.me ?? 'b'));
    const master = o.master ? { id: o.master, name: names[o.master] } : null;
    const finder = o.finder ? { id: o.finder, name: names[o.finder] } : null;
    return {
        view: {
            version: 1, phase: o.phase ?? 'lobby', me: { ...me, role: o.role ?? null, ballot: o.ballot ?? null, hasVoted: o.hasVoted ?? false }, players, word: o.word ?? null, master, finder,
            timer: null, candidates: o.candidates ?? null, tallies: o.tallies ?? null, result: o.result ?? null, hostChange: o.hostChange ?? null, actions: o.actions ?? []
        },
        online: o.online ?? ids,
        serverTime: 0,
        minPlayers: o.minPlayers ?? 2,
        traitorOptional: o.traitorOptional ?? false,
        shareUrl: 'https://insider.m85.fr'
    };
}

const out = (env, ui = UI, local = LOCAL) => render(env, local, ui);

/* Lot 2 · reprise de l'hôte */

test('2a salon, hôte hors ligne : alerte, CTA jaune de reprise, plus de bouton d\'attente, badge Hôte vacant', () => {
    const r = out(envelope({ online: ['b', 'c'], actions: ['claimHost'] }));
    assert.match(r.dock, /class="cue" role="alert"[\s\S]*La table est bloquée[\s\S]*Alice est hors ligne\. Tu peux devenir hôte à sa place\./);
    assert.doesNotMatch(r.content, /msg-alert/, 'l\'alerte n\'est pas répétée en haut');
    assert.match(r.content, /chip-host vacant/);
    assert.match(r.dock, /btn btn-accent" data-ui="claim-ask"/);
    assert.doesNotMatch(r.dock, /En attente/);
    assert.doesNotMatch(r.content, /data-cmd|data-ui="claim/, 'jamais de bouton dans un message');
});

test('2b feuille de confirmation : ouverte par claim-ask, valide par claimHost', () => {
    const r = out(envelope({ online: ['b', 'c'], actions: ['claimHost'] }), { ...UI, claimSheet: true });
    assert.match(r.sheet, /role="dialog"/);
    assert.match(r.sheet, /Tu deviens l&#39;hôte/);
    assert.match(r.sheet, /Alice reste à table et redevient simple joueur à son retour/);
    assert.match(r.sheet, /data-cmd="claimHost"/);
    assert.match(r.sheet, /data-ui="claim-cancel"/);
});

test('2b la feuille ne s\'affiche pas si la reprise n\'est plus possible', () => {
    const r = out(envelope({ online: ['a', 'b', 'c'] }), { ...UI, claimSheet: true });
    assert.equal(r.sheet, '');
});

test('2c nouvel hôte : confirmation jaune, moi en premier, ancien hôte hors ligne en fin de liste', () => {
    const r = out(envelope({ me: 'b', host: 'b', online: ['b', 'c'], hostChange: { from: 'a', to: 'b', at: 1 }, actions: ['startRound', 'reset'] }));
    assert.match(r.content, /class="msg-ok"/);
    assert.match(r.content, /Tu es l&#39;hôte/);
    const order = [...r.content.matchAll(/class="row-name">([^<]+)</g)].map((m) => m[1]);
    assert.deepEqual(order, ['Bob', 'Carol', 'Alice']);
    assert.match(r.dock, /data-cmd="startRound"/);
});

test('2d autres joueurs : info sur le nouvel hôte, attente qui le nomme', () => {
    const r = out(envelope({ me: 'c', host: 'b', online: ['b', 'c'], hostChange: { from: 'a', to: 'b', at: 1 } }));
    assert.match(r.content, /class="msg-info"/);
    assert.match(r.content, /Bob a repris la main\.<\/strong> Alice s&#39;est déconnecté, il reste à table\./);
    assert.match(r.dock, /On attend Bob[\s\S]*pour lancer la partie/);
});

test('2e retour de l\'ancien hôte : info dédiée, aucune reprise proposée', () => {
    const r = out(envelope({ me: 'a', host: 'b', online: ['a', 'b', 'c'], hostChange: { from: 'a', to: 'b', at: 1 } }));
    assert.match(r.content, /Bob est hôte depuis ton départ\.<\/strong> Tu restes à table comme joueur\./);
    assert.doesNotMatch(r.dock, /claim/);
});

test('2f résultat, hôte hors ligne : alerte et reprise dans le socle', () => {
    const result = { outcome: 'commonsWin', reason: 'vote2', insiderId: 'c', centerCard: null, tallies: null, pointed: 'c' };
    const r = out(envelope({ phase: 'ended', online: ['b', 'c'], actions: ['claimHost'], result }));
    assert.doesNotMatch(r.content, /msg-alert/);
    assert.match(r.dock, /Alice est hors ligne\. Tu peux devenir hôte à sa place\./);
    assert.match(r.dock, /data-ui="claim-ask"/);
});

test('2f le Maître présent garde l\'action : pas de reprise dans le socle au mot', () => {
    const r = out(envelope({ phase: 'word', online: ['b', 'c'], actions: ['claimHost'], master: 'c' }));
    assert.match(r.content, /Le Maître peut lancer le chrono\./);
    assert.doesNotMatch(r.dock, /claim-ask/);
});

test('2f l\'action propre du joueur reste prioritaire sur la reprise (vote)', () => {
    const r = out(envelope({ phase: 'vote1', online: ['b', 'c'], actions: ['claimHost', 'vote1'] }));
    assert.match(r.content, /msg-alert compact/);
    assert.doesNotMatch(r.dock, /claim-ask/);
});

test('hôte en ligne : ni alerte ni reprise', () => {
    const r = out(envelope({ online: ['a', 'b', 'c'] }));
    assert.doesNotMatch(r.content + r.dock, /msg-alert|claim/);
});

test('résultat : l\'attente nomme l\'hôte', () => {
    const result = { outcome: 'commonsWin', reason: 'vote2', insiderId: 'c', centerCard: null, tallies: null, pointed: 'c' };
    const r = out(envelope({ phase: 'ended', result }));
    assert.match(r.dock, /On attend Alice[\s\S]*pour relancer une manche/);
});

test('l\'alerte du socle n\'est annoncée qu\'une fois, et le départage ne se dit pas bloqué', () => {
    const env = envelope({ online: ['b', 'c'], actions: ['claimHost'] });
    assert.match(render(env, { ...LOCAL, announced: true }, UI).dock, /class="cue" role="status"/);
    const tb = out(envelope({ phase: 'tiebreak', finder: 'c', online: ['b', 'c'], actions: ['claimHost'], candidates: [], tallies: {} }));
    assert.match(tb.dock, /L&#39;hôte est parti/);
    assert.doesNotMatch(tb.dock, /bloquée/);
});

/* Lot 3 · coquille et présence */

test('plus de compteur ; présence dans la barre de phase', () => {
    const all = out(envelope({ online: ['a', 'b', 'c'] }));
    assert.equal(all.counter, undefined);
    assert.match(all.bar, /3 en ligne/);
    const some = out(envelope({ online: ['b', 'c'] }));
    assert.match(some.bar, /2 sur 3 en ligne/);
    assert.match(some.bar, /data-ui="presence"/);
    assert.match(some.bar, /aria-label="2 joueurs en ligne sur 3, voir la table"/);
});

test('présence : pastilles au salon, texte seul en jeu, 4 pastilles et +N au-delà de 5', () => {
    assert.match(out(envelope()).bar, /class="presence-dot[" ]/);
    assert.doesNotMatch(out(envelope({ phase: 'vote1' })).bar, /presence-dot/);
    const crowd = out(envelope({ ids: ['a', 'b', 'c', 'd', 'e', 'f'] })).bar;
    assert.equal([...crowd.matchAll(/class="presence-dot[" ]/g)].length, 4);
    assert.match(crowd, /\+2/);
});

test('rang de phase accolé, sans espaces autour du /', () => {
    assert.equal(out(envelope({ phase: 'vote1' })).phase.rank, '5/6');
});

test('feuille À table : rôles publics seulement', () => {
    const r = out(envelope({ phase: 'vote1', master: 'c', online: ['b', 'c'] }), { ...UI, presenceSheet: true });
    assert.match(r.sheet, /À table/);
    assert.match(r.sheet, /2 sur 3 en ligne/);
    assert.match(r.sheet, /Maître du jeu/);
    assert.match(r.sheet, /Hors ligne/);
    assert.doesNotMatch(r.sheet, /Traître|Citoyen/);
});

/* Lot 4 · salon */

test('salon : titre au pluriel et au singulier, joueurs manquants annoncés dans le socle', () => {
    const many = out(envelope({ minPlayers: 4 }));
    assert.match(many.content, /3 joueurs à table/);
    assert.match(many.dock, /Encore 1 joueur pour lancer/);
    assert.doesNotMatch(many.content, /pour lancer/);
    assert.doesNotMatch(many.content, />Salon</);
    const one = out(envelope({ ids: ['a'], me: 'a', minPlayers: 2 }));
    assert.match(one.content, /1 joueur à table/);
    const guest = out(envelope({ me: 'b', minPlayers: 5 }));
    assert.match(guest.dock, /On attend du monde[\s\S]*Encore 2 joueurs pour lancer/);
    const enough = out(envelope({ minPlayers: 2 }));
    assert.doesNotMatch(enough.dock, /Encore/);
});

test('salon : plus de "En ligne", pastille Toi, adresse sans https et bouton Copier', () => {
    const r = out(envelope({ online: ['b', 'c'] }));
    assert.doesNotMatch(r.content, /En ligne/);
    assert.match(r.content, /class="pill-me">Toi</);
    assert.match(r.content, />insider\.m85\.fr</);
    assert.match(r.content, /data-ui="copy-url" data-arg="https:\/\/insider\.m85\.fr"/);
});

/* Lot 5 · son */

test('pastille Son chez l\'hôte seulement, état coupé', () => {
    const host = out(envelope({ me: 'a' }));
    assert.match(host.bar, /role="switch" aria-checked="true" aria-label="Son de la partie"/);
    assert.doesNotMatch(out(envelope({ me: 'b' })).bar, /role="switch"/);
    const muted = out(envelope({ me: 'a' }), { ...UI, muted: true });
    assert.match(muted.bar, /aria-checked="false"/);
    assert.match(muted.bar, /Son coupé/);
});

test('salon, hôte : le bandeau annonce le son, et suit la coupure', () => {
    const on = out(envelope({ me: 'a', actions: ['startRound', 'reset'] }));
    assert.match(on.dock, /Le son sortira de ton téléphone\./);
    const muted = out(envelope({ me: 'a', actions: ['startRound', 'reset'] }), { ...UI, muted: true });
    assert.match(muted.dock, /Le son est coupé sur ton téléphone\./);
});

test('pastille Son : icône haut-parleur, barrée quand le son est coupé', () => {
    assert.match(out(envelope({ me: 'a' })).bar, /sound-toggle"[^>]*>.*data-icon="speaker"/);
    assert.match(out(envelope({ me: 'a' }), { ...UI, muted: true }).bar, /data-icon="speaker-off"/);
});

/* Repasse UX et gameplay (handoff 2026-09-24-repasse) */

test('point 1 : à l\'enquête, Citoyen et Traître ont exactement le même écran', () => {
    const base = { phase: 'playing', master: 'a', ids: ['a', 'b', 'c', 'd'] };
    // D6 révisé : la vue ne transmet plus le mot au Traître après le rituel
    const traitor = out(envelope({ ...base, me: 'b', role: 'insider' }));
    const citizen = out(envelope({ ...base, me: 'c', role: 'common' }));
    assert.equal(traitor.content, citizen.content);
    assert.equal(traitor.dock, citizen.dock);
    assert.doesNotMatch(citizen.content, /secret|Maintiens|class="dark"|Personne ne doit le deviner/);
    assert.match(citizen.content, /class="mt-20"><div class="well well-lg"><p class="label">Règle du tour/);
});

test('point 1 : le Maître garde le mot, visible seulement par lui', () => {
    const r = out(envelope({ phase: 'playing', master: 'b', me: 'b', role: 'master', word: 'Château', actions: ['wordFound'] }));
    assert.match(r.content, /Le mot à faire deviner/);
    assert.match(r.content, /Visible seulement par toi\./);
    assert.doesNotMatch(r.content, /et le Traître/);
});

test('point 2 : attente du mot sans aucun rappel du rôle, bas d\'écran d\'attente', () => {
    const r = out(envelope({ phase: 'roles', master: 'a', me: 'b', role: 'insider' }));
    assert.match(r.content, /Alice choisit le mot/);
    assert.match(r.content, /Alice est le Maître du jeu\. Pose ton téléphone, écran vers la table\./);
    assert.doesNotMatch(r.content, /Traître|Ton rôle|secret/);
    assert.match(r.dock, /class="cue" role="status"/);
    assert.match(r.dock, /On attend Alice[\s\S]*pour choisir le mot/);
    assert.doesNotMatch(r.dock, /<button/);
});

test('point 3 : seul le Maître déclare ; l\'hôte le fait à sa place s\'il est absent', () => {
    const player = out(envelope({ phase: 'playing', master: 'c', me: 'b', role: 'common' }));
    assert.match(player.dock, /Carol déclarera le mot trouvé/);
    const master = out(envelope({ phase: 'playing', master: 'c', me: 'c', role: 'master', word: 'X', actions: ['wordFound'] }));
    assert.match(master.dock, /class="btn btn-primary" data-ui="pick-finder"/);
    const standIn = out(envelope({ phase: 'playing', master: 'c', me: 'a', role: 'common', online: ['a', 'b'], actions: ['wordFound'] }));
    assert.match(standIn.dock, /Carol est hors ligne, tu peux déclarer à sa place/);
    assert.match(standIn.dock, /data-ui="pick-finder"/);
    const disc = out(envelope({ phase: 'discussion', master: 'c', me: 'b', role: 'common', finder: 'b' }));
    assert.match(disc.dock, /Carol passera au vote quand vous serez prêts/);
});

test('point 4 : le résultat raconte la manche, rôles regroupés, carte du centre', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const result = { outcome: 'commonsWin', reason: 'vote1', insiderId: 'b', centerCard: 'common', tallies: { b: 4 }, pointed: 'b', roles: { a: 'master', b: 'insider', c: 'common', d: 'common', e: 'common' } };
    const r = out(envelope({ phase: 'ended', ids, me: 'c', finder: 'b', result, tallies: { b: 4 }, word: 'Château', traitorOptional: true }));
    assert.doesNotMatch(r.content, /Fin de la manche|word-line/);
    assert.match(r.content, /Au vote 1, 4 joueurs sur 5 ont accusé Bob\. C&#39;était bien le Traître\./);
    assert.match(r.content, /class="reveal"[\s\S]*Le Traître était[\s\S]*Le mot[\s\S]*Château/);
    assert.match(r.content, /Les rôles/);
    assert.match(r.content, /Alice<\/span><span[^>]*>Maître du jeu/);
    assert.match(r.content, /Traître · a trouvé/);
    assert.match(r.content, /Carol, Dan, Eve<\/span><span[^>]*>Citoyens/);
    assert.match(r.content, /Carte du centre/);
    assert.doesNotMatch(r.content, /Les votes/, 'pas de barres au vote 1');
    const v2 = out(envelope({ phase: 'ended', ids, me: 'c', finder: 'c', result: { ...result, reason: 'vote2', tallies: { b: 3, c: 1, d: 1, e: 0 } }, tallies: { b: 3, c: 1, d: 1, e: 0 } }));
    assert.match(v2.content, /Les votes/);
    assert.match(v2.content, /Citoyen · a trouvé/);
});

test('point 5 : la variante est annoncée au salon', () => {
    assert.match(out(envelope({ traitorOptional: true })).content, /Un Traître se cache peut-être parmi vous\./);
    assert.match(out(envelope({ traitorOptional: false })).content, /Un Traître se cache parmi vous\./);
});

test('point 5 : la carte du Citoyen et du Maître dit qu\'il peut n\'y avoir aucun Traître', () => {
    const env = envelope({ phase: 'word', me: 'b', role: 'common', master: 'a', traitorOptional: true });
    env.view.me.hasSeen = false;
    assert.match(out(env).content, /s&#39;il y en a un/);
});

test('choix du mot : le tirage au hasard est l\'action principale, le mot libre est secondaire (D11)', () => {
    const env = envelope({ phase: 'roles', master: 'b', me: 'b', role: 'master', actions: ['setWord', 'drawWord'] });
    env.view.me.hasSeen = false;
    const r = out(env);
    assert.match(r.content, /Tu es le Maître, tire le mot/);
    assert.match(r.dock, /btn btn-primary" data-cmd="drawWord"/);
    assert.match(r.content, /btn btn-outline" data-ui="custom-word"/);
    assert.doesNotMatch(r.content, /data-form="setWord"|class="card"/);
});

test('choix du mot : le mot libre ouvre le formulaire, avec retour au tirage', () => {
    const env = envelope({ phase: 'roles', master: 'b', me: 'b', role: 'master', actions: ['setWord', 'drawWord'] });
    const r = out(env, UI, { ...LOCAL, customWord: true });
    assert.match(r.content, /Tu es le Maître, écris ton mot/);
    assert.match(r.content, /data-form="setWord"/);
    assert.match(r.content, /data-ui="random-word"/);
    assert.match(r.dock, /data-submit="word-form"/);
    assert.doesNotMatch(r.dock, /drawWord/);
});

test('carte unique : rôle et mot, ou rôle et phrase neutre', () => {
    const t = out(envelope({ phase: 'word', master: 'a', me: 'b', role: 'insider', word: 'Château' }));
    assert.match(t.content, /Ton rôle<\/span><span class="card-role">Traître</);
    assert.match(t.content, /Le mot<\/span><span class="card-secret word">Château</);
    assert.match(t.content, /Château/);
    const c = out(envelope({ phase: 'word', master: 'a', me: 'b', role: 'common' }));
    assert.match(c.content, /Ton rôle<\/span><span class="card-role">Citoyen</);
    assert.match(c.content, /Tu ne connais pas le mot/);
    assert.match(c.content, /data-key="Ta carte"/);
});

test('un mot long passe en petit corps pour tenir sur la carte', () => {
    const long = out(envelope({ phase: 'word', master: 'b', me: 'b', role: 'master', word: 'Machine à laver la vaisselle électrique' }));
    assert.match(long.content, /card-secret word long/);
    const short = out(envelope({ phase: 'word', master: 'b', me: 'b', role: 'master', word: 'Réfrigérateur' }));
    assert.doesNotMatch(short.content, /word long/);
});

test('verrou : le lanceur voit combien manquent, bouton inactif', () => {
    const env = envelope({ phase: 'word', master: 'c', me: 'a', role: 'common' });
    env.view.players[1].hasSeen = false;
    const r = out(env);
    assert.match(r.dock, /On attend Bob[\s\S]*pour regarder sa carte/);
    env.view.players[2].hasSeen = false;
    assert.match(out(env).dock, /cue-mark" aria-hidden="true">2<[\s\S]*On attend la table/);
    assert.match(r.dock, /btn-disabled[^>]*>Lancer le chrono/);
    const other = out(envelope({ phase: 'word', master: 'c', me: 'b', role: 'common' }));
    assert.match(other.dock, /On attend Carol[\s\S]*pour lancer le chrono/);
});

test('verrou : le lanceur est prévenu quand un absent n\'a pas vu sa carte', () => {
    const env = envelope({ phase: 'word', master: 'c', me: 'a', role: 'common', online: ['a', 'b'], actions: ['startTimer'] });
    env.view.players[2].hasSeen = false;
    const r = out(env);
    assert.match(r.dock, /Carol est hors ligne et n&#39;a pas vu sa carte\./);
    assert.match(r.dock, /data-cmd="startTimer"/);
    env.view.players[2].hasSeen = true;
    assert.doesNotMatch(out(env).dock, /hors ligne/);
});

test('retourner la carte suffit : plus de bouton « J\'ai regardé »', () => {
    const env = envelope({ phase: 'word', master: 'c', me: 'b', role: 'common', actions: ['seenWord'] });
    env.view.me.hasSeen = false;
    env.view.players[1].hasSeen = false;
    const r = out(env);
    assert.doesNotMatch(r.dock, /regardé<\/button>|seenWord/);
    assert.match(r.dock, /Retourne ta carte/);
});

test('point 6 : vote 1, le tap sélectionne sans envoyer, puis Voter', () => {
    const none = out(envelope({ phase: 'vote1', finder: 'c', actions: ['vote1'] }));
    assert.match(none.content, /Carol, Traître \?/);
    assert.match(none.content, /Oui, Traître/);
    assert.match(none.content, /data-ui="select-v1"/);
    assert.match(none.dock, /class="cue mine"[\s\S]*Choisis une réponse/);
    const picked = render(envelope({ phase: 'vote1', finder: 'c', actions: ['vote1'] }), { ...LOCAL, v1: true }, UI);
    assert.match(picked.dock, /data-ui="confirm-v1">Voter</);
    const sent = render(envelope({ phase: 'vote1', finder: 'c', actions: ['vote1'], ballot: true, hasVoted: true }), { ...LOCAL, v1: true }, UI);
    assert.match(sent.dock, /Ton vote est enregistré[\s\S]*Tu peux changer d&#39;avis/);
    const changed = render(envelope({ phase: 'vote1', finder: 'c', actions: ['vote1'], ballot: true, hasVoted: true }), { ...LOCAL, v1: false }, UI);
    assert.match(changed.dock, />Voter</);
});

test('point 6 : vote 2, Voter remplace Confirmer mon vote', () => {
    const candidates = [{ id: 'b', name: 'Bob' }, { id: 'c', name: 'Carol' }];
    const none = out(envelope({ phase: 'vote2', finder: 'c', candidates, actions: ['vote2'] }));
    assert.match(none.dock, /class="cue mine"[\s\S]*Choisis un joueur/);
    const picked = render(envelope({ phase: 'vote2', finder: 'c', candidates, actions: ['vote2'] }), { ...LOCAL, v2: 'b' }, UI);
    assert.match(picked.dock, />Voter</);
    assert.doesNotMatch(picked.dock, /Confirmer mon vote/);
});

test('point 7 : attente au départage, au salon et au résultat, plus de bouton mort', () => {
    const tb = out(envelope({ phase: 'tiebreak', finder: 'c', candidates: [{ id: 'a', name: 'Alice' }, { id: 'b', name: 'Bob' }], tallies: { a: 1, b: 1 } }));
    assert.match(tb.dock, /On attend Carol[\s\S]*pour départager/);
    const lobby = out(envelope());
    assert.match(lobby.dock, /On attend Alice[\s\S]*pour lancer la partie/);
    assert.doesNotMatch(lobby.dock, /aria-disabled/);
    const result = { outcome: 'commonsWin', reason: 'vote2', insiderId: 'c', centerCard: null, tallies: null, pointed: 'c', roles: { a: 'master', b: 'common', c: 'insider' } };
    assert.match(out(envelope({ phase: 'ended', result })).dock, /On attend Alice[\s\S]*pour relancer une manche/);
});

test('point 8 : initiales distinctes et prénom sous les pastilles de progression', () => {
    const r = out(envelope({ phase: 'word', ids: ['a', 'b', 'c'], names: { a: 'Manu', b: 'Marie', c: 'Léa' }, master: 'c', me: 'b', role: 'common' }));
    assert.match(r.content, />Mn</);
    assert.match(r.content, />Mr</);
    assert.match(r.content, /class="prog-name">Marie</);
});

test('points 9 et 10 : pas de surtitre en double, un seul titre .h2 hors résultat', () => {
    const v1 = out(envelope({ phase: 'vote1', finder: 'c', actions: ['vote1'] }));
    assert.doesNotMatch(v1.content, /Vote 1 sur 2|class="h1"|class="h3"/);
    assert.match(v1.content, /<h1 class="h2">/);
});

test('point 13 : plus de style inline dans render.js, sauf la largeur des barres', async () => {
    const { readFile } = await import('node:fs/promises');
    const src = await readFile(new URL('../../public/js/render.js', import.meta.url), 'utf8');
    const inline = src.split('\n').filter((l) => l.includes('style="'));
    assert.equal(inline.length, 1);
    assert.match(inline[0], /tally-fill/);
});

test('vote 1 : avant le choix, Oui et Non ont le même fond, rien ne paraît présélectionné', async () => {
    const { readFile } = await import('node:fs/promises');
    const css = await readFile(new URL('../../public/css/style.css', import.meta.url), 'utf8');
    const background = (cls) => css.match(new RegExp(`^\\.${cls} \\{[^}]*background: ([^;]+);`, 'm'))?.[1];
    assert.ok(background('opt-no'));
    assert.equal(background('opt-yes'), background('opt-no'));
});

/* Retour au salon pendant la manche */

/** Vote où seuls les joueurs de `voted` ont voté. */
function voting(o, voted) {
    const env = envelope({ phase: 'vote1', finder: 'b', ...o, hasVoted: voted.includes(o.me), ballot: voted.includes(o.me) ? false : null });
    env.view.players.forEach((p) => { p.hasVoted = voted.includes(p.id); });
    return env;
}

test('retour au salon : proposé à l\'hôte quand un vote n\'attend plus que des absents', () => {
    const blocked = out(voting({ me: 'a', online: ['a', 'b'], actions: ['vote1', 'reset'] }, ['a', 'b']));
    assert.match(blocked.dock, /On attend Carol/);
    assert.match(blocked.dock, /data-ui="reset-ask"/);
    const running = out(voting({ me: 'a', online: ['a', 'b'], actions: ['vote1', 'reset'] }, ['a']));
    assert.doesNotMatch(running.dock, /reset-ask/, 'Bob est en ligne et peut encore voter');
    const player = out(voting({ me: 'b', online: ['a', 'b'], actions: ['vote1'] }, ['a', 'b']));
    assert.doesNotMatch(player.dock, /reset-ask/, 'réservé à l\'hôte');
});

test('retour au salon : proposé si le Maître part avant le mot ou le trouveur avant le départage', () => {
    const roles = envelope({ me: 'a', phase: 'roles', master: 'b', role: 'common', actions: ['reset'], online: ['a', 'c'] });
    assert.match(out(roles).dock, /On attend Bob[\s\S]*reset-ask/);
    const tie = envelope({ me: 'a', phase: 'tiebreak', finder: 'c', candidates: [], actions: ['reset'], online: ['a', 'b'] });
    assert.match(out(tie).dock, /On attend Carol[\s\S]*reset-ask/);
    assert.doesNotMatch(out({ ...roles, online: ['a', 'b', 'c'] }).dock, /reset-ask/);
});

test('hôte absent pendant un vote : la reprise apparaît quand il ne manque plus que des absents', () => {
    const o = { me: 'b', online: ['b', 'c'], actions: ['vote1', 'claimHost'] };
    assert.match(out(voting(o, ['b', 'c'])).dock, /data-ui="claim-ask"/);
    assert.doesNotMatch(out(voting(o, ['b'])).dock, /claim-ask/, 'Carol peut encore voter');
});

test('retour au salon : dans la feuille À table pendant la manche, avec confirmation', () => {
    const open = { ...UI, presenceSheet: true };
    const host = envelope({ me: 'a', phase: 'playing', master: 'b', role: 'common', actions: ['reset'] });
    assert.match(out(host, open).sheet, /data-ui="reset-ask"/);
    assert.doesNotMatch(out(host, open).sheet, /data-cmd="reset"/, 'jamais sans confirmation');
    assert.match(out(host, UI, { ...LOCAL, resetAsk: true }).sheet, /Arrêter la manche[\s\S]*data-cmd="reset"/);
    assert.doesNotMatch(out(envelope({ me: 'c', phase: 'playing', master: 'b', role: 'common' }), open).sheet, /reset-ask/);
    assert.doesNotMatch(out(envelope({ me: 'a', actions: ['startRound', 'reset'] }), open).sheet, /reset-ask/, 'inutile au salon');
});
