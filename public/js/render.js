// public/js/render.js
// Un écran par phase, dérivé de la vue serveur et d'un état local d'interface.
// render() est pure : (envelope, local, ui) -> { phase, bar, content, dock, sheet }.

import { escapeHtml as e, PHASE_BAR, svg, ROLE_LABELS, outcomeTitle, outcomeStory, initials, roleHint } from './dom.js';

/* Briques partagées */

export function can(view, type) {
    return view.actions.includes(type);
}

export function playerName(view, id) {
    return view.players.find((p) => p.id === id)?.name ?? '?';
}

/** Bouton de commande serveur. */
export function cmdButton(type, label, args = {}, cls = 'btn btn-primary') {
    return `<button type="button" class="${cls}" data-cmd="${e(type)}" data-args='${e(JSON.stringify(args))}'>${e(label)}</button>`;
}

/** Bouton d'action locale (data-ui). */
export function uiButton(action, label, arg = '', cls = 'btn btn-primary', inner = '') {
    return `<button type="button" class="${cls}" data-ui="${e(action)}"${arg !== '' ? ` data-arg="${e(arg)}"` : ''}>${inner || e(label)}</button>`;
}

/** Bouton inactif. `reason` est affiché en toast au tap. */
export function disabledButton(label, reason = '') {
    return `<button type="button" class="btn btn-disabled" aria-disabled="true"${reason ? ` data-reason="${e(reason)}"` : ''}>${e(label)}</button>`;
}

/** Pastille d'initiales. `label` est déjà calculé par `ini()` : à deux caractères, la police baisse d'un cran. */
export function avatar(label, cls = 'avatar') {
    return `<span class="${cls}${[...label].length > 1 ? ' duo' : ''}" aria-hidden="true">${e(label)}</span>`;
}

/** Initiales distinctes d'un joueur à cette table (handoff repasse, point 8). */
export function ini(view, id) {
    return initials(view.players).get(id) ?? '?';
}

const TABLE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="12" cy="7" r="3.4"/><circle cx="4.8" cy="9.6" r="2.5"/><circle cx="19.2" cy="9.6" r="2.5"/><path d="M6.6 19c0-3.6 2.2-6.2 5.4-6.2s5.4 2.6 5.4 6.2z"/><path d="M.8 18c0-2.7 1.4-4.7 3.8-4.7.6 0 1.1.1 1.6.4C5 15 4.7 16.5 4.7 18zM23.2 18c0-2.7-1.4-4.7-3.8-4.7-.6 0-1.1.1-1.6.4 1.2 1.3 1.5 2.8 1.5 4.3z"/></svg>';

/**
 * Bandeau de prochaine action, en tête du socle à chaque étape : qui doit agir, puis quoi faire.
 * `who` : id du joueur attendu, nombre de joueurs attendus, ou null pour toute la table.
 * La pastille est pleine quand c'est à moi d'agir, en contour sinon.
 */
export function cue(view, who, title, text, announce = false) {
    let mark;
    if (typeof who === 'number') {
        mark = `<span class="avatar cue-mark" aria-hidden="true">${who}</span>`;
    } else if (who === null) {
        mark = `<span class="avatar cue-mark" aria-hidden="true">${TABLE_ICON}</span>`;
    } else {
        mark = avatar(ini(view, who), 'avatar cue-mark');
    }
    return `<div class="cue${who === view.me.id ? ' mine' : ''}" role="${announce ? 'alert' : 'status'}">${mark}<div class="cue-text"><p class="cue-title">${e(title)}</p><p class="cue-body">${e(text)}</p></div></div>`;
}

function cueMine(view, text) {
    return cue(view, view.me.id, 'À toi', text);
}

function cueWait(view, player, text) {
    return cue(view, player?.id ?? null, `On attend ${player?.name ?? 'la table'}`, text);
}

/** Cartes pas encore regardées : un seul joueur est nommé, plusieurs sont comptés. */
function cueCards(view, missing) {
    return missing.length === 1
        ? cueWait(view, missing[0], 'pour regarder sa carte')
        : cue(view, missing.length, 'On attend la table', 'pour regarder leurs cartes');
}

/** Vote parti : ce qu'il manque, et le droit de changer d'avis. */
function cueVoted(view) {
    const left = view.players.filter((p) => !p.hasVoted).length;
    return cue(view, left, 'Ton vote est enregistré', `On attend encore ${left} ${left > 1 ? 'votes' : 'vote'}. Tu peux changer d'avis.`);
}

/** Progression collective (handoff "Composant : progression collective"). */
export function progress(view, done, label) {
    const items = view.players.map((p) => `<span class="prog-item${done(p) ? ' on' : ''}">${avatar(ini(view, p.id), `avatar${done(p) ? ' on' : ''}`)}<span class="prog-name">${e(p.name)}</span></span>`).join('');
    const count = view.players.filter(done).length;
    return `<div class="well progress"><p class="label">${e(label(count, view.players.length))}</p><div class="avatars">${items}</div></div>`;
}

/**
 * Carte à retourner. `front` : titre. `back` : { role, secret, secretCls, text }.
 * La barre de temps se vide en 5 s dès que la carte est retournée.
 */
export function card(local, front, back) {
    return `<button type="button" class="card" data-ui="flip" data-key="${e(front)}" aria-pressed="${local.flipped ? 'true' : 'false'}"${local.flipped ? ' data-flipped' : ''}>
        <span class="card-face card-front"><span class="card-eye"></span><span class="card-title">${e(front)}</span><span class="card-hint">Touche pour révéler</span></span>
        <span class="card-face card-back"><span class="card-over">Ton rôle</span><span class="card-role">${e(back.role)}</span><span class="card-over">Le mot</span><span class="card-secret ${e(back.secretCls)}">${e(back.secret)}</span><span class="card-text">${e(back.text)}</span><span class="timebar"></span></span>
    </button>`;
}

/* Messages (handoff 2026-09-24, lot 1). L'action vit dans le socle, jamais dans le message. */

/** Alerte : l'hôte est parti alors que la manche continue. `announce` pose role="alert" à son apparition seulement. */
export function msgAlert({ eyebrow, body, awayInitial, announce = false }) {
    return `<div class="msg-alert compact"${announce ? ' role="alert"' : ''}><span class="avatar-away${[...awayInitial].length > 1 ? ' duo' : ''}" aria-hidden="true">${e(awayInitial)}</span><div class="msg-text"><p class="msg-eyebrow">${e(eyebrow)}</p><p class="msg-body">${e(body)}</p></div></div>`;
}

/** Confirmation : ce qui vient de changer pour moi. */
export function msgOk({ title, body }) {
    return `<div class="msg-ok" role="status"><span class="msg-icon">${svg('check', 22)}</span><div class="msg-text"><p class="msg-title">${e(title)}</p><p class="msg-body">${e(body)}</p></div></div>`;
}

/** Info : ce qui a changé à la table pour les autres. `html` est déjà échappé. */
export function msgInfo({ html, avatarInitial }) {
    return `<div class="msg-info" role="status">${avatar(avatarInitial, 'avatar ink')}<p>${html}</p></div>`;
}

function hostOf(view) {
    return view.players.find((p) => p.isHost) ?? null;
}

function hostName(view) {
    return hostOf(view)?.name ?? 'l\'hôte';
}

function isOnline(envelope, id) {
    return id === envelope.view.me.id || envelope.online.includes(id);
}

/** Phases où le Maître fait avancer la manche sans l'hôte, et ce qu'il peut faire. */
const MASTER_NEXT = Object.freeze({
    roles: 'Le Maître choisit le mot, la manche continue.',
    word: 'Le Maître peut lancer le chrono.',
    playing: 'Le Maître peut déclarer le mot trouvé.',
    discussion: 'Le Maître peut passer au vote.'
});

function masterCarries(envelope) {
    const { view } = envelope;
    return Object.hasOwn(MASTER_NEXT, view.phase) && view.master !== null && envelope.online.includes(view.master.id);
}

/** Corps de l'alerte compacte : ce que l'absence de l'hôte bloque dans cette phase. */
function awayBody(envelope, name) {
    const phase = envelope.view.phase;
    if (phase === 'ended') {
        return `${name} s'est déconnecté. Sans hôte, pas de nouvelle manche.`;
    }
    if (masterCarries(envelope)) {
        return `${name} s'est déconnecté. ${MASTER_NEXT[phase]}`;
    }
    if (phase === 'vote1' || phase === 'vote2' || phase === 'tiebreak') {
        return `${name} s'est déconnecté. La manche continue, mais sans hôte pas de nouvelle manche.`;
    }
    return `${name} s'est déconnecté. Sans hôte, la partie ne peut pas avancer.`;
}

/** Joueurs hors ligne sans qui la manche ne peut plus avancer. Vide tant qu'un joueur en ligne peut encore agir. */
export function blockedBy(envelope) {
    const { view } = envelope;
    let awaited = [];
    if (view.phase === 'roles') {
        awaited = view.players.filter((p) => p.id === view.master?.id);
    } else if (view.phase === 'vote1' || view.phase === 'vote2') {
        awaited = view.players.filter((p) => !p.hasVoted);
    } else if (view.phase === 'tiebreak') {
        awaited = view.players.filter((p) => p.id === view.finder?.id);
    }
    return awaited.every((p) => !isOnline(envelope, p.id)) ? awaited : [];
}

/** L'hôte peut arrêter une manche en cours. Au salon et au résultat, les écrans ont déjà leurs boutons. */
function canStopRound(view) {
    return can(view, 'reset') && view.phase !== 'lobby' && view.phase !== 'ended';
}

/** Socle de l'hôte quand la manche attend un absent : qui manque, et la sortie. */
function blockedDock(view, missing) {
    const names = missing.map((p) => p.name).join(', ');
    const many = missing.length > 1;
    return cue(view, many ? missing.length : missing[0].id, `On attend ${names}`, `${many ? 'Ils sont' : 'Ce joueur est'} hors ligne, la manche est bloquée. Attends ${many ? 'leur' : 'son'} retour ou reviens au salon.`)
        + uiButton('reset-ask', 'Retour au salon');
}

/** Message en tête de contenu : reprise possible (2a, 2f), puis changement d'hôte récent (2c, 2d, 2e). */
function topMessage(envelope, local) {
    const { view } = envelope;
    if (can(view, 'claimHost')) {
        const host = hostOf(view);
        const name = host?.name ?? '?';
        const awayInitial = host ? ini(view, host.id) : '?';
        const announce = !local.announced;
        return msgAlert({ eyebrow: 'L\'hôte est parti', body: awayBody(envelope, name), awayInitial, announce });
    }
    const change = view.hostChange;
    if (!change) {
        return '';
    }
    const to = playerName(view, change.to);
    if (change.to === view.me.id) {
        const body = view.phase === 'lobby' || view.phase === 'ended' ? 'La table attend ton signal pour lancer.' : 'La partie avance à ton signal.';
        return msgOk({ title: 'Tu es l\'hôte', body });
    }
    if (change.from === view.me.id) {
        return msgInfo({ avatarInitial: ini(view, change.to), html: `<strong>${e(`${to} est hôte depuis ton départ.`)}</strong> ${e('Tu restes à table comme joueur.')}` });
    }
    const from = change.from ? ` ${e(`${playerName(view, change.from)} s'est déconnecté, il reste à table.`)}` : '';
    return msgInfo({ avatarInitial: ini(view, change.to), html: `<strong>${e(`${to} a repris la main.`)}</strong>${from}` });
}

/** Socle de reprise (2a, 2f) : l'action exceptionnelle, en jaune. Il porte aussi l'alerte, qui n'est pas répétée en haut. */
function claimDock(view, local) {
    // Au départage, le trouveur peut encore agir : la table n'est pas bloquée
    const title = view.phase === 'tiebreak' ? 'L\'hôte est parti' : 'La table est bloquée';
    return `${cue(view, null, title, `${hostName(view)} est hors ligne. Tu peux devenir hôte à sa place.`, !local.announced)}${uiButton('claim-ask', 'Reprendre la main', '', 'btn btn-accent')}`;
}

/** Ordre des lignes : moi, l'hôte, les autres par arrivée ; les absents en fin de liste. */
function orderedPlayers(envelope) {
    const { view } = envelope;
    const rank = (p) => (p.id === view.me.id ? 0 : (p.isHost ? 1 : 2));
    return view.players
        .map((p, i) => ({ p, i }))
        .sort((x, y) => (isOnline(envelope, x.p.id) ? 0 : 1) - (isOnline(envelope, y.p.id) ? 0 : 1) || rank(x.p) - rank(y.p) || x.i - y.i)
        .map(({ p }) => p);
}

function hostChip(envelope, p) {
    return p.isHost ? `<span class="chip-host${isOnline(envelope, p.id) ? '' : ' vacant'}">Hôte</span>` : '';
}

/* Écrans. Chaque fonction renvoie { content, dock, waiting? } ; `waiting` marque un bas d'écran d'attente. */

/* §2 Salon (handoff 2026-09-24, lot 4) */
function lobby(envelope, local, ui) {
    const { view, minPlayers } = envelope;
    const isHost = view.me.isHost;
    const rows = orderedPlayers(envelope).map((p) => {
        const isMe = p.id === view.me.id;
        const off = !isOnline(envelope, p.id);
        let trailing = '';
        if (isHost && !p.isHost) {
            trailing = local.kickConfirm === p.id
                ? `<span class="confirm-inline">Retirer ? ${cmdButton('kick', 'Oui', { id: p.id }, 'mini mini-yes')}${uiButton('kick-cancel', 'Non', '', 'mini mini-no')}</span>`
                : `<button type="button" class="icon-btn" data-ui="kick-ask" data-arg="${e(p.id)}" aria-label="Retirer ${e(p.name)}">${svg('cross')}</button>`;
        }
        return `<li class="row">${avatar(ini(view, p.id), `avatar ${off ? 'off' : 'ink'}`)}<div class="row-main"><span class="row-name">${e(p.name)}</span></div>${off ? '<span class="row-status off">Hors ligne</span>' : ''}${isMe ? '<span class="pill-me">Toi</span>' : ''}${hostChip(envelope, p)}${trailing}</li>`;
    }).join('');
    const url = envelope.shareUrl ?? (typeof location !== 'undefined' ? location.origin : '');
    const shown = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const n = view.players.length;
    const enough = n >= minPlayers;
    const left = minPlayers - n;
    const missing = `Encore ${left} ${left > 1 ? 'joueurs' : 'joueur'} pour lancer`;
    let dock;
    if (can(view, 'startRound')) {
        dock = enough
            ? `${cueMine(view, ui.muted ? 'Lance quand tout le monde est là. Le son est coupé sur ton téléphone.' : 'Lance quand tout le monde est là. Le son sortira de ton téléphone.')}${cmdButton('startRound', 'Lancer la partie')}`
            : `${cue(view, left, 'On attend du monde', missing)}${disabledButton('Lancer la partie', `${missing}.`)}`;
    } else if (can(view, 'claimHost')) {
        dock = claimDock(view, local);
    } else {
        dock = enough ? cueWait(view, hostOf(view), 'pour lancer la partie') : cue(view, left, 'On attend du monde', missing);
    }
    return {
        content: `<h1 class="h2">${n} ${n > 1 ? 'joueurs' : 'joueur'} à table</h1>
        <p class="p sub">${e(envelope.traitorOptional ? 'Un Traître se cache peut-être parmi vous.' : 'Un Traître se cache parmi vous.')}</p>
        <ul class="rows mt-14">${rows}</ul>
        <div class="well share mt-14"><div class="share-text"><p class="share-label">Pour rejoindre, jusqu'au lancement</p><span class="share-url">${e(shown)}</span></div><button type="button" class="btn-copy" data-ui="copy-url" data-arg="${e(url)}">Copier</button></div>`,
        dock
    };
}

/* §3 puis §4 ou §5 : le Maître tire le mot au hasard, ou écrit le sien s'il le demande (ADR D11). Les autres attendent. */
function roles(envelope, local) {
    const { view } = envelope;
    if (can(view, 'drawWord') && !local.customWord) {
        return {
            content: `<span class="pill">Tu mènes la manche</span>
            <h1 class="h2 mt-14">Tu es le Maître, tire le mot</h1>
            <p class="p narrow">Le jeu choisit un mot au hasard. Tu le découvriras sur ta carte.</p>
            <div class="mt-20">${uiButton('custom-word', 'Choisir mon propre mot', '', 'btn btn-outline')}</div>`,
            dock: cueMine(view, 'Tire un mot, il s\'affichera sur ta carte') + cmdButton('drawWord', 'Tirer un mot au hasard')
        };
    }
    if (can(view, 'setWord')) {
        return {
            content: `<span class="pill">Tu mènes la manche</span>
            <h1 class="h2 mt-14">Tu es le Maître, écris ton mot</h1>
            <p class="p narrow">Un nom commun que les autres peuvent deviner par questions fermées.</p>
            <form id="word-form" data-form="setWord" autocomplete="off" class="mt-14">
                <input class="field" type="text" name="word" placeholder="Mot à faire deviner" maxlength="40" />
            </form>
            <div class="or">ou</div>
            ${uiButton('random-word', 'Revenir au mot au hasard', '', 'btn btn-outline')}`,
            dock: `${cueMine(view, 'Écris le mot à faire deviner')}<button type="button" class="btn btn-primary btn-disabled" aria-disabled="true" data-reason="Écris un mot d'abord." data-submit="word-form">Valider le mot</button>`
        };
    }
    /* 5c : le Maître est présenté, les autres ne connaissent pas encore leur rôle. */
    const masterName = view.master?.name ?? 'Le Maître';
    return {
        content: `<div class="center wait-master">${view.master ? avatar(ini(view, view.master.id), 'avatar avatar-64 ink') : ''}
        <h1 class="h2 mt-16">${e(masterName)} choisit le mot</h1>
        <p class="lead narrow mt-8">${e(`${masterName} est le Maître du jeu. Pose ton téléphone, écran vers la table.`)}</p></div>`,
        dock: cueWait(view, view.master, 'pour choisir le mot'),
        waiting: true
    };
}

/* §6 La carte : rôle et mot d'un seul retournement (ADR D9) */
function word(envelope, local) {
    const { view } = envelope;
    const role = view.me.role;
    const back = {
        role: ROLE_LABELS[role],
        secret: view.word ?? 'Tu ne connais pas le mot',
        secretCls: view.word === null ? 'neutral' : (view.word.length > 16 ? 'word long' : 'word'),
        text: roleHint(role, Boolean(envelope.traitorOptional))
    };
    const launcher = view.me.isHost || role === 'master';
    const missing = view.players.filter((p) => !p.hasSeen && isOnline(envelope, p.id));
    let dock;
    if (can(view, 'startTimer')) {
        const absent = view.players.filter((p) => !p.hasSeen && !isOnline(envelope, p.id)).map((p) => p.name);
        const warning = absent.length === 0 ? '' : `${absent.join(', ')} ${absent.length > 1 ? 'sont hors ligne et n\'ont' : 'est hors ligne et n\'a'} pas vu ${absent.length > 1 ? 'leur' : 'sa'} carte.`;
        dock = `${cueMine(view, warning || 'Tout le monde a regardé, lance le chrono')}${cmdButton('startTimer', 'Lancer le chrono')}`;
    } else if (launcher) {
        const reason = missing.length > 1 ? `${missing.length} joueurs n'ont pas encore regardé.` : `${missing.length} joueur n'a pas encore regardé.`;
        dock = `${view.me.hasSeen ? cueCards(view, missing) : cueMine(view, 'Retourne ta carte')}${disabledButton('Lancer le chrono', reason)}`;
    } else if (!view.me.hasSeen) {
        dock = cueMine(view, `Retourne ta carte. ${view.master?.name ?? 'Le Maître'} lancera ensuite le chrono.`);
    } else {
        dock = missing.length > 0 ? cueCards(view, missing) : cueWait(view, view.master, 'pour lancer le chrono');
    }
    const waiting = !launcher;
    return {
        content: `<p class="p intro">Tout le monde retourne sa carte en même temps. Personne d'autre ne doit la voir.</p>
        ${card(local, 'Ta carte', back)}
        <div class="mt-20">${progress(view, (p) => p.hasSeen, (n, total) => `${n} sur ${total} ont regardé`)}</div>`,
        dock,
        waiting
    };
}

function timerBlock(view, { small = false, urgentAble = true } = {}) {
    if (!view.timer) {
        return '';
    }
    return `<p class="timer${small ? ' timer-sm' : ''}" data-timer${urgentAble ? ' data-urgent-able' : ''}>--:--</p>`;
}

const RULE_WELL = '<div class="well well-lg"><p class="label">Règle du tour</p><p>Questions fermées uniquement. Le Maître ne répond que <strong>oui</strong>, <strong>non</strong> ou <strong>je ne sais pas</strong>. Si le temps s\'écoule, tout le monde perd.</p></div>';

/* §8 Qui a trouvé (écran plein) */
function finderScreen(view) {
    const rows = view.players
        .filter((p) => p.id !== view.master?.id)
        .map((p) => `<button type="button" class="pick" data-cmd="wordFound" data-args='${e(JSON.stringify({ finderId: p.id }))}'>${avatar(ini(view, p.id), 'avatar avatar-40 gold')}<span>${e(p.name)}</span>${svg('arrow')}</button>`)
        .join('');
    return {
        content: `${timerBlock(view, { small: true })}<h1 class="h2 mt-14">Qui a trouvé ?</h1><p class="p">Le chrono continue pendant ton choix.</p><div class="rows mt-14">${rows}</div>`,
        dock: cueMine(view, 'Touche le nom du joueur qui a trouvé') + uiButton('cancel-finder', 'Retour au chrono', '', 'btn btn-secondary')
    };
}

/* §7 L'enquête : Citoyens et Traître ont le même écran, sans le mot (ADR D6 révisé). Seul le Maître déclare (ADR D8). */
function playing(envelope, local) {
    const { view } = envelope;
    if (local.finderPicking && can(view, 'wordFound')) {
        return finderScreen(view);
    }
    const isMaster = view.me.role === 'master';
    const masterName = view.master?.name ?? 'Le Maître';
    // Le rôle du Maître est public : lui seul garde le mot à l'écran
    const wordBlock = isMaster
        ? `<div class="mt-20"><div class="dark"><p class="dark-label">Le mot à faire deviner</p><p class="dark-word">${e(view.word ?? '')}</p><p class="dark-note">Visible seulement par toi.</p></div></div>`
        : '';
    let dock;
    if (!can(view, 'wordFound')) {
        dock = cue(view, null, 'À vous tous', `Posez vos questions. ${masterName} déclarera le mot trouvé.`);
    } else if (isMaster) {
        dock = cueMine(view, 'Réponds aux questions, puis déclare le mot trouvé') + uiButton('pick-finder', 'Le mot a été trouvé');
    } else {
        dock = `${cueMine(view, `${masterName} est hors ligne, tu peux déclarer à sa place`)}${uiButton('pick-finder', 'Le mot a été trouvé')}`;
    }
    return {
        content: `<div class="timer-block center" data-urgent-block>${timerBlock(view)}<p class="eyebrow below">Temps restant</p></div>
        <div class="timer-track"><div class="timer-fill"></div></div>
        ${wordBlock}
        <div class="${isMaster ? 'mt-14' : 'mt-20'}">${RULE_WELL}</div>`,
        dock,
        waiting: !can(view, 'wordFound')
    };
}

/* §9 Discussion */
function discussion(envelope) {
    const { view } = envelope;
    const finder = view.finder?.name ?? '?';
    const isMaster = view.me.role === 'master';
    const wordSub = isMaster && view.word !== null ? `Le mot était <span class="gold">${e(view.word)}</span>` : 'Le mot a été trouvé';
    const masterName = view.master?.name ?? 'Le Maître';
    let dock;
    if (!can(view, 'closeDiscussion')) {
        dock = cue(view, null, 'À vous tous', `Débattez. ${masterName} passera au vote quand vous serez prêts.`);
    } else if (isMaster) {
        dock = cueMine(view, 'Passe au vote quand la table est prête') + cmdButton('closeDiscussion', 'Passer au vote');
    } else {
        dock = `${cueMine(view, `${masterName} est hors ligne, tu peux passer au vote à sa place`)}${cmdButton('closeDiscussion', 'Passer au vote')}`;
    }
    return {
        content: `<div class="found-banner">${avatar(view.finder ? ini(view, view.finder.id) : '?', 'avatar avatar-44 gold')}<div><p class="title">${e(finder)} a trouvé</p><p class="sub">${wordSub}</p></div></div>
        <div class="well well-lg mt-14"><p class="label">Discussion, temps indicatif</p>${timerBlock(view, { small: true, urgentAble: false })}<p class="p mt-10">Reprenez le fil des questions. Qui savait déjà ? Qui a orienté ?</p></div>`,
        dock,
        waiting: !can(view, 'closeDiscussion')
    };
}

/* §10 Premier vote : le tap sélectionne, « Voter » envoie (point 6) */
function vote1(envelope, local) {
    const { view } = envelope;
    const finder = view.finder?.name ?? '?';
    const selected = local.v1 !== null ? local.v1 : (typeof view.me.ballot === 'boolean' ? view.me.ballot : null);
    const opt = (value, label, cls) => uiButton('select-v1', label, String(value), `opt ${cls}${selected === value ? ' selected' : ''}`, `<span>${e(label)}</span>${svg('check', 20)}`);
    let dock;
    if (selected === null) {
        dock = cueMine(view, 'Choisis une réponse');
    } else if (view.me.hasVoted && selected === view.me.ballot) {
        dock = cueVoted(view);
    } else {
        dock = cueMine(view, 'Valide ta réponse') + uiButton('confirm-v1', 'Voter');
    }
    return {
        content: `<h1 class="h2">${e(`${finder}, Traître ?`)}</h1>
        <p class="p narrow">Majorité stricte. Si elle est atteinte, la manche s'arrête immédiatement.</p>
        <div class="vote1">${opt(true, 'Oui, Traître', 'opt-yes')}${opt(false, 'Non', 'opt-no')}</div>
        <div class="mt-20">${progress(view, (p) => p.hasVoted, (n, total) => `${n} sur ${total} ont voté`)}</div>`,
        dock
    };
}

/* Ligne de candidat partagée par vote2 et tiebreak. Inerte (div) quand le joueur ne choisit pas. */
function candidateRow(view, c, selected, score, interactive = true) {
    const isCenter = c.id === 'center';
    const label = isCenter ? 'Personne, il n\'y a pas de Traître' : c.name;
    const cls = `cand${isCenter ? ' cand-center' : ''}${selected ? ' selected' : ''}`;
    const inner = isCenter
        ? `<span>${e(label)}</span>${score !== null ? `<span class="score">${score}</span>` : ''}${svg('check', 20)}`
        : `${avatar(ini(view, c.id), 'avatar avatar-40')}<span>${e(c.name)}</span>${score !== null ? `<span class="score">${score}</span>` : ''}${svg('check', 20)}`;
    return interactive ? uiButton('select-v2', label, c.id, cls, inner) : `<div class="${cls}">${inner}</div>`;
}

/* §11 Second vote */
function vote2(envelope, local) {
    const { view } = envelope;
    const chosen = local.v2 ?? (typeof view.me.ballot === 'string' ? view.me.ballot : null);
    const rows = (view.candidates ?? []).map((c) => candidateRow(view, c, chosen === c.id, null)).join('');
    const confirmed = view.me.hasVoted && chosen === view.me.ballot;
    let dock;
    if (chosen === null) {
        dock = cueMine(view, 'Choisis un joueur');
    } else if (confirmed) {
        dock = cueVoted(view);
    } else {
        dock = cueMine(view, 'Valide ton choix') + uiButton('confirm-vote', 'Voter');
    }
    return {
        content: `<h1 class="h2">Qui est le Traître ?</h1>
        <p class="p">Le plus pointé révèle son rôle.</p>
        <div class="rows mt-14">${rows}</div>
        <div class="mt-20">${progress(view, (p) => p.hasVoted, (n, total) => `${n} sur ${total} ont voté`)}</div>`,
        dock
    };
}

/* §11 Égalité */
function tiebreak(envelope, local) {
    const { view } = envelope;
    const decides = can(view, 'tiebreak');
    const finder = view.finder?.name ?? 'Le trouveur';
    const chosen = local.v2;
    const rows = (view.candidates ?? []).map((c) => candidateRow(view, c, decides && chosen === c.id, view.tallies?.[c.id] ?? 0, decides)).join('');
    let dock;
    if (!decides) {
        dock = cueWait(view, view.finder, 'pour départager');
    } else {
        dock = chosen === null ? cueMine(view, 'Choisis un joueur') : cueMine(view, 'Valide ton choix') + uiButton('confirm-vote', 'Départager');
    }
    return {
        content: `<h1 class="h2">Égalité</h1>
        <p class="p">${decides ? 'À toi de départager : le plus pointé révèle son rôle.' : `${e(finder)} départage entre les ex aequo.`}</p>
        <div class="rows mt-14">${rows}</div>`,
        dock,
        waiting: !decides
    };
}

/* §12 Résultat : ce qui a décidé la manche, le Traître et le mot, tous les rôles (point 4) */
function ended(envelope) {
    const { view } = envelope;
    const r = view.result;
    const who = r?.insiderId
        ? `<div class="reveal-who">${avatar(ini(view, r.insiderId), 'avatar avatar-52 gold')}<div><p class="dark-label">Le Traître était</p><p class="reveal-name">${e(playerName(view, r.insiderId))}</p></div></div>`
        : '<div class="reveal-who"><div><p class="dark-label">Le Traître</p><p class="reveal-name">Il n\'y avait pas de Traître</p></div></div>';
    const reveal = `<div class="reveal">${who}<div class="reveal-word"><p class="dark-label">Le mot</p><p class="reveal-word-value">${e(view.word ?? '?')}</p></div></div>`;
    const tallies = view.tallies && (r?.reason === 'vote2' || r?.reason === 'tiebreak') ? Object.entries(view.tallies) : [];
    const max = tallies.reduce((m, [, n]) => Math.max(m, n), 0);
    const pointed = r?.pointed ?? null;
    /* Après un départage, seul le candidat désigné par le trouveur est marqué, sinon le ou les plus pointés */
    const isTop = (id, n) => (pointed !== null ? id === pointed : n === max && n > 0);
    const bars = tallies.length
        ? `<div class="mt-20"><p class="label">Les votes</p>${tallies.map(([id, n]) => `<div class="tally"><div class="tally-row"><span>${e(id === 'center' ? 'Pas de Traître' : playerName(view, id))}${pointed === id ? ' <span class="tally-tag">désigné</span>' : ''}</span><span>${n}</span></div><div class="tally-track"><div class="tally-fill${isTop(id, n) ? ' top' : ''}" style="width:${max > 0 ? Math.round((n / max) * 100) : 0}%"></div></div></div>`).join('')}</div>`
        : '';
    const dock = [
        can(view, 'startRound') ? cmdButton('startRound', 'Rejouer une manche') : '',
        can(view, 'reset') ? cmdButton('reset', 'Retour au salon', {}, 'btn btn-secondary') : ''
    ].filter(Boolean).join('');
    return {
        content: `<h1 class="h-xl">${e(r ? outcomeTitle(r) : 'Fin de partie')}</h1>
        ${r ? `<p class="p story">${e(outcomeStory(view, view.finder?.id ?? null))}</p>` : ''}
        <div class="mt-16">${reveal}</div>
        ${r ? rolesList(view, r) : ''}
        ${bars}`,
        dock: dock ? cueMine(view, 'Relance une manche quand la table est prête') + dock : cueWait(view, hostOf(view), 'pour relancer une manche'),
        waiting: dock === ''
    };
}

/** Tous les rôles, les Citoyens sans histoire regroupés sur une ligne, la carte du centre en variante. */
function rolesList(view, r) {
    const roles = r.roles ?? {};
    const finderId = view.finder?.id ?? null;
    const line = (left, right) => `<div class="roles-row"><span class="roles-name">${left}</span><span class="roles-role">${right}</span></div>`;
    const rows = [];
    const masterId = view.players.find((p) => roles[p.id] === 'master')?.id;
    if (masterId) {
        rows.push(line(e(playerName(view, masterId)), 'Maître du jeu'));
    }
    const insiderId = view.players.find((p) => roles[p.id] === 'insider')?.id;
    if (insiderId) {
        rows.push(line(e(playerName(view, insiderId)), `<strong>${insiderId === finderId ? 'Traître · a trouvé' : 'Traître'}</strong>`));
    }
    if (finderId && roles[finderId] === 'common') {
        rows.push(line(e(playerName(view, finderId)), 'Citoyen · a trouvé'));
    }
    const commons = view.players.filter((p) => roles[p.id] === 'common' && p.id !== finderId);
    if (commons.length) {
        rows.push(line(e(commons.map((p) => p.name).join(', ')), commons.length > 1 ? 'Citoyens' : 'Citoyen'));
    }
    if (r.centerCard) {
        rows.push(line('<em>Carte du centre</em>', e(ROLE_LABELS[r.centerCard])));
    }
    return `<p class="label roles-title">Les rôles</p><div class="roles-list">${rows.join('')}</div>`;
}

const SCREENS = {
    lobby,
    roles,
    word,
    playing,
    discussion,
    vote1,
    vote2,
    tiebreak,
    ended
};

function phaseBar(view) {
    return PHASE_BAR[view.phase] ?? { label: view.phase, rank: '' };
}

/** Présence (lot 3) : pastilles au salon, texte seul en jeu. Un tap ouvre la feuille « À table ». */
function presence(envelope) {
    const { view } = envelope;
    const total = view.players.length;
    const on = view.players.filter((p) => isOnline(envelope, p.id)).length;
    let dots = '';
    if (view.phase === 'lobby') {
        const ordered = [...view.players].sort((a, b) => (isOnline(envelope, a.id) ? 0 : 1) - (isOnline(envelope, b.id) ? 0 : 1));
        const shown = ordered.length > 5 ? ordered.slice(0, 4) : ordered;
        const more = ordered.length > 5 ? `<span class="presence-more">+${ordered.length - 4}</span>` : '';
        dots = `<span class="presence-dots" aria-hidden="true">${shown.map((p) => avatar(ini(view, p.id), `presence-dot${isOnline(envelope, p.id) ? '' : ' off'}`)).join('')}${more}</span>`;
    }
    return `<button type="button" class="presence" data-ui="presence" aria-label="${on} ${on > 1 ? 'joueurs' : 'joueur'} en ligne sur ${total}, voir la table">${dots}<span class="presence-text">${e(presenceText(envelope))}</span></button>`;
}

function presenceText(envelope) {
    const total = envelope.view.players.length;
    const on = envelope.view.players.filter((p) => isOnline(envelope, p.id)).length;
    return on === total ? `${total} en ligne` : `${on} sur ${total} en ligne`;
}

/** Pastille Son (lot 5), chez l'hôte seulement : le son de la partie sort de son téléphone. */
function soundToggle(view, ui) {
    if (!view.me.isHost) {
        return '';
    }
    const on = !ui.muted;
    return `<button type="button" class="sound-toggle${on ? '' : ' off'}" data-ui="mute" role="switch" aria-checked="${on}" aria-label="Son de la partie">${svg(on ? 'speaker' : 'speaker-off', 14)}${on ? 'Son' : 'Son coupé'}</button>`;
}

/** Feuille montante générique (2b, 3b) : voile, poignée, contenu. */
function sheet(label, inner) {
    return `<div class="scrim" data-ui="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${e(label)}"><span class="sheet-handle" aria-hidden="true"></span>${inner}</div>`;
}

/* 2b Confirmation avant reprise */
function claimSheet(view) {
    return sheet('Reprendre la main', `<p class="sheet-eyebrow">Reprendre la main</p>
        <h2 class="sheet-title">${e('Tu deviens l\'hôte')}</h2>
        <ul class="sheet-list"><li>Tu lances la partie et les manches suivantes.</li><li>Tu peux retirer un joueur de la table.</li><li>${e(`${hostName(view)} reste à table et redevient simple joueur à son retour.`)}</li></ul>
        ${cmdButton('claimHost', 'Oui, je prends la main')}${uiButton('claim-cancel', 'Annuler', '', 'btn btn-secondary')}`);
}

/* Confirmation avant d'arrêter la manche : un appui par erreur effacerait la partie de tout le monde */
function resetSheet() {
    return sheet('Retour au salon', `<p class="sheet-eyebrow">Retour au salon</p>
        <h2 class="sheet-title">Arrêter la manche ?</h2>
        <ul class="sheet-list"><li>Les rôles, le mot et les votes sont effacés.</li><li>${e('Tout le monde revient au salon, sans retaper son prénom.')}</li><li>Tu pourras y retirer un joueur absent, puis relancer.</li></ul>
        ${cmdButton('reset', 'Oui, retour au salon')}${uiButton('sheet-close', 'Annuler', '', 'btn btn-secondary')}`);
}

/* 3b À table : rôles publics seulement (Maître, hôte, moi) */
function presenceSheet(envelope) {
    const { view } = envelope;
    const rows = orderedPlayers(envelope).map((p) => {
        const off = !isOnline(envelope, p.id);
        const tags = [
            view.master?.id === p.id ? '<span class="sheet-role">Maître du jeu</span>' : '',
            hostChip(envelope, p),
            p.id === view.me.id ? '<span class="pill-me">Toi</span>' : ''
        ].join('');
        return `<li class="sheet-row">${avatar(ini(view, p.id), `avatar ${off ? 'off' : 'ink'}`)}<div class="row-main"><span class="sheet-name">${e(p.name)}</span>${off ? '<span class="sheet-off">Hors ligne</span>' : ''}</div>${tags}</li>`;
    }).join('');
    return sheet('À table', `<div class="sheet-head"><h2 class="sheet-title">À table</h2><span class="sheet-count">${e(presenceText(envelope))}</span></div>
        <ul class="sheet-rows">${rows}</ul>
        ${canStopRound(view) ? uiButton('reset-ask', 'Retour au salon', '', 'btn btn-outline') : ''}${uiButton('sheet-close', 'Fermer', '', 'btn btn-secondary')}`);
}

/**
 * @param {{ view: any, online: string[], serverTime: number, minPlayers: number, shareUrl: string|null }} envelope
 * @param {{ flipped: boolean, v1: boolean|null, v2: string|null, finderPicking: boolean, kickConfirm: string|null, resetAsk?: boolean, announced?: boolean }} local
 * @param {{ claimSheet: boolean, presenceSheet: boolean, muted: boolean }} [ui] état d'interface qui survit aux phases
 */
export function render(envelope, local, ui = { claimSheet: false, presenceSheet: false, muted: false }) {
    const { view } = envelope;
    const screen = (SCREENS[view.phase] ?? (() => ({ content: '', dock: '' })))(envelope, local, ui);
    let dock = screen.dock ?? '';
    const missing = blockedBy(envelope);
    // Hors salon, la reprise remplace un socle d'attente, jamais l'action propre du joueur ni celle du Maître.
    // Un vote qui n'attend plus que des absents est aussi une attente : seul un nouvel hôte peut en sortir.
    if (view.phase !== 'lobby' && can(view, 'claimHost') && (screen.waiting || missing.length > 0) && !masterCarries(envelope)) {
        dock = claimDock(view, local);
    } else if (canStopRound(view) && missing.length > 0) {
        dock = blockedDock(view, missing);
    }
    // Quand le socle propose la reprise, il porte déjà l'alerte
    const message = dock.includes('data-ui="claim-ask"') ? '' : topMessage(envelope, local);
    let overlay = '';
    if (ui.claimSheet && can(view, 'claimHost')) {
        overlay = claimSheet(view);
    } else if (local.resetAsk && canStopRound(view)) {
        overlay = resetSheet();
    } else if (ui.presenceSheet) {
        overlay = presenceSheet(envelope);
    }
    return {
        phase: screen.phase ?? phaseBar(view),
        bar: `${soundToggle(view, ui)}${presence(envelope)}`,
        content: `${message ? `<div class="msg-slot">${message}</div>` : ''}${screen.content}`,
        dock,
        sheet: overlay
    };
}

/** Écran d'accueil (handoff §1). */
export function renderJoin(error = '', name = '') {
    return {
        phase: null,
        content: `<h1 class="h2 join-title">Qui es-tu ?</h1>
        <p class="lead">Ton prénom s'affiche pour les autres joueurs pendant toute la manche.</p>
        <form id="join-form" data-form="join" autocomplete="off">
            <label class="field-label" for="join-name">Prénom</label>
            <input id="join-name" class="field" type="text" name="name" placeholder="Ton prénom" maxlength="20" required value="${e(name)}" />
            <p class="field-error" role="alert">${e(error)}</p>
        </form>
        <div class="well mt-14"><p>Le premier arrivé devient <strong>hôte</strong> : il lance la partie et gère la table.</p></div>`,
        dock: `<button type="button" class="btn btn-primary" data-submit="join-form">Rejoindre la table</button>`
    };
}

export { SCREENS, svg };
