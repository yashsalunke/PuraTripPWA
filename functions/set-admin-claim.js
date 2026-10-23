const admin = require('firebase-admin');

admin.initializeApp();

const uid = 'T5Q1PJzJABS2sZwz5Yby9s0bWdT2';

admin.auth().getUser(uid)
  .then((user) => admin.auth().setCustomUserClaims(uid, {
    ...(user.customClaims || {}),
    admin: true,
  }))
  .then(() => {
    console.log(`Admin claim added to ${uid}`);
    return admin.app().delete();
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
