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
├── docs/           # documentation mkdocs, dont l'architecture et le plan
├── Makefile, pyproject.toml, .pre-commit-config.yaml, .github/
```

Du template, on garde la CLI, les tests, pre-commit, le Makefile, la CI et la documentation. On retire `api/` (FastAPI), le Dockerfile et docker-compose : il n'y a pas de serveur à héberger. La CI et pre-commit sont à étendre à `web/`.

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
2. Importer l'image de carte et la géoréférencer en cliquant 3 points dont on saisit les coordonnées.
3. Placer les bornes en cliquant sur la carte : numéro, type, définition, code à 4 chiffres (proposé au hasard, modifiable).
4. Composer les parcours en ordonnant les bornes, avec la longueur de chacun.
5. Ouvrir les inscriptions, puis attribuer les parcours aux équipes.

Plusieurs courses coexistent, chacune avec ses cartes, bornes, équipes et résultats : le code d'invitation désigne la bonne. Un téléphone peut être inscrit à la course de test et à la vraie ; l'application affiche laquelle est active et sépare leurs données locales. Supprimer une course de test efface tout ce qui en dépend. La carte, les bornes et les parcours ne se modifient plus quand la course est `running`.

## 4. Schéma de la base

```sql
-- Épreuve
create table events (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  invite_code text not null unique,
  status      text not null default 'draft'
              check (status in ('draft', 'open', 'running', 'finished'))
);

-- Carte : image fixe + géoréférencement (pour placer les positions côté admin)
create table maps (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references events on delete cascade,
  image_path text not null,             -- fichier dans Supabase Storage
  width_px   int  not null,
  height_px  int  not null,
  scale      int  not null,             -- 4000 pour 1:4000
  georef     jsonb not null             -- transformation affine lat/lon -> pixels
);

-- Bornes
create table controls (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events on delete cascade,
  number      int  not null,            -- numéro affiché sur le terrain
  kind        text not null default 'control'
              check (kind in ('start', 'control', 'finish')),
  x_px        real not null,            -- position sur la carte
  y_px        real not null,
  description text,                     -- définition du poste
  code_hash   text not null,            -- sha256(id || ':' || code)
  unique (event_id, number)
);

-- Codes en clair, visibles par l'admin uniquement
create table control_secrets (
  control_id uuid primary key references controls on delete cascade,
  code       text not null check (code ~ '^[0-9]{4}$')
);

create table courses (
  id       uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  name     text not null
);

create table course_controls (
  course_id  uuid not null references courses on delete cascade,
  position   int  not null,             -- ordre de passage, départ = 0
  control_id uuid not null references controls on delete cascade,
  primary key (course_id, position)
);

create table teams (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references events on delete cascade,
  name           text not null,
  join_code      text not null unique,
  members        text[] not null default '{}',
  device_user_id uuid references auth.users, -- le téléphone porteur
  course_id      uuid references courses,    -- attribué par l'admin
  unique (event_id, name)
);

-- Validations. L'id est créé par le téléphone : renvoyer ne duplique pas.
create table punches (
  id           uuid primary key,
  team_id      uuid not null references teams on delete cascade,
  control_id   uuid not null references controls,
  code_entered text not null,
  punched_at   timestamptz not null,    -- horloge du téléphone
  received_at  timestamptz not null default now(),
  unique (team_id, control_id)
);

create table positions (
  team_id     uuid not null references teams on delete cascade,
  recorded_at timestamptz not null,
  lat         double precision not null,
  lon         double precision not null,
  accuracy_m  real,
  primary key (team_id, recorded_at)
);

create table admins (
  user_id uuid primary key references auth.users on delete cascade
);

-- Droits -------------------------------------------------------------

-- Accès à l'API ; les lignes visibles sont ensuite filtrées par RLS
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

create function is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from admins where user_id = auth.uid()) $$;

create function my_team() returns setof teams
language sql stable security definer set search_path = public as
$$ select * from teams where device_user_id = auth.uid() $$;

alter table events          enable row level security;
alter table maps            enable row level security;
alter table controls        enable row level security;
alter table control_secrets enable row level security;
alter table courses         enable row level security;
alter table course_controls enable row level security;
alter table teams           enable row level security;
alter table punches         enable row level security;
alter table positions       enable row level security;
alter table admins          enable row level security;

create policy admin_all on events          for all using (is_admin());
create policy admin_all on maps            for all using (is_admin());
create policy admin_all on controls        for all using (is_admin());
create policy admin_all on control_secrets for all using (is_admin());
create policy admin_all on courses         for all using (is_admin());
create policy admin_all on course_controls for all using (is_admin());
create policy admin_all on teams           for all using (is_admin());
create policy admin_all on punches         for all using (is_admin());
create policy admin_all on positions       for all using (is_admin());

create policy team_read on teams for select
  using (device_user_id = auth.uid());
create policy team_read on events for select
  using (id in (select event_id from my_team()));
create policy team_read on maps for select
  using (event_id in (select event_id from my_team()));
create policy team_read on courses for select
  using (id in (select course_id from my_team()));
create policy team_read on course_controls for select
  using (course_id in (select course_id from my_team()));
create policy team_read on controls for select
  using (id in (select control_id from course_controls
                where course_id in (select course_id from my_team())));

create policy team_read on punches for select
  using (team_id in (select id from my_team()));
create policy team_insert on punches for insert
  with check (team_id in (select id from my_team()));
create policy team_read on positions for select
  using (team_id in (select id from my_team()));
create policy team_insert on positions for insert
  with check (team_id in (select id from my_team()));

-- Inscription --------------------------------------------------------

create function create_team(p_invite text, p_name text, p_members text[])
returns teams
language plpgsql security definer set search_path = public as $$
declare
  v_event uuid;
  v_team  teams;
begin
  if auth.uid() is null then raise exception 'non authentifié'; end if;
  select id into v_event from events
   where invite_code = p_invite and status = 'open';
  if v_event is null then raise exception 'inscriptions fermées'; end if;
  insert into teams (event_id, name, members, join_code, device_user_id)
  values (v_event, p_name, p_members,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
          auth.uid())
  returning * into v_team;
  return v_team;
end $$;

-- Reprendre une équipe sur un autre téléphone
create function join_team(p_join_code text)
returns teams
language plpgsql security definer set search_path = public as $$
declare
  v_team teams;
begin
  if auth.uid() is null then raise exception 'non authentifié'; end if;
  update teams set device_user_id = auth.uid()
   where join_code = upper(p_join_code)
  returning * into v_team;
  if v_team.id is null then raise exception 'code inconnu'; end if;
  return v_team;
end $$;
```

Les temps se calculent à partir de `punches` : heure d'arrivée moins heure de départ, mesurées par le même téléphone.

L'image de carte va dans un bucket Storage privé, lisible par les équipes inscrites et l'admin (règle à ajouter sur `storage.objects`).

## 5. Carte et parcours

- **Source** : OpenStreetMap complété par les données IGN (bâti, relief). En campagne, OSM peut être incomplet. Le LiDAR HD de l'IGN couvre la zone (acquis en juin 2022, Licence Ouverte, source à mentionner sur la carte).
- **Outil** : OpenOrienteering Mapper, géoréférencé, puis export en image.
- **Norme** : ISSprOM pour le village, ISOM pour la campagne. Une seule carte pour la V1.
- **Habillage** : triangle de départ, cercles numérotés, double cercle d'arrivée et définitions des postes, dessinés par l'application.
- **Codes de la CO** : lignes du nord, échelle, équidistance des courbes, symboles de parcours en violet, définitions des postes en symboles IOF.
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

La création des courses, des bornes et des parcours se fait dans l'interface admin. Seul le dessin de la carte reste dans OpenOrienteering Mapper.

Le détail des tâches est dans [PLAN.md](PLAN.md).

### Après la V1

| Ordre | Fonction | Ce que ça demande |
|---|---|---|
| 1 | Défis aux bornes | Une colonne `challenge text` dans `controls`, affichée à la validation, disponible hors ligne |
| 2 | Leaderboard d'arrivée | Une vue SQL des temps par équipe, ouverte quand l'épreuve passe à `finished` |
| 3 | Événements plus riches (bonus, pénalités, photo) | À concevoir : règles de temps et validation par l'admin |

Une application native reste hors périmètre, sauf si le suivi écran éteint devient indispensable.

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
