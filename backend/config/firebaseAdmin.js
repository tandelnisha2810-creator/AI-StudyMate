import {
  initializeApp,
  cert,
} from "firebase-admin/app";

import { getAuth } from "firebase-admin/auth";

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/*
==================================================
SERVICE ACCOUNT PATH
==================================================
*/

const serviceAccountPath = path.join(
  __dirname,
  "..",
  "serviceAccountKey.json"
);

/*
==================================================
CHECK SERVICE ACCOUNT
==================================================
*/

if (!fs.existsSync(serviceAccountPath)) {
  throw new Error(
    "serviceAccountKey.json not found inside backend folder."
  );
}

/*
==================================================
READ SERVICE ACCOUNT
==================================================
*/

const serviceAccount = JSON.parse(
  fs.readFileSync(serviceAccountPath, "utf8")
);

/*
==================================================
VALIDATE SERVICE ACCOUNT
==================================================
*/

if (
  !serviceAccount.project_id ||
  !serviceAccount.client_email ||
  !serviceAccount.private_key
) {
  throw new Error(
    "Invalid Firebase serviceAccountKey.json."
  );
}

/*
==================================================
INITIALIZE FIREBASE ADMIN
==================================================
*/

const firebaseApp = initializeApp({
  credential: cert({
    projectId: serviceAccount.project_id,
    clientEmail: serviceAccount.client_email,
    privateKey: serviceAccount.private_key.replace(
      /\\n/g,
      "\n"
    ),
  }),
});

/*
==================================================
DEBUG INFORMATION
==================================================
*/

console.log(
  "Firebase Admin initialized successfully"
);

console.log(
  "Firebase Admin Project:",
  serviceAccount.project_id
);

/*
==================================================
FIREBASE ADMIN AUTH
==================================================
*/

export const adminAuth =
  getAuth(firebaseApp);

export default firebaseApp;