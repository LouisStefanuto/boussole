# Boussole — architecture cible

Course d'orientation entre amis, sans matériel : les téléphones affichent la carte et valident les bornes.

## 1. Besoin et cadre

Organiser une course d'orientation entre amis sans matériel de CO (ni bippers ni bornes électroniques), et sans payer de serveur ou de VM.

**Joueurs**

- créer une équipe ou la rejoindre ;
- voir les bornes sur une carte qui a le rendu d'une carte de CO ;
- une carte qui ne suit pas le joueur : c'est à lui de savoir où il est ;
- valider une borne avec un code à 4 chiffres ;
- voir son temps en direct.

**Admin**

- créer des courses depuis l'interface (par exemple une course de test et la vraie) ;
- revoir les équipes et les parcours (différents mais équivalents) ;
- suivre en direct l'avancement et la position des équipes.

**Plus tard** : leaderboard, événements et défis à certaines bornes.

### Décisions

| Sujet | Décision |
|---|---|
| Lieu | Le Crestet (Ardèche), village et campagne |
| Téléphones | Un seul par équipe |
| Application | PWA (site installable), utilisable hors ligne |
| Backend | Supabase, offre gratuite (Postgres, Auth, Realtime) |
| Hébergement | Vercel ou Cloudflare Pages, offre gratuite |
| Suivi des positions | Inclus dans la V1, au mieux (voir §6) |
| Taille (hypothèse) | Une dizaine d'équipes au maximum |

### Hébergement : options envisagées

| Option | Verdict |
|---|---|
| Hébergeur gratuit + base SQL | **Retenu** (Vercel ou Cloudflare Pages, Supabase) |
| Tout en local sur le téléphone, avec remontée | **Retenu** pour la course (PWA hors ligne) |
| Claude artifact | Écarté pour la course : pas de géolocalisation proposée, données liées à des comptes Claude |
| Tailscale pour tout le monde | Écarté : une installation par personne, un ordinateur allumé comme serveur, et il faut toujours du réseau |

## 2. Vue d'ensemble

```
┌─ Téléphone d'équipe (PWA) ──┐           ┌─ Supabase ───────────────┐
│ carte + parcours en cache   │   sync    │ Postgres + droits (RLS)  │
│ chrono, saisie des codes    │ ────────▶ │ Auth anonyme (équipes)   │
│ GPS (jamais affiché)        │ si réseau │ Auth e-mail (admin)      │
│ file d'attente (IndexedDB)  │ ◀──────── │ Storage (image de carte) │
└─────────────────────────────┘           └────────────┬─────────────┘
                                                       │ Realtime
                                          ┌────────────▼─────────────┐
                                          │ /admin : équipes,        │
                                          │ parcours, suivi en direct│
                                          └──────────────────────────┘
```

Proposition technique : Vite, React, TypeScript, `vite-plugin-pwa`, `supabase-js`.

Règle principale : **la course ne dépend jamais du réseau**. Toute action est d'abord écrite sur le téléphone, puis envoyée.

### Structure du dépôt

Le dépôt part du template [cookiecutter-python](https://github.com/LouisStefanuto/cookiecutter-python/). C'est un squelette de paquet Python : il fournit la base commune et l'outillage, l'application reste en TypeScript.

```
boussole/
├── src/boussole/   # outillage Python (CLI Typer) : fond de carte LiDAR, géoréférencement
├── tests/          # tests Python (pytest)
├── web/            # PWA joueurs et admin (Vite, React, TypeScript)
├── supabase/       # migrations SQL et données d'exemple
├── docs/           # documentation mkdocs
├── Makefile, pyproject.toml, .pre-commit-config.yaml, .github/
```

Du template, on garde la CLI, les tests, pre-commit, le Makefile, la CI et la documentation. On retire `api/` (FastAPI), le Dockerfile et docker-compose : il n'y a pas de serveur à héberger.

## 3. Déroulé

1. **Avant** : l'admin crée la course dans l'interface, importe la carte, place les bornes et compose les parcours (voir « Création d'une course »).
2. **Inscription** : le porteur ouvre le lien, saisit le code d'invitation, crée l'équipe et liste les coéquipiers.
3. **Préparation** (avec réseau) : installation de la PWA, autorisation GPS, téléchargement de la carte et du parcours. Un écran « Prêt » le confirme.
4. **Départ** : saisie du code de la borne de départ, le chrono démarre et la carte s'affiche.
5. **Course** : les bornes se valident dans l'ordre du parcours ; le temps écoulé reste affiché.
6. **Arrivée** : saisie du code d'arrivée, le chrono s'arrête.

**Changement de téléphone** (panne, batterie) : le nouveau téléphone rejoint l'équipe avec son code et récupère les validations déjà synchronisées. Celles restées sur l'ancien sont à rattraper par l'admin.

### Création d'une course (admin)

Dans ce document et dans la base, une **course** est une épreuve (table `events`) et un **parcours** est un ordre de bornes (table `courses`).

1. Créer la course : nom et code d'invitation.
2. Choisir la zone sur le plan IGN : la carte est générée dans le navigateur. Ou importer une image et la géoréférencer en cliquant 3 points dont on saisit les coordonnées.
3. Placer les bornes en cliquant sur la carte : numéro, type, définition, code à 4 chiffres (proposé au hasard, modifiable).
4. Composer les parcours en ordonnant les bornes, avec la longueur de chacun.
5. Ouvrir les inscriptions, puis attribuer les parcours aux équipes.

Plusieurs courses coexistent, chacune avec ses cartes, bornes, équipes et résultats : le code d'invitation désigne la bonne. Un téléphone peut être inscrit à la course de test et à la vraie ; l'application affiche laquelle est active et sépare leurs données locales. Supprimer une course de test efface tout ce qui en dépend. La carte, les bornes et les parcours ne se modifient plus quand la course est `running`.

## 4. Schéma de la base

La référence est la migration [supabase/migrations](supabase/migrations/20270101000000_init.sql).

| Table | Contenu |
|---|---|
| `events` | Une course : nom, code d'invitation, état (`draft`, `open`, `running`, `finished`), téléphone de l'organisateur |
| `maps` | Image (bucket privé `maps`), dimensions, échelle, géoréférencement |
| `controls` | Bornes : numéro, type, position sur la carte, définition, défi, empreinte du code |
| `control_secrets` | Codes en clair, lisibles par l'admin seul ; un déclencheur calcule l'empreinte |
| `courses`, `course_controls` | Parcours et ordre des bornes |
| `teams` | Équipe, coéquipiers, code de reprise, téléphone porteur, parcours attribué |
| `punches`, `positions` | Validations et positions, envoyées sans doublon possible |
| `admins` | Comptes organisateurs |

**Droits** (RLS, vérifiés par `web/test/db.test.ts`) : une équipe lit son parcours et ses propres données, et n'écrit que des validations de son parcours et ses positions. L'inscription et la reprise passent par les fonctions `create_team` et `join_team`, le classement par `leaderboard` (course terminée). Quand une course est `running`, carte, bornes et parcours sont figés.

Les temps se calculent à partir de `punches` : arrivée moins départ, mesurés par le même téléphone.

## 5. Carte et parcours

- **Génération** : l'admin (`web/src/admin/mapgen/`), ou `boussole map` en ligne de commande, compose le fond à partir du LiDAR HD de l'IGN (courbes à 5 m, végétation) et d'OpenStreetMap (bâti, chemins, eau), et produit le géoréférencement. Une carte dessinée dans OpenOrienteering Mapper peut aussi être importée, en saisissant 3 points.
- **Norme** : le rendu reprend les couleurs de la CO sans respecter strictement ISOM ou ISSprOM. Les définitions des postes sont en texte, pas en symboles IOF.
- **Limites** : la végétation vient des hauteurs mesurées en juin 2022 et les murs ou clôtures absents d'OpenStreetMap manquent. Vérification sur place obligatoire.
- **Habillage** : triangle de départ, cercles numérotés, double cercle d'arrivée et définitions des postes, dessinés par l'application.
- **Codes de la CO** : lignes du nord, échelle, équidistance des courbes, symboles de parcours en violet.
- **Affichage joueur** : zoom et déplacement au doigt, aucun point GPS, aucune rotation automatique.
- **Équité** : mêmes bornes pour tous, ordre différent par parcours (boucles permutées).
- **Repérage** : tester chaque borne sur place, avec son code affiché.

## 6. Suivi des positions

Le téléphone relève sa position toutes les 15 s environ, la met en file et l'envoie par lots. L'admin voit sur la carte de CO la dernière position de chaque équipe, son ancienneté et sa trace, ainsi que son avancement (bornes validées, temps écoulé).

**Limite** : une PWA n'enregistre plus de façon fiable quand l'écran est éteint ou l'application en arrière-plan. En conséquence :

- l'application garde l'écran allumé (Wake Lock) ; sur iPhone, une PWA installée demande une version récente d'iOS, à tester sur les appareils réels ;
- un écran verrouillé « de poche » évite les fausses manipulations ;
- le porteur prévoit une batterie externe ;
- sans réseau, les positions arrivent plus tard : le direct a des trous, la trace finale reste complète tant que l'application est restée ouverte.

Si un suivi écran éteint devient nécessaire, il faudra une application native (par exemple avec Capacitor), plus lourde à distribuer.

Les joueurs sont prévenus du suivi à l'inscription, et les positions sont supprimées après l'épreuve.

## 7. Contenu de la V1

Dans l'ordre de réalisation :

1. **Socle** : projet PWA, Supabase, schéma, déploiement.
2. **Carte** : carte du Crestet, affichage avec zoom et habillage du parcours.
3. **Course hors ligne** : départ, validation des bornes, chrono, reprise après fermeture.
4. **Inscription** : créer une équipe, la reprendre, préparer la course.
5. **Synchronisation** : file d'attente et envoi idempotent.
6. **Suivi** : GPS, Wake Lock, vue admin en direct.
7. **Admin** : création des courses (carte, bornes, parcours), équipes, attribution et revue des parcours, correction des validations.
8. **Répétition** sur place.

La création des courses, des bornes et des parcours se fait dans l'interface admin. Le fond de carte se génère dans l'admin.

Le détail et l'avancement sont dans [PLAN.md](PLAN.md). Les défis aux bornes et le classement d'arrivée, d'abord prévus après la V1, sont déjà inclus.

### Après la V1

Événements plus riches (bonus, pénalités, photo) : règles de temps à concevoir. Une application native reste hors périmètre, sauf si le suivi écran éteint devient indispensable.

## 8. Risques et vérifications

| Risque | Parade |
|---|---|
| Réseau mobile faible | Fonctionnement hors ligne ; tester la couverture au repérage |
| Projet Supabase gratuit [mis en pause après une semaine d'inactivité](https://supabase.com/kb/faqs/platform/free-project-pausing) | Le réveiller la veille |
| Cache de la PWA perdu | Installer l'application et ouvrir l'écran « Prêt » le jour même |
| Triche : les empreintes des codes à 4 chiffres se devinent par essais | Accepté entre amis |
| Code de reprise partagé | Il déplace l'équipe sur le nouveau téléphone : le garder dans l'équipe |
| Sécurité sur les routes | Parcours à l'écart de la route passante, numéro de l'organisateur dans l'application |
| Terrains privés | Poser les bornes sur l'espace public ou avec accord |
