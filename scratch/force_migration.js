const Database = require('better-sqlite3');
const db = new Database('foodlink.db');

try {
    const tableInfo = db.prepare("PRAGMA table_info(donations)").all();
    const hasLbs = tableInfo.some(col => col.name === 'quantity_lbs');
    const hasKg = tableInfo.some(col => col.name === 'quantity_kg');
    
    if (hasLbs && !hasKg) {
        db.exec('ALTER TABLE donations RENAME COLUMN quantity_lbs TO quantity_kg');
        console.log('SUCCESS: Migrated quantity_lbs to quantity_kg');
    } else if (hasKg) {
        console.log('ALREADY MIGRATED: quantity_kg exists.');
    } else {
        console.log('ERROR: quantity_lbs not found and quantity_kg not found?');
    }
} catch (err) {
    console.error('Migration failed:', err);
} finally {
    db.close();
}
