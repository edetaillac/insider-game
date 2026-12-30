---
date: 2026-12-30
contexte: Fusionner la révélation du rôle et du mot, pour que chacun ne retourne qu'une carte par manche
statut: validé le 30/12/2026
---

# Carte unique, rôle et mot ensemble

## Intention

Que tout le monde manipule son téléphone au même moment quand le mot est dévoilé, sans que rien ne désigne le Traître.

## Objectifs et limites

- Un seul retournement de carte par manche
- Le Maître garde le choix libre du mot et le tirage au hasard
- Règles, votes et fins de manche inchangés
- À éviter : un écran, un texte ou une durée qui distingue le Traître d'un Citoyen

## Approches

- A, retenue : le Maître choisit le mot d'abord, puis une seule carte pour tous. Garde le mot libre
- B : mot tiré au lancement. Une étape de moins, mais le Maître ne peut plus écrire son mot
- Garder deux phases et seulement verrouiller le chrono : ne répond pas à la demande

## Déroulé

1. L'hôte lance la partie, les rôles sont tirés
2. Le Maître voit "Tu es le Maître, choisis le mot" (saisie ou tirage). Les autres voient qui choisit et posent leur téléphone
3. Tous ont la même carte face cachée, puis touchent "J'ai regardé"
4. Le Maître ou l'hôte lance le chrono

| Rôle | Contenu de la carte |
|---|---|
| Maître | Maître, le mot, sa consigne |
| Traître | Traître, le mot, sa consigne |
| Citoyen | Citoyen, "Tu ne connais pas le mot", sa consigne |

La carte se referme après 5 secondes et peut être retournée de nouveau jusqu'au lancement du chrono. Les trois faces gardent la même silhouette. La barre de phase reste à 6 étapes : "Choix du mot" puis "Les cartes".

## Verrou du chrono (proposé, à confirmer)

"Lancer le chrono" ne s'active que lorsque tous les joueurs connectés ont touché "J'ai regardé". Un joueur hors ligne ne bloque pas la table. La présence n'est connue que de la table, le verrou se place donc là et pas dans le moteur.

## Laissé à l'implémentation

- Noms internes des phases
- Suppression de `seenRole`, devenu inutile
- Textes exacts de la carte et mise en page
- Mise à jour des tests et ajout d'une décision D9 dans l'ADR 0001, qui révise D6
