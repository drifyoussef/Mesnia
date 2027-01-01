# Mettre l'API en ligne (Render)

L'app de production appelle `https://mesnia-api.onrender.com`. Tant que ce service n'existe pas,
une version compilée en production ne peut pas se connecter.

## 1. Choisir l'offre

| | Free | Starter (payant) |
|---|---|---|
| Emails par Gmail (codes, rappels) | **Bloqués** : Render ferme les ports SMTP | Fonctionnent |
| Mise en veille | Après 15 min sans requête, environ 1 min pour repartir | Jamais |

Sans emails, personne ne peut confirmer son adresse ni récupérer un mot de passe oublié. Pour
publier l'app, prends Starter : remplace `plan: free` par `plan: starter` dans `render.yaml`. Pour
rester gratuit, il faudrait remplacer Gmail par un service d'envoi qui a une API HTTP, dans
`backend/src/services/email/index.js`.

Sources : [ports SMTP](https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports),
[connexions sortantes](https://render.com/docs/outbound-connections).

## 2. Autoriser Render dans MongoDB Atlas

Atlas > **Network Access** : ajoute les adresses IP sortantes du service (Render > service >
**Connect** > **Outbound**). Elles ne sont connues qu'une fois le service créé : si le premier
démarrage échoue sur la connexion à la base, ajoute-les, puis relance le déploiement.

## 3. Créer le service

1. Pousse le code sur la branche `main` de GitHub.
2. Render > **New** > **Blueprint** > choisis le dépôt. `render.yaml` est lu tout seul.
3. Remplis les secrets demandés :

| Variable | Valeur |
|---|---|
| `MONGODB_URI` | Celle de `backend/.env`, ou une base réservée à la production |
| `DOCUMENTS_ENCRYPTION_KEY` | Même base que `backend/.env` : **la même clé**, sinon les documents déjà enregistrés deviennent illisibles. Nouvelle base : une nouvelle clé (commande dans `backend/.env.example`) |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Celles de `backend/.env` |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | Celles de `backend/.env` |
| `FIREBASE_SERVICE_ACCOUNT` | Voir `PUSH-SETUP.md`. Peut rester vide : pas de notifications |

Garde une copie de `DOCUMENTS_ENCRYPTION_KEY` hors de Render : la perdre, c'est perdre les documents.

Si Render donne une autre adresse que `mesnia-api.onrender.com`, change les deux URL de
`src/environments/environment.prod.ts`.

## 4. Vérifier

```bash
curl https://mesnia-api.onrender.com/health
```

Ensuite, crée un compte depuis l'app et vérifie que le code arrive par email.

## 5. Rappels quotidiens

Le serveur vérifie les rappels toutes les heures, mais seulement quand il est réveillé. Sur l'offre
Free, programme un appel quotidien avec un service de cron (cron-job.org, par exemple) :

- `POST https://mesnia-api.onrender.com/api/jobs/daily`
- En-tête `Authorization: Bearer <CRON_SECRET>` (valeur dans Render > **Environment**)
- Délai d'attente le plus long possible : le serveur peut mettre une minute à se réveiller

Une réponse 404 veut dire que le secret est absent ou faux.
