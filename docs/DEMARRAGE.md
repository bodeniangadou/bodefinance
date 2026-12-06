# Démarrage

## 1. Essayer tout de suite (sans base de données)
    npm install
    npm run dev
Ouvrez http://localhost:3000. Créez vos comptes dans **Comptes**, puis ajoutez des opérations dans **Opérations**.

## 2. Créer le projet Supabase (nouveau projet)
1. supabase.com > **New project**.
2. **SQL Editor** > New query : collez TOUT le fichier `supabase/migrations/0001_init.sql` > **Run** (une seule fois).
3. **Authentication > Sign In / Providers** : désactivez **Allow new users to sign up** et les connexions anonymes.
4. **Authentication > Users > Add user** : votre email + mot de passe long, cochez **Auto Confirm User**.
5. **SQL Editor** : déclarez-vous propriétaire (remplacez l'email) :

       insert into app_owner (user_id) select id from auth.users where email = 'VOTRE_EMAIL';

   Le résultat doit être « 1 row ».
6. **Authentication > URL Configuration** : Site URL `http://localhost:3000`, Redirect URL `http://localhost:3000/auth/callback`.
7. Facultatif : exécutez `supabase/verification.sql` ; chaque ligne doit avoir « obtenu » = « attendu ».

## 3. Relier l'application
Copiez `.env.example` en `.env.local` et remplissez :

    NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
    NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...

Clé **publishable / anon** uniquement, jamais la clé secrète. Puis :

    npm run build
    npm start -- -p 3001

La page de connexion s'affiche en premier. Les catégories par défaut se créent à la première connexion.

## 4. Passer du mode local à Supabase
Avant d'ajouter les clés : Paramètres > Télécharger une sauvegarde. Après connexion : Paramètres > Restaurer ce fichier.

## 5. Déployer sur Vercel
1. Dépôt GitHub **privé** (`.env.local` n'est pas envoyé).
2. Vercel > Add New Project > importez le dépôt.
3. Ajoutez les deux variables `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` avant de déployer.
4. Ajoutez l'adresse Vercel dans Supabase (Site URL + Redirect URL avec `/auth/callback`).
5. Sur Android : ouvrez l'adresse dans Chrome > menu ⋮ > Installer l'application.
