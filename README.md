# MY FINANCE (version simple)

4 pages : **Accueil, Opérations, Comptes, Paramètres** (+ page de connexion). Blanc et jaune. Installable sur téléphone (PWA).

Démarrage, Supabase, déploiement : voir [docs/DEMARRAGE.md](docs/DEMARRAGE.md).

    npm install
    npm run dev        # essai rapide, mode local (sans base de données)
    npm run build && npm start -- -p 3001   # version de production

Sans variables d'environnement, l'application fonctionne en **mode local** (données dans le navigateur, sans mot de passe).

## Règles de calcul
- Solde d'un compte = montant de départ + revenus − dépenses ± transferts
- Total = somme des comptes non archivés
- Revenus / dépenses ne comptent jamais les transferts
- « Investi dans le business » = transfert Personnel → Business ; « Pris du business » = transfert Business → Personnel (ils ne changent pas le total)
- Montants entiers en FCFA (`numeric(18,0)`)

## Limites connues
- Jamais testé contre un vrai Supabase ni sur un vrai téléphone Android.
- Hors ligne, la saisie est bloquée (pas de file d'attente).
- Pas de justificatifs, de budgets, de dettes ni de récurrences dans cette version.
- Alertes affichées dans l'application (pas de notifications push).
- Le nom, le libellé de devise et le seuil d'alerte sont propres à chaque appareil (sauf le nom en mode Supabase).
- Opérations « supprimées » : masquées mais conservées en base.
