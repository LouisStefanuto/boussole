# boussole

Orienteering races between friends, with no equipment to buy: phones display the
map and validate controls with 4-digit codes.

- **Players** (`/`): an installable web app (PWA) that works offline during the race.
- **Organiser** (`/#/admin`): races, map, controls, courses, teams, live tracking, posters.
- **Backend**: Supabase (Postgres, Auth, Storage, Realtime). No server to host.

> [!NOTE]
> The app's interface is in **French**: this guide quotes button and tab names as
> they appear on screen, with a translation. The map generator only covers
> **mainland France**; elsewhere, you can import your own map image.

This tutorial takes you from a fresh clone to your first race:

1. [Try it locally](#try-it-locally)
2. [Deploy it](#deploy-it)
3. [Prepare a race](#prepare-a-race)

<!-- --8<-- [start:local] -->
## Try it locally

### Prerequisites

- [Git](https://git-scm.com/) and `make`
- [Node.js](https://nodejs.org/) 24 or later
- [uv](https://docs.astral.sh/uv/), to run the Python map generator
- [Docker](https://www.docker.com/) (or [OrbStack](https://orbstack.dev/)), running

### Install and run

1. Clone the repository and install the web dependencies:
   ```console
   git clone https://github.com/LouisStefanuto/boussole.git
   cd boussole
   make web-install
   ```
2. Start a local Supabase (the first run downloads several Docker images):
   ```console
   make db-start
   ```
3. Configure the web app:
   ```console
   cp web/.env.example web/.env.local
   npx supabase status -o env
   ```
   Copy the value of `ANON_KEY` into `VITE_SUPABASE_ANON_KEY` in `web/.env.local`.
4. Generate the sample map (the village of Le Crestet), then create a demo
   organiser account and race:
   ```console
   make map
   make demo
   ```
   `make demo` prints the organiser's e-mail and password, the race code (`TEST`)
   and the code of each control. These controls are made up: they are only there
   to try the app.
5. Start the app:
   ```console
   make dev
   ```
   Open the URL it prints: you are on the player side. Add `/#/admin` to the URL
   to reach the organiser side.

> [!NOTE]
> On a phone, GPS, offline mode and keeping the screen on require HTTPS: test
> those on a deployed version.
<!-- --8<-- [end:local] -->

<!-- --8<-- [start:deploy] -->
## Deploy it

The free plans of Supabase and Vercel (or Cloudflare Pages) are enough. Run the
commands below from your clone of the repository.

1. **Create a Supabase project**, then enable *Anonymous sign-ins* in
   *Authentication*: players use the app without an account.
2. **Push the database schema**:
   ```console
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```
3. **Create your organiser account**: *Authentication > Users > Add user*, then
   grant it admin rights in the SQL editor:
   ```sql
   insert into admins select id from auth.users where email = 'you@example.com';
   ```
4. **Deploy the web app** on Vercel or Cloudflare Pages: import your fork of the
   repository with these settings.

   | Setting | Value |
   |---|---|
   | Root directory | `web` |
   | Build command | `npm run build` |
   | Output directory | `dist` |
   | `VITE_SUPABASE_URL` | your project URL |
   | `VITE_SUPABASE_ANON_KEY` | the public *anon* or *publishable* key |

> [!WARNING]
> Never use the Supabase *secret* key in the web app: anyone could read it.
<!-- --8<-- [end:deploy] -->

<!-- --8<-- [start:race] -->
## Prepare a race

Open `/#/admin` on your site and sign in with your organiser account.

1. **Create the race**: under *Nouvelle course* (new race), enter a name and click
   *Créer la course*.
2. **Map**: in the *Carte* tab, search for the place, click two opposite corners
   of the area (3 km per side at most), click *Générer la carte*, check the result
   and click *Enregistrer la carte* (save). To use your own image instead, open
   *Importer une image à la place*.
3. **Controls**: in the *Bornes* tab, click the map to add the start, the finish,
   then each control. Give every control a description and check its code.
4. **Courses**: in the *Parcours* tab, click *Nouveau parcours*, then *Générer des
   parcours équivalents* to get variants with the same controls in another order.
5. **Posters**: in the *Affiches* tab, print one poster per control and place them
   on site. Check each spot: the generated map can be wrong or out of date.
6. **Open registration**: set *État* (status) to *Inscriptions ouvertes* and share
   the registration link.
7. **Assign courses**: once the teams have registered, go to *Équipes* and click
   *Répartir les parcours*.
8. **Race day**: set the status to *Course en cours* (running). The map and the
   courses are now frozen. Follow the teams in the *Direct* tab, and set the
   status to *Terminée* (finished) at the end.

### What to tell the teams

One phone per team. Before the start, while it still has network:

> [!IMPORTANT]
> Install the app **before** creating the team, and always open it from the home
> screen.

1. Open the registration link and add the app to the home screen.
2. Open the app from the home screen and create the team (*Créer une équipe*)
   with the race code, found at the end of the registration link.
3. Follow the checklist until it shows **Prêt** (ready).

During the race, keep the app open and bring a spare battery. The organiser sees
each team's position.

> [!TIP]
> A free Supabase project is paused after a week without activity: wake it up
> the day before the race.
<!-- --8<-- [end:race] -->

## Development

```console
uv sync --extra dev
uv run pytest                      # map generator
make test-web                      # unit, database and browser tests (Supabase running)
uv run pre-commit run --all-files
```
