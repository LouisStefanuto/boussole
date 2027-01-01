# Boussole — plan d'implémentation de la V1

Référence : [ARCHITECTURE.md](ARCHITECTURE.md).

Deux pistes avancent en parallèle : le **code** (étapes 0 à 6) et le **terrain** (carte et bornes). Une étape est finie quand son critère « Fini quand » est vérifié.

## Étape 0 — Lever les risques sur de vrais téléphones

À faire en premier : le résultat peut remettre en cause la PWA.

- [ ] Générer le squelette avec [cookiecutter-python](https://github.com/LouisStefanuto/cookiecutter-python/) (`cookiecutter gh:LouisStefanuto/cookiecutter-python`, nom `boussole`) dans un dossier temporaire, puis le reporter à la racine en gardant LICENSE.
- [ ] Retirer `api/`, le Dockerfile et docker-compose ; étendre pre-commit et la CI à `web/`.
- [ ] Projet Vite + React + TypeScript avec `vite-plugin-pwa` dans `web/`, déployé en HTTPS.
- [ ] Page d'essai : Wake Lock, GPS toutes les 15 s, journal dans IndexedDB.
- [ ] Essai de 45 min dehors sur au moins un iPhone et un Android : mode avion, écran allumé, appli fermée puis rouverte.
- [ ] Mesurer la consommation de batterie et les trous dans la trace.

**Fini quand** : l'application se rouvre hors ligne et la trace est exploitable sur les deux systèmes. Sinon, réévaluer le suivi ou passer à Capacitor.

## Étape 1 — Base de données

- [ ] Projet Supabase, connexions anonymes activées.
- [ ] Reporter le schéma dans `supabase/migrations/`, qui devient la référence.
- [ ] Bucket privé pour la carte et règle de lecture sur `storage.objects`.
- [ ] Publier `punches` et `positions` dans `supabase_realtime`.
- [ ] Créer le compte admin et l'ajouter à `admins`.
- [ ] Tests des droits : une équipe ne lit ni les codes en clair, ni les données d'une autre, ni un autre parcours.
- [ ] Données d'exemple (`supabase/seed.sql`) pour développer avant l'éditeur.

**Fini quand** : la migration s'applique sur une base vide, les tests de droits passent et la course d'exemple se charge.

Les codes réels ne vont pas dans git.

## Étape 2 — Carte

- [ ] Composant de carte : image, zoom, déplacement, sans rotation.
- [ ] Habillage : départ, cercles numérotés, arrivée, liaisons, définitions des postes.
- [ ] Géoréférencement : transformation affine à partir de 3 points connus, avec tests.
- [ ] Carte d'exemple pour développer sans attendre la vraie.

**Fini quand** : un parcours d'exemple est lisible sur un petit écran et un point GPS connu tombe au bon endroit.

## Étape 3 — Course hors ligne

- [ ] État de course dans IndexedDB : parcours, validations, heure de départ.
- [ ] Départ, validation dans l'ordre, arrivée.
- [ ] Saisie du code avec clavier numérique et message clair en cas d'erreur.
- [ ] Chrono affiché, juste après fermeture et réouverture.
- [ ] Écran verrouillé « de poche » et Wake Lock.
- [ ] Tests : mauvais code, mauvais ordre, double validation, reprise.

**Fini quand** : un parcours complet se fait en mode avion, avec une fermeture forcée au milieu.

## Étape 4 — Inscription et synchronisation

- [ ] Créer une équipe (code d'invitation, nom, coéquipiers) et information sur le suivi GPS.
- [ ] Reprendre une équipe avec son code.
- [ ] Écran « Prêt » : installation, GPS, carte et parcours en cache.
- [ ] File d'attente des validations et positions, envoi par lots, sans doublon.
- [ ] La course continue si la session expire sans réseau.

**Fini quand** : une course faite hors ligne remonte entièrement au retour du réseau, sans doublon.

## Étape 5 — Admin et suivi en direct

- [ ] Connexion admin sur `/admin`.
- [ ] Créer, lister et supprimer une course, avec confirmation avant suppression.
- [ ] Importer la carte et la géoréférencer en 3 clics.
- [ ] Éditeur de bornes sur la carte : placer, déplacer, décrire, fixer le code et calculer son empreinte.
- [ ] Éditeur de parcours : ordonner les bornes, afficher la longueur.
- [ ] Bloquer la modification d'une course en cours.
- [ ] Choix de la course active sur le téléphone, données locales séparées par course.
- [ ] Vue imprimable des affiches de borne (numéro et code).
- [ ] Liste des équipes, attribution des parcours.
- [ ] Revue des parcours sur la carte, avec longueur de chacun.
- [ ] Carte en direct : dernière position, ancienneté, trace, avancement, temps.
- [ ] Ajouter ou corriger une validation.
- [ ] Changer le statut de l'épreuve ; supprimer les positions après l'épreuve.

**Fini quand** : une course de test est créée de bout en bout dans l'interface, et deux téléphones y sont suivis en direct.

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
| Vérifier les données disponibles (OSM, IGN, LiDAR HD) | Carte |
| Dessiner la carte dans OpenOrienteering Mapper | Répétition |
| Choisir les bornes et composer des parcours équivalents | Répétition |
| Corriger la carte et vérifier les accès sur place | Répétition |
| Imprimer les affiches de borne (numéro et code) | Répétition |
| Prévoir des cartes papier de secours | Jour J |

## Ordre et dépendances

```
0 ─▶ 1 ─▶ 3 ─▶ 4 ─▶ 5 ─▶ 6
     └──▶ 2 ──┘          ▲
terrain ─────────────────┘
```
