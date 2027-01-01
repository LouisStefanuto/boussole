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

## Prepare a race

Set up the map, controls and courses, then brief the teams: follow
[Your first race](https://louisstefanuto.github.io/boussole/race.html).

## Development

```console
uv sync --extra dev
uv run pytest                      # map generator
make test-web                      # unit, database and browser tests (Supabase running)
uv run pre-commit run --all-files
```
