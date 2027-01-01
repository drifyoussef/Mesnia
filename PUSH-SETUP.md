# Notifications push

Le code est prêt, mais **désactivé** dans `environment.push` : sans le fichier Firebase, l'app
Android plante dès qu'elle demande l'autorisation. Firebase ne sert qu'à l'envoi (ni connexion, ni
base de données).

## Android

1. [Console Firebase](https://console.firebase.google.com) : crée un projet, puis ajoute une app
   Android avec le nom de package `app.mesnia.mobile`.
2. Télécharge `google-services.json` et place-le dans `android/app/`. Gradle le détecte tout seul.
3. Passe `push.android` à `true` dans `src/environments/environment.ts` et `environment.prod.ts`.
4. Recompile :

   ```bash
   npm run build
   npx cap sync android
   ```

## Serveur

1. Firebase > **Paramètres du projet** > **Comptes de service** > **Générer une nouvelle clé privée**.
2. Mets le contenu du fichier JSON, sur une ligne ou en base64, dans `FIREBASE_SERVICE_ACCOUNT`
   (`backend/.env` en local, **Environment** sur Render). Pour l'encoder :

   ```bash
   base64 -w0 cle.json
   ```

Cette clé est un secret : ne la mets jamais dans Git. Sans elle, le serveur fonctionne mais n'envoie rien.

## iOS

Il faut un Mac avec Xcode et un compte Apple Developer payant. Cette partie n'a pas encore été testée.

1. Apple Developer > **Keys** : crée une clé **APNs** (`.p8`), puis ajoute-la dans Firebase >
   **Paramètres du projet** > **Cloud Messaging**.
2. Firebase : ajoute une app iOS avec l'identifiant `app.mesnia.mobile`, et glisse
   `GoogleService-Info.plist` dans la cible **App** sous Xcode.
3. Xcode > cible **App** > **Signing & Capabilities** : ajoute **Push Notifications**.
4. Xcode > **File** > **Add Package Dependencies** : `https://github.com/firebase/firebase-ios-sdk`,
   produit **FirebaseMessaging**.
5. Dans `ios/App/App/AppDelegate.swift`, ajoute `import FirebaseCore` et `import FirebaseMessaging`,
   puis `FirebaseApp.configure()` au début de `didFinishLaunchingWithOptions`, et ces deux méthodes :

   ```swift
   // The server sends through Firebase: it needs the Firebase token, not the APNs one
   func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
       Messaging.messaging().apnsToken = deviceToken
       Messaging.messaging().token { token, error in
           if let error = error {
               NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
           } else if let token = token {
               NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: token)
           }
       }
   }

   func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
       NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
   }
   ```

6. Passe `push.ios` à `true` dans les deux fichiers d'environnement, puis `npm run build` et
   `npx cap sync ios`.

## Vérifier

1. Installe l'app sur deux téléphones, avec deux comptes du même foyer. L'autorisation est demandée à
   l'arrivée sur l'accueil.
2. Ajoute une tâche ou une dépense sur l'un : l'autre reçoit la notification.
3. Rien n'arrive ? Regarde les lignes `[push]` dans les journaux du serveur, et les réglages du
   compte dans **Paramètres** > **Notifications**.
