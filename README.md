# Atelier d'invitations — Mariage

Une page unique pour créer des invitations de mariage personnalisées et les envoyer sur WhatsApp (image ou PDF).

## Lancer

```powershell
npm install
npm start
```

Puis ouvrir **http://localhost:3000**. Node.js 22.13 ou plus récent est requis.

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

## Affiche et Save the date

Accessibles depuis le menu (`/affiche.html` et `/save-the-date.html`), avec ou sans connexion :
- **Affiche de mariage** : 1 à 3 photos, 12 modèles ;
- **Save the date** : 1 ou 2 photos, 13 modèles, la mise en page s'adapte.

Chaque modèle a ses couleurs d'origine, remplaçables par l'une des 9 palettes.

Formats 1:1, 4:5 et 9:16 (1080 px de large), export PNG et partage. Si un numéro est connecté, les prénoms, la date et le lieu de l'invitation sont repris.
L'image est créée dans le navigateur : les photos ne sont ni envoyées ni enregistrées, et tout est perdu si l'on quitte la page avant de télécharger.
Modèles et palettes : `public/js/affiche-modeles.js` (une entrée de `A.MODELS` ou `A.PALETTES` suffit pour en ajouter). Moteur de dessin : `public/js/affiche-rendu.js`. Interface : `public/js/affiche.js`.

## Données

- En local : fichier SQLite `data/invitations.db` (comptes, sessions, mariages, invités) et photos dans `data/uploads/`.
- En ligne : base Turso et photos Vercel Blob (voir plus bas).
- Chaque numéro ne voit que ses propres données.

## Partage WhatsApp

- **Sur téléphone** : la feuille de partage du système s'ouvre avec le fichier joint → choisir WhatsApp.
- **Sur ordinateur** : le fichier est téléchargé, puis WhatsApp (Web ou appli) s'ouvre avec le message pré-rempli, directement sur la conversation de l'invité si son numéro est renseigné ; il reste à joindre le fichier (📎).
- Les numéros locaux commençant par 0 sont convertis avec l'indicatif de la RDC (+243).
- Le partage direct du fichier sur téléphone exige HTTPS (ou localhost). Via l'adresse réseau local en `http://`, l'application bascule sur le mode « téléchargement + ouverture de WhatsApp ».

## Déploiement sur Vercel (gratuit)

En ligne, l'application stocke la base sur **Turso** (SQLite hébergé) et les photos sur **Vercel Blob**.

1. **Vercel → Add New… → Project →** importer `Lumina-app-read/invite` → **Deploy** (aucun réglage à changer).
2. **Base de données** : onglet **Storage → Create Database → Turso** (Marketplace), puis la relier au projet.
   Vercel ajoute alors `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN`.
   Sans l'intégration : créer une base sur turso.tech et ajouter ces deux variables dans **Settings → Environment Variables**.
3. **Photos** : onglet **Storage → Create → Blob**, relié au projet. Vercel ajoute `BLOB_READ_WRITE_TOKEN`.
4. **Deployments → Redeploy** pour prendre en compte les variables.
5. Vérifier `https://<votre-projet>.vercel.app/healthz` → `{"ok":true,"storage":"blob","database":"turso"}`.

Ensuite, chaque `git push` sur `main` redéploie automatiquement. Les tables sont créées toutes seules au premier démarrage.

En local, sans ces variables, l'application utilise `data/invitations.db` et `data/uploads/`.
