const Database = require('better-sqlite3');
const db = new Database('foodlink.db');

try {
    const tableInfo = db.prepare("PRAGMA table_info(donations)").all();
    console.log('Columns in donations table:');
    tableInfo.forEach(col => console.log(`- ${col.name}`));
    
    const hasKg = tableInfo.some(col => col.name === 'quantity_kg');
    const hasLbs = tableInfo.some(col => col.name === 'quantity_lbs');
    
    if (hasKg && !hasLbs) {
        console.log('SUCCESS: quantity_kg exists and quantity_lbs is gone.');
    } else if (hasLbs) {
        console.log('FAILURE: quantity_lbs still exists.');
    } else {
        console.log('UNKNOWN STATE');
    }
} catch (err) {
    console.error('Test failed:', err);
} finally {
    db.close();
}
