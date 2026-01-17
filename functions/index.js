const functions = require('firebase-functions');
const admin = require('firebase-admin');
admin.initializeApp();

exports.updateTripTotals = functions.firestore
  .document('trips/{tripId}/expenses/{expenseId}')
  .onWrite(async (change, context) => {
    const tripId = context.params.tripId;
    const tripRef = admin.firestore().doc(`trips/${tripId}`);

    // Get all expenses
    const expensesSnapshot = await admin.firestore()
      .collection(`trips/${tripId}/expenses`)
      .get();

    let totalAmount = 0;
    let expenseCount = 0;

    expensesSnapshot.forEach(doc => {
      const data = doc.data();
      totalAmount += data.amount || 0;
      expenseCount++;
    });

    // Update trip document
    await tripRef.update({
      totalAmount,
      expenseCount
    });

    console.log(`Updated trip ${tripId}: totalAmount=${totalAmount}, expenseCount=${expenseCount}`);
  });