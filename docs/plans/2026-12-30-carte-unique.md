# Carte unique Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une seule carte par manche (rôle et mot), et un chrono qui attend que tous les joueurs connectés aient regardé.

**Architecture:** La phase moteur `roles` devient le seul choix du mot (sans accusé `seen`), la phase `word` porte l'unique carte. Le verrou dépend de la présence, il vit donc dans `src/server/table.js`, comme `claimHost`.

**Tech Stack:** Node 24, ESM, `node --test`, socket.io, rendu client en JS pur.

**Spec:** `docs/specs/2026-12-30-carte-unique-design.md`

## Global Constraints

- Aucun écran, texte ou durée ne distingue le Traître d'un Citoyen avant le retournement
- La carte se referme après 5 s (`AUTOHIDE_MS`, inchangé)
- Les règles, votes et fins de manche ne changent pas
- Aucune dépendance ajoutée
- Textes en français, tutoiement, pas de tiret cadratin
- `make check` (tests, lint, typecheck) passe à la fin de chaque tâche
- Commits préfixés, terminés par `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`

## Review Focus

- Un téléphone verrouillé puis reconnecté pendant la carte : le verrou doit se réappliquer (tâche 2)
- Le dernier retardataire se déconnecte : le lancement doit se débloquer sans autre action (tâche 2)
- L'hôte non Maître lance alors qu'il manque un accusé : refus `NOT_YET`, la phase ne bouge pas (tâche 2)
- Mot de 40 caractères avec la mention du rôle : la carte ne doit pas déborder sur petit écran (tâche 1, contrôle visuel)
- Longueur des consignes Traître et Citoyen : même silhouette de carte (tâche 1)

---

### Task 1: Carte unique (moteur et écrans)

**Files:**
- Modify: `src/engine/game.js`, `src/engine/types.js`, `src/server/table.js`, `public/js/render.js`, `public/js/dom.js`, `docs/adr/0001-regles-du-jeu.md`
- Test: `test/engine/{seen,transitions,view}.test.js`, `test/server/table.test.js`, `test/client/{render,dom}.test.js`

**Interfaces:**
- Produces: phase `{ name: 'roles' }` (sans `seen`), phase `{ name: 'word', seen }` inchangée ; la commande `seenRole` n'existe plus ; `seenWord` est le seul accusé

- [ ] **Step 1: Adapter les tests moteur et table**

Dans `seen.test.js`, remplacer les tests sur `seenRole` :

```js
test('startRound ouvre le choix du mot sans accusé, setWord ouvre la carte avec seen vide', () => {
    const ctx = started(4, NO_VARIANT);
    assert.deepEqual(ctx.game.phase, { name: 'roles' });
    const inWord = run(ctx.game, ctx.deps, { type: 'setWord', actor: ctx.master, word: 'Lune' });
    assert.deepEqual(inWord.phase, { name: 'word', seen: {} });
});
```

Reporter sur `seenWord` les assertions d'idempotence, de disparition des actions et de `hasSeen` dans la vue. `seenRole` devient `INVALID_ARGUMENT` (commande inconnue), moteur et table.
Retirer `seenRole` de `transitions.test.js` (échantillon et liste triée) et de `view.test.js:41` (actions du Maître : `drawWord`, `setWord`, plus `reset` s'il est hôte).

- [ ] **Step 2: Adapter les tests client**

```js
test('choix du mot : le Maître a le formulaire sans carte préalable', () => {
    const r = out(envelope({ phase: 'roles', master: 'b', me: 'b', role: 'master', actions: ['setWord', 'drawWord'] }));
    assert.match(r.content, /Tu es le Maître, choisis le mot/);
    assert.match(r.content, /data-form="setWord"/);
    assert.doesNotMatch(r.content, /class="card"/);
});

test('carte unique : rôle et mot, ou rôle et phrase neutre', () => {
    const t = out(envelope({ phase: 'word', master: 'a', me: 'b', role: 'insider', word: 'Château' }));
    assert.match(t.content, /Tu es Traître/);
    assert.match(t.content, /Château/);
    const c = out(envelope({ phase: 'word', master: 'a', me: 'b', role: 'common' }));
    assert.match(c.content, /Tu es Citoyen/);
    assert.match(c.content, /Tu ne connais pas le mot/);
    assert.match(c.content, /data-key="Ta carte"/);
});
```

Le test "point 5 : la carte du Citoyen et du Maître" passe en `phase: 'word'`. "point 2 : attente du mot" reste tel quel.
Dans `dom.test.js` :

```js
assert.equal(roleHint('common', false), 'Trouve le mot avec les autres, puis démasque le Traître.');
for (const variant of [true, false]) {
    assert.ok(Math.abs(roleHint('insider', variant).length - roleHint('common', variant).length) <= 8);
}
assert.equal(PHASE_BAR.roles.label, 'Choix du mot');
assert.equal(PHASE_BAR.word.label, 'Les cartes');
assert.equal(PHASE_BAR.rolesWord, undefined);
```

- [ ] **Step 3: Vérifier l'échec**

Run: `npm test`. Expected: FAIL sur les tests modifiés.

- [ ] **Step 4: Moteur et table**

Supprimer `seenRole` de `PHASES_BY_COMMAND`, `canAct`, `allowedActions`, `HANDLERS`, `types.js` et `CLIENT_COMMANDS`. `startRound` renvoie `phase: { name: 'roles' }`.

- [ ] **Step 5: Écrans**

- `roles()` : plus de carte ni de progression. Si `can(view, 'setWord')` : formulaire actuel, titre "Tu es le Maître, choisis le mot" (la pastille "Tu mènes la manche" reste). Sinon : écran d'attente actuel
- `word()` : face avant "Ta carte" ; dos `over: 'Tu es ' + ROLE_LABELS[role]`, `secret` = mot ou "Tu ne connais pas le mot", `text` = `roleHint(role, traitorOptional)`
- `ROLE_HINTS.common` : "Trouve le mot avec les autres, puis démasque le Traître."
- `PHASE_BAR` : `roles` = "Choix du mot" 1/6, `word` = "Les cartes" 2/6, supprimer `rolesWord` et son cas dans `phaseBar()`

- [ ] **Step 6: ADR**

Ajouter D9 (30/12/2026) dans l'ADR 0001 : carte unique, révise D6 et la phrase de D7 sur l'attente du mot.

- [ ] **Step 7: Vérifier**

Run: `make check`. Expected: tout passe.
Contrôle visuel : `make dev`, deux onglets, mot de 40 caractères, largeur 320 px. La carte ne déborde pas.

- [ ] **Step 8: Commit** : `feat: une seule carte pour le rôle et le mot`

### Task 2: Verrou du chrono

**Files:**
- Modify: `src/server/table.js`, `public/js/render.js`, `docs/adr/0001-regles-du-jeu.md`
- Test: `test/server/table.test.js`, `test/server/helpers.js`, `test/server/timeout.test.js`, `test/client/render.test.js`

**Interfaces:**
- Consumes: phase `word` avec `seen`, commande `seenWord`
- Produces: `dispatch(actor, { type: 'startTimer' })` renvoie `NOT_YET` tant qu'un joueur connecté n'a pas d'accusé ; `snapshot()` retire alors `startTimer` de `view.actions`

- [ ] **Step 1: Tests table**

```js
test('startTimer attend les joueurs connectés, pas les absents', () => {
    const { t } = table();
    const players = joinAll(t, ['Alice', 'Bob', 'Carol', 'Dan']);
    players.forEach((p, i) => t.connect(p.playerId, `s${i}`));
    const [a, , , d] = players;
    t.dispatch(a.playerId, { type: 'startRound' });
    const master = t.game.players.find((p) => t.game.roles?.[p.id] === 'master');
    t.dispatch(master.id, { type: 'setWord', word: 'Lune' });
    players.slice(0, 3).forEach((p) => t.dispatch(p.playerId, { type: 'seenWord' }));
    assert.equal(t.dispatch(a.playerId, { type: 'startTimer' }).error, 'NOT_YET');
    assert.equal(t.game.phase.name, 'word');
    assert.ok(!t.snapshot(a.playerId).view.actions.includes('startTimer'));
    t.disconnect(d.playerId, 's3');
    assert.ok(t.snapshot(a.playerId).view.actions.includes('startTimer'), 'absent : débloqué');
    t.connect(d.playerId, 's3bis');
    assert.equal(t.dispatch(a.playerId, { type: 'startTimer' }).error, 'NOT_YET', 'retour : reverrouillé');
    t.dispatch(d.playerId, { type: 'seenWord' });
    assert.equal(t.dispatch(a.playerId, { type: 'startTimer' }).ok, true);
});
```

Dans `helpers.js` (`playToVote1`), `timeout.test.js` et les tests table où des joueurs sont connectés (dont "claimHost débloque une manche en cours") : chaque joueur connecté envoie `seenWord` avant `startTimer`.

- [ ] **Step 2: Test client**

```js
test('verrou : le lanceur voit combien manquent, bouton inactif', () => {
    const env = envelope({ phase: 'word', master: 'c', me: 'a', role: 'common' });
    env.view.players[1].hasSeen = false;
    const r = out(env);
    assert.match(r.dock, /1 joueur n&#39;a pas encore regardé/);
    assert.match(r.dock, /btn-disabled[^>]*>Lancer le chrono/);
    const other = out(envelope({ phase: 'word', master: 'c', me: 'b', role: 'common' }));
    assert.match(other.dock, /dock-wait/);
});
```

- [ ] **Step 3: Vérifier l'échec** : `npm test`, FAIL sur les nouveaux tests

- [ ] **Step 4: Table**

Ajouter `function waitingForCard(): boolean` (phase `word` et un id de `online()` absent de `phase.seen`). `dispatch` refuse `startTimer` avec `fail('NOT_YET', ...)` seulement si le moteur l'aurait accepté (un Citoyen non hôte reçoit toujours `FORBIDDEN`). `snapshot` filtre `startTimer`.

- [ ] **Step 5: Écran**

Dans `word()`, après son propre accusé, pour le Maître ou l'hôte sans `startTimer` : note "N joueur(s) n'a/n'ont pas encore regardé" (joueurs en ligne sans `hasSeen`) et `disabledButton('Lancer le chrono', même texte)`. Quand `startTimer` est permis, la note "Lance le chrono quand tout le monde a regardé." est supprimée. Ce joueur n'est pas en `waiting`.

- [ ] **Step 6: ADR** : compléter D9 avec le verrou et retirer de D6 l'effet de "Le chrono reste lançable par l'hôte sans attendre tout le monde" (noter qu'il est révisé)

- [ ] **Step 7: Vérifier** : `make check`, tout passe

- [ ] **Step 8: Commit** : `feat: le chrono attend que tous les joueurs connectés aient regardé`
