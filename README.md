# Atelier d'invitations — Mariage

Une page unique pour créer des invitations de mariage personnalisées et les envoyer sur WhatsApp (image ou PDF).

## Lancer

```powershell
npm install
npm start
```

Puis ouvrir **http://localhost:3000**. Node.js 22.13 ou plus récent est requis (SQLite est intégré à Node, rien d'autre à installer).

## Connexion par numéro

À l'ouverture, on saisit son numéro de téléphone :
- **même numéro** → on retrouve son mariage, ses photos et ses invités ;
- **nouveau numéro** → un espace vierge s'ouvre.

L'appareil reste connecté (1 an). Menu du numéro en haut à droite : **Changer de numéro** ou **Effacer les données de ce numéro**.
Les formats `0812345678`, `+243 81 234 5678` et `00243…` désignent le même compte.

## Les 3 étapes

1. **L'événement** : photos (jusqu'à 6, avec point de cadrage), mariés, familles, date, textes, programme (lieux, heures, adresses), contacts, dress code. Tout s'enregistre automatiquement.
2. **Le modèle** : 4 modèles (Chocolat Floral, Ivoire & Or, Émeraude Royale, Moderne Éditorial), déjà remplis avec vos informations.
3. **Invités & envoi** : civilité (Mr, Mme, Mlle, Couple, Famille…), nom, table, nombre de places, WhatsApp de l'invité → aperçu instantané → **Télécharger** ou **Partager sur WhatsApp** en image (JPG) ou en PDF. Import d'une liste d'invités possible.

## Données

- Base SQLite locale légère : `data/invitations.db` (comptes, sessions, mariages, invités) ; photos dans `data/uploads/`.
- Chaque numéro ne voit que ses propres données.

## Partage WhatsApp

- **Sur téléphone** : la feuille de partage du système s'ouvre avec le fichier joint → choisir WhatsApp.
- **Sur ordinateur** : le fichier est téléchargé, puis WhatsApp (Web ou appli) s'ouvre avec le message pré-rempli, directement sur la conversation de l'invité si son numéro est renseigné ; il reste à joindre le fichier (📎).
- Les numéros locaux commençant par 0 sont convertis avec l'indicatif de la RDC (+243).
- Le partage direct du fichier sur téléphone exige HTTPS (ou localhost). Via l'adresse réseau local en `http://`, l'application bascule sur le mode « téléchargement + ouverture de WhatsApp ».

## Déploiement sur Railway

1. Sur [railway.com](https://railway.com) : **New Project → Deploy from GitHub repo →** choisir `Lumina-app-read/invite`.
2. Dans le service créé : **clic droit → Attach Volume** (ou `Ctrl/Cmd + K` → *Volume*), point de montage **`/data`**.
   L'application détecte le volume automatiquement (`RAILWAY_VOLUME_MOUNT_PATH`) : base SQLite et photos y sont stockées et survivent aux redéploiements.
3. **Settings → Networking → Generate Domain** pour obtenir l'adresse publique en HTTPS.
4. Chaque `git push` sur `main` redéploie automatiquement.

Configuration incluse : `railway.json` (commande de démarrage, vérification de santé `/healthz`, redémarrage en cas d'échec) et `.node-version` (Node 22).
Garder **une seule instance** (pas de réplicas) : la base SQLite est un fichier sur le volume.

### Variante Render
Web Service Node (`npm install` / `npm start`) + un **Disk** monté par exemple sur `/var/data`, et la variable d'environnement `DATA_DIR=/var/data`.
