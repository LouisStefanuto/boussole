# boussole

Course d'orientation entre amis, sans matériel : les téléphones affichent la
carte et valident les bornes avec des codes à 4 chiffres.

- **Joueurs** (`/`) : une PWA qui fonctionne hors ligne pendant la course.
- **Organisateur** (`/#/admin`) : courses, carte, bornes, parcours, équipes, suivi en direct, affiches.
- **Backend** : Supabase (Postgres, Auth, Storage, Realtime). Aucun serveur à héberger.

Conception : [ARCHITECTURE.md](ARCHITECTURE.md). Avancement : [PLAN.md](PLAN.md).

## Essayer en local

Il faut Node 24+, [uv](https://docs.astral.sh/uv/) et Docker (ou OrbStack).

```console
make web-install
make db-start                      # Supabase local
cp web/.env.example web/.env.local # y coller ANON_KEY (npx supabase status -o env)
make map                           # carte du Crestet
make demo                          # compte admin et course « TEST »
make dev
```

`make demo` affiche les identifiants et les codes des bornes. Ses bornes sont
fictives : elles servent seulement à essayer.

Sur un téléphone, le GPS, le hors ligne et l'écran allumé exigent HTTPS :
essaie-les sur la version déployée.

## Mettre en ligne (offres gratuites)

1. **Supabase** : créer un projet (région Europe), puis dans *Authentication*,
   activer les connexions anonymes (*Anonymous sign-ins*).
2. Envoyer le schéma :
   ```console
   npx supabase login
   npx supabase link --project-ref <ref-du-projet>
   npx supabase db push
   ```
3. **Compte organisateur** : *Authentication > Users > Add user*, puis dans
   l'éditeur SQL :
   ```sql
   insert into admins select id from auth.users where email = 'toi@exemple.fr';
   ```
4. **Vercel** (ou Cloudflare Pages) : importer le dépôt avec `web` comme dossier
   racine, commande `npm run build`, sortie `dist`, et les variables
   `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (clé publique *anon* ou
   *publishable*, jamais la clé secrète).

## Préparer une course

1. Dans l'admin : créer la course.
2. Onglet *Carte* : chercher le lieu, cliquer deux coins opposés, *Générer la
   carte*, vérifier puis enregistrer (France métropolitaine, 3 km de côté au
   plus). Une image faite ailleurs peut aussi être importée.
3. Onglet *Bornes* : un clic par borne ; ajuster définition, code et défi.
4. Onglet *Parcours* : créer un parcours, puis générer les variantes.
5. Onglet *Affiches* : imprimer et poser les bornes.
6. Passer la course à *Inscriptions ouvertes* et partager le lien.
7. Quand les équipes sont inscrites : *Équipes > Répartir les parcours*.
8. Le jour J : *Course en cours* (carte et parcours sont alors figés), puis *Terminée*.

Chaque équipe installe l'application (« Ajouter à l'écran d'accueil »), l'ouvre
avec du réseau et attend l'indication **Prêt ✓**.

La veille, réveiller le projet Supabase : l'offre gratuite le met en pause après
une semaine sans activité.

## Développement

```console
uv sync --extra dev
uv run pytest        # générateur de carte
make test-web        # tests unitaires, droits et navigateur (Supabase démarré)
uv run pre-commit run --all-files
```
