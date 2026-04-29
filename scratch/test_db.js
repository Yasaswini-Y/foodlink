const Database = require('better-sqlite3');
const path = require('path');
const dbPath = path.join(__dirname, '..', 'foodlink.db');
try {
    const db = new Database(dbPath);
    console.log('Successfully connected to database');
    const row = db.prepare('SELECT 1 + 1 AS result').get();
    console.log('Result:', row.result);
} catch (err) {
    console.error('Failed to connect to database:', err);
}
