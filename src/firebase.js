const admin = require('firebase-admin');

function getFirebaseApp() {
  if (admin.apps.length) return admin.app();
  const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
  if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) return null;
  const credential = {
    projectId: FIREBASE_PROJECT_ID,
    clientEmail: FIREBASE_CLIENT_EMAIL,
    privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  };
  try {
    return admin.initializeApp({ credential: admin.credential.cert(credential) });
  } catch (err) {
    console.error('Firebase init failed', err);
    return null;
  }
}

function getFirestore() {
  const app = getFirebaseApp();
  return app ? admin.firestore(app) : null;
}

module.exports = { getFirestore };
