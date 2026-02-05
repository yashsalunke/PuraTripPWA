const admin = require('firebase-admin');

// Initialize the Admin SDK (uses ADC or service account if present)
admin.initializeApp();

(async function main() {
  try {
    const db = admin.firestore();
    const tripsSnapshot = await db.collection('trips').get();

    console.log(`Found ${tripsSnapshot.size} trips; recomputing photoCount...`);

    let updated = 0;
    let batch = db.batch();
    let opsInBatch = 0;
    for (const tripDoc of tripsSnapshot.docs) {
      const tripId = tripDoc.id;
      const photosSnap = await db.collection(`trips/${tripId}/photos`).get();
      const count = photosSnap.size || 0;

      batch.update(tripDoc.ref, { photoCount: count });
      opsInBatch++;
      updated++;

      // Commit every 400 updates (Firestore batch limit is 500)
      if (opsInBatch >= 400) {
        await batch.commit();
        console.log(`Committed ${opsInBatch} updates so far...`);
        batch = db.batch();
        opsInBatch = 0;
      }
    }

    if (opsInBatch > 0) {
      await batch.commit();
      console.log(`Committed final ${opsInBatch} updates.`);
    }

    console.log(`Recompute complete. Trips updated: ${updated}`);
    process.exit(0);
  } catch (err) {
    console.error('Recompute failed:', err);
    process.exit(1);
  }
})();