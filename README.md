# Stepzy V7 • GitHub Pages + Supabase

Cette édition est indépendante de la V6. Elle démarre sans joueur. Les connexions ChatGPT, identifiants, clés santé, soldes et amitiés de la V6 ne sont pas importés. Garder la V6 disponible pendant les essais. Aucun secret serveur dans docs.

## 1. Créer le club
- Créer un projet Supabase dédié. Dans SQL Editor exécuter une seule fois le contenu de supabase/migrations/20261221000000_stepzy.sql. Les tables se trouvent dans le schéma privé stepzy, à laisser hors des schémas exposés par la Data API.
- Dans docs/config.js remplacer l’URL par celle du projet sans slash final et CLE_PUBLIQUE par sa clé **publishable** (sb_publishable_…). Ne jamais y mettre le mot de passe de la base, une clé secrète ou service_role.
- Créer un dépôt GitHub nommé stepzy. Envoyer le contenu du dossier Stepzy à sa racine, y compris .github. GitHub Desktop permet d’inclure les fichiers cachés.
- Dans Settings → Pages, choisir Deploy from a branch, main, /docs. L’adresse usuelle est https://TON-COMPTE.github.io/stepzy/. Utiliser l’adresse affichée par GitHub avec son slash final.
- Dans Authentication → URL Configuration de Supabase, mettre cette adresse comme Site URL et dans Redirect URLs. Activer le fournisseur Email, les inscriptions et la confirmation de l’adresse. Pour un groupe, configurer un SMTP capable d’envoyer aux destinataires externes. Le formulaire propose aussi la réinitialisation du mot de passe.

## 2. Publier le serveur
Dans le dépôt, Settings → Secrets and variables → Actions → New repository secret, ajouter SUPABASE_ACCESS_TOKEN (jeton de gestion créé dans les réglages du compte Supabase). Ne jamais le mettre dans le code ou le chat. Actions → Publier la fonction Stepzy → Run workflow, saisir uniquement la référence du projet (partie avant .supabase.co). Retirer le secret après publication si souhaité. Autre possibilité depuis la racine avec la CLI Supabase connectée :
```
supabase functions deploy stepzy --project-ref REFERENCE --no-verify-jwt
```
La fonction vérifie elle-même chaque session avec Supabase Auth. Les clés personnelles de synchronisation sont limitées aux pas. Les secrets serveur SUPABASE_URL, SUPABASE_ANON_KEY et SUPABASE_DB_URL doivent être disponibles dans l’environnement de la fonction. Les actions d’écriture sont sérialisées pour ce petit club.

## 3. Devenir administrateur
Créer son propre compte sur le site, confirmer l’e-mail et créer son personnage. Dans Supabase → Authentication → Users, copier son propre UID et vérifier son adresse. Dans SQL Editor, remplacer TON-UID et exécuter :
```sql
insert into stepzy.admins(id) values ('TON-UID'::uuid) on conflict do nothing;
```
Actualiser Stepzy. Le premier inscrit ne reçoit aucun droit automatiquement. Pour retirer le rôle, exécuter DELETE FROM stepzy.admins WHERE id='TON-UID'::uuid; avec l’UID correct. Depuis Admin, gérer les profils de jeu, les suspensions et les défis avec objectif et récompense. Les mots de passe restent gérés par Supabase Auth.

## 4. Compter les pas
- iPhone : recréer la clé Apple dans le jeu, suivre le guide et remplacer l’URL dans Raccourcis. Le corps JSON contient action health-sync, date yyyy-MM-dd et total numérique. Utiliser Authorization avec la valeur complète copiée. L’automatisation dépend des horaires choisis.
- Android : l’ancien APK envoie les pas à la V6. Dans Actions → Android Stepzy Club → Run workflow saisir le lien Pages et l’URL Supabase. Télécharger le résultat Stepzy-Club-Android-test, décompresser, tester puis partager app-debug.apk avec ses amis. C’est une version de test avec une signature temporaire. Une nouvelle compilation peut nécessiter la désinstallation du module de test précédent. Prévoir une clé de signature durable pour une diffusion publique.
- Ouvrir Stepzy Club, copier sa propre clé depuis Connecter Android dans le jeu puis autoriser les pas et la lecture en arrière-plan. Activer la synchronisation, vérifier le premier envoi puis marcher jeu fermé. Comparer les totaux après le prochain envoi. Santé Connect doit être alimenté et compatible. Android peut retarder les tâches périodiques de 15 minutes. Un arrêt forcé peut les interrompre. Vérifier le total avant minuit à Paris, les pas tardifs de la veille ne sont pas repris. Les sources de pas ne sont pas certifiées.
- Les amis acceptés peuvent voir les scores, les admins gèrent les profils de jeu. Déconnecter les clés inutilisées et informer les joueurs avant le partage. Pour une suppression de compte, traiter également les données du joueur dans le schéma stepzy.

## 5. Contrôles
Avec Node 22 ou supérieur, npm install puis npm test depuis la racine. Le test utilise PostgreSQL local via PGlite. Sur le site publié, essayer deux comptes, le code ami, un duel, un défi admin puis un envoi répété. Vérifier que les pièces ne sont créditées qu’une fois et que le menu Admin est absent du second compte. Les comptes et appareils réels restent à tester.
