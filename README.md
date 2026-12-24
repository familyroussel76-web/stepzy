# Stepzy V8 • Version de développement

Le jeu web et les comptes de la V7 restent en place. Les applications embarquent le jeu et utilisent deux modules natifs pour les pas. Le serveur et le schéma restent inchangés. Ne relance pas le script SQL. La configuration publique vise ton projet Stepzy existant. Les essais connectés impactent donc les vrais scores. Utilise un compte de test.

## Depuis Windows

1. Décompresse le ZIP. Dans GitHub Desktop, clone le dépôt existant et crée une branche stepzy-v8 depuis main. Copie le contenu du dossier Stepzy à la racine du clone, y compris .github. Contrôle les différences avec la version déployée avant de fusionner. La base du paquet est le ZIP V7 avec les corrections des workflows de cette conversation. Conserve les éventuels changements ultérieurs du dépôt.
2. Pour ne pas toucher au site en production, utilise d’abord un dépôt privé de test avec ces fichiers sur main. Les workflows manuels doivent exister sur la branche par défaut. Vérifie ton quota GitHub Actions avant les builds macOS.
3. Dans Actions, lance Stepzy iPhone puis Run workflow. Cette tâche génère le projet Xcode, compile sans signature et contrôle la présence du jeu. Elle ne produit pas de fichier installable sur iPhone.
4. Dans Actions, lance Android Stepzy Club. Télécharge Stepzy-Android et extrais Stepzy.apk. Il s’agit d’un APK de test avec une signature temporaire. Si une ancienne signature est incompatible, vérifie tes identifiants avant toute désinstallation. Les réglages locaux seront perdus.
5. Les workflows mobiles embarquent docs. Pour mettre à jour le jeu dans les applications, recompile-les. Le workflow Supabase est inutile pour cette mise à jour.

## iPhone

Sur un Mac avec Xcode, installe XcodeGen, lance xcodegen generate à la racine et ouvre Stepzy.xcodeproj. Choisis ton équipe Apple et un identifiant disponible (fr.stepzy.club est proposé). Vérifie les capacités HealthKit et Background Delivery, la signature et le profil. Teste sur un iPhone physique sous iOS 16 ou plus récent. Pour une diffusion TestFlight, il reste à configurer le programme développeur Apple, les icônes de distribution, la confidentialité, App Store Connect, l’archivage signé et le dépôt du build. Aucun certificat ni secret de signature n’est fourni. Depuis Windows, la distribution nécessitera un Mac ou un processus macOS signé à configurer.

## Parcours joueur et vérification

- Dans l’application mobile, connecte ton compte, puis Accueil → Connecter mes pas → Autoriser mes pas. Accepte la lecture des pas. Sur Android, accepte aussi la lecture en arrière-plan si disponible. Santé Connect doit être alimenté. Sur iPhone, la demande HealthKit peut réussir sans que la lecture soit accordée. En cas de total absent, vérifie l’accès dans Santé.
- La date de Paris et le total quotidien sont envoyés à Stepzy. Le classement est partagé avec les amis acceptés. Une connexion remplace la précédente, y compris un ancien raccourci. Arrête les anciennes automatisations. La déconnexion du compte supprime la liaison locale. Pour révoquer aussi la clé serveur, utilise Arrêter en ligne avant la déconnexion.
- Compare avec Santé après une marche, puis appuie deux fois sur Actualiser mes pas. Vérifie que le même total ne double pas les gains. Teste le refus, la reprise après une coupure, le changement de compte, le retrait de permission et l’arrêt. Vérifie aussi les amis, défis et droits Admin avec deux comptes.
- Laisse le téléphone fonctionner normalement sans forcer l’arrêt. Contrôle depuis un autre appareil si le score évolue en arrière-plan. Les horaires restent décidés par le système. Un iPhone verrouillé peut différer la lecture. Rouvre avant minuit à Paris, car le serveur V7 ne reprend pas les pas de la veille. Les liens de confirmation et de récupération ouvrent le site configuré dans Supabase, encore à l’adresse provisoire. Safari seul garde la méthode V7.

## Contrôles

Node 22 ou supérieur. Lance npm install puis npm test. Les tests mobile.mjs simulent les échanges avec les deux modules. Ils ne valident ni la compilation native ni les autorisations réelles.
