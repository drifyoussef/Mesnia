# Ce qu'il reste à faire

État au 1er janvier 2027. Coche au fur et à mesure.

## Avant de publier

- [ ] **Essayer l'app sur un vrai téléphone.** Seul Chrome a été testé. À regarder surtout :
  - [ ] photo de profil (choix, recadrage, retrait)
  - [ ] swipe au doigt, et match avec deux comptes
  - [ ] clavier dans les formulaires (dépense, événement, code de confirmation)
  - [ ] bouton retour d'Android dans les fenêtres
- [ ] **Mettre l'API en ligne sur Render** : voir [DEPLOIEMENT.md](DEPLOIEMENT.md)
  - [ ] passer à l'offre Starter dans `render.yaml` : la gratuite bloque l'envoi d'emails
  - [ ] reprendre la `DOCUMENTS_ENCRYPTION_KEY` actuelle si la base reste la même, et en garder une copie
  - [ ] créer un compte depuis l'app et vérifier que le code arrive par email
- [ ] **Activer les notifications** : voir [PUSH-SETUP.md](PUSH-SETUP.md)
  - [ ] Android : projet Firebase, `google-services.json`, puis `push.android` à `true`
  - [ ] Serveur : `FIREBASE_SERVICE_ACCOUNT`
  - [ ] iOS : demande un Mac et un compte Apple Developer payant
- [ ] **Relire la page de confidentialité** (`backend/src/legal/confidentialite.html`) : ajout des
  dépenses communes, de la photo visible par le foyer et des widgets, nouvelle date

## Plus tard

- [ ] Liste de courses utilisable sans connexion, en magasin
- [ ] Alléger `trip-detail.page.scss` et `add-recipe.page.scss`, au-dessus de la taille conseillée
  (simple avertissement à la compilation)
