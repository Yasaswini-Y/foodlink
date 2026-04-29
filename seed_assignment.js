const Database = require('better-sqlite3');
const db = new Database('foodlink.db');

try {
    // 1. Ensure the donation is 'Accepted'
    db.prepare("UPDATE donations SET status = 'Accepted' WHERE id = 1").run();
    
    // 2. Create an assignment linking John (3) to the donation (1) and Center (4)
    // Check if it already exists
    const existing = db.prepare("SELECT * FROM assignments WHERE donation_id = 1").get();
    if (!existing) {
        db.prepare("INSERT INTO assignments (donation_id, volunteer_id, receiver_id, status) VALUES (?, ?, ?, ?)").run(1, 3, 4, 'Assigned');
        console.log('Assignment created successfully.');
    } else {
        db.prepare("UPDATE assignments SET volunteer_id = 3, receiver_id = 4 WHERE donation_id = 1").run();
        console.log('Assignment updated successfully.');
    }
} catch (e) {
    console.error(e);
} finally {
    db.close();
}
