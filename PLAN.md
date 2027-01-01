# Boussole — plan d'implémentation de la V1

Référence : [ARCHITECTURE.md](ARCHITECTURE.md).

Deux pistes avancent en parallèle : le **code** (étapes 0 à 6) et le **terrain** (carte et bornes). Une étape est finie quand son critère « Fini quand » est vérifié.

Une case cochée a été vérifiée en local : tests unitaires, tests des droits sur Supabase local et parcours complet dans Chromium. **Rien n'a encore été essayé sur un vrai téléphone ni en ligne.**

## Étape 0 — Lever les risques sur de vrais téléphones

À faire en premier, dès la mise en ligne : le résultat peut remettre en cause la PWA.

- [x] Squelette [cookiecutter-python](https://github.com/LouisStefanuto/cookiecutter-python/) et PWA dans `web/`.
- [ ] Déployer en HTTPS (voir le README).
- [ ] Essai de 45 min dehors sur au moins un iPhone et un Android : mode avion, écran allumé, appli fermée puis rouverte.
- [ ] Mesurer la consommation de batterie et les trous dans la trace.

**Fini quand** : l'application se rouvre hors ligne et la trace est exploitable sur les deux systèmes. Sinon, réévaluer le suivi ou passer à Capacitor.

## Étape 1 — Base de données

- [x] Schéma et droits dans `supabase/migrations/`, bucket privé, temps réel.
- [x] Tests des droits.
- [x] Course d'exemple (`make demo`).
- [ ] Projet Supabase en ligne, connexions anonymes activées, compte admin.

## Étape 2 — Carte

- [x] Composant de carte : zoom, déplacement, sans rotation.
- [x] Habillage du parcours et définitions.
- [x] Géoréférencement (3 points ou fichier).
- [x] Fond de carte du Crestet généré.
- [ ] Vérifier qu'un point GPS relevé sur place tombe au bon endroit.

## Étape 3 — Course hors ligne

- [x] Départ, validation dans l'ordre, arrivée, chrono.
- [x] Reprise après rechargement, hors ligne.
- [x] Écran verrouillé « de poche » et Wake Lock.

## Étape 4 — Inscription et synchronisation

- [x] Créer ou reprendre une équipe, écran « Prêt ».
- [x] File d'attente, envoi sans doublon au retour du réseau.
- [x] Le téléphone suit seul les changements de l'organisateur avant le départ.
- [x] Session expirée pendant une coupure réseau : la course se termine et remonte.

## Étape 5 — Admin et suivi en direct

- [x] Créer et supprimer une course, carte, bornes, parcours, variantes, affiches.
- [x] Équipes et répartition des parcours.
- [x] Direct : position, trace, avancement, corrections, export CSV.
- [x] Défis aux bornes et classement d'arrivée.
- [ ] Suivre deux vrais téléphones en même temps.

## Étape 6 — Répétition et jour J

- [ ] Répétition sur place sur une course de test, avec 2 équipes, couverture réseau notée à chaque borne.
- [ ] Corriger ce qui a gêné.
- [ ] La veille : réveiller Supabase, vérifier les comptes et les parcours.
- [ ] Le jour même : poser les bornes, faire passer chaque équipe par « Prêt », vérifier les batteries.
- [ ] Après : exporter les résultats, supprimer les positions, ramasser les bornes.

## Piste terrain

| Tâche | Nécessaire pour |
|---|---|
| Fixer la date et le nombre d'équipes | Tout le reste |
| ~~Vérifier les données disponibles (OSM, IGN, LiDAR HD)~~ fait | Carte |
| ~~Générer le fond de carte~~ fait (`make map`) ; le vérifier et le compléter sur place | Répétition |
| Choisir les bornes et composer des parcours équivalents | Répétition |
| Corriger la carte et vérifier les accès sur place | Répétition |
| Imprimer les affiches de borne (numéro et code) | Répétition |
| Prévoir des cartes papier de secours | Jour J |
