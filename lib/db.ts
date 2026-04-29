import Database from 'better-sqlite3';
import path from 'path';

// Using a slightly different path for better Windows compatibility inside nextjs
// process.cwd() will point to the root of the next.js app
const dbPath = path.join(process.cwd(), 'foodlink.db');
const db = new Database(dbPath);

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      password_hash TEXT,
      proof_file_url TEXT, -- Required for Donor, NGO, Receiver
      role TEXT NOT NULL CHECK(role IN ('Donor', 'NGO', 'Volunteer', 'Receiver', 'Admin')),
      contact TEXT NOT NULL,
      address TEXT, -- Organization / User Address
      lat REAL,
      lng REAL,
      is_approved BOOLEAN DEFAULT 0, -- Specifically for NGOs
      is_admin BOOLEAN DEFAULT 0,
      operating_hours TEXT, -- JSON string for open/close times
      capacity REAL, -- For volunteers (max kg)
      vehicle_type TEXT, -- For volunteers
      registration_agreement BOOLEAN DEFAULT 0
    );
    
    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donor_id INTEGER NOT NULL,
      category TEXT NOT NULL DEFAULT 'Food', -- Food, Clothes, Money, Medical Supplies, Others
      food_type TEXT NOT NULL, -- Title of the item
      description TEXT,
      quantity_kg REAL, -- For food (units/kg)
      expiry_time TEXT, -- For food
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Accepted', 'In Progress', 'In Transit', 'Delivered', 'Completed')),
      pickup_address TEXT,
      pickup_lat REAL,
      pickup_lng REAL,
      food_image_url TEXT,
      allergens TEXT,
      is_veg BOOLEAN,
      prep_type TEXT, 
      storage_type TEXT, 
      safety_confirmed BOOLEAN DEFAULT 0,
      details TEXT, -- JSON string for category-specific fields
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(donor_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donation_id INTEGER NOT NULL,
      volunteer_id INTEGER,
      receiver_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Assigned' CHECK(status IN ('Assigned', 'Picked Up', 'Delivered', 'Completed')),
      proof_pickup_url TEXT,
      proof_delivery_url TEXT,
      dispute_reason TEXT,
      dispute_status TEXT DEFAULT 'None' CHECK(dispute_status IN ('None', 'Pending', 'Resolved')),
      FOREIGN KEY(donation_id) REFERENCES donations(id),
      FOREIGN KEY(volunteer_id) REFERENCES users(id),
      FOREIGN KEY(receiver_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS receiver_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receiver_id INTEGER NOT NULL,
      needs_description TEXT NOT NULL,
      FOREIGN KEY(receiver_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      message TEXT NOT NULL,
      type TEXT, -- 'info', 'success', 'warning'
      is_read BOOLEAN DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);
  
  // Migration: Rename quantity_lbs to quantity_kg if it exists
  try {
    const tableInfo = db.prepare("PRAGMA table_info(donations)").all() as any[];
    const hasLbs = tableInfo.some(col => col.name === 'quantity_lbs');
    const hasKg = tableInfo.some(col => col.name === 'quantity_kg');
    
    if (hasLbs && !hasKg) {
      db.exec('ALTER TABLE donations RENAME COLUMN quantity_lbs TO quantity_kg');
      console.log('Migrated quantity_lbs to quantity_kg');
    }
  } catch (err) {
    console.error('Migration failed:', err);
  }

  // Seed initial mock users if table is empty
  const count = db.prepare('SELECT COUNT(*) as count FROM users').get() as {count: number};
  if (count.count === 0) {
    // Hash for 'password123'
    const defaultHash = '$2b$10$GZPaaLqTo3VzckMZipoNoeKaIZ0N884PdqpRdiA/WF63KPuV.om2e';
    const insertUser = db.prepare('INSERT INTO users (name, email, password_hash, role, contact, address, lat, lng, is_approved, is_admin, operating_hours, capacity, vehicle_type, registration_agreement) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insertUser.run('Local Bakery', 'bakery@example.com', defaultHash, 'Donor', '123-456-7890', '123 Baker St, NY 10001', 40.7128, -74.0060, 1, 0, null, 100, null, 1);
    insertUser.run('Food Bank NGO', 'contact@foodbank.org', defaultHash, 'NGO', '123-456-7891', '456 NGO Way, NY 10002', 40.7138, -74.0160, 1, 0, JSON.stringify({ open: '08:00', close: '18:00' }), 500, null, 1);
    insertUser.run('John Volunteer', 'john@example.com', defaultHash, 'Volunteer', '123-456-7892', '789 Volunteer Ave, NY 10003', 40.7148, -74.0260, 1, 0, null, 20, 'Bicycle', 1);
    insertUser.run('Community Center', 'center@example.com', defaultHash, 'Receiver', '123-456-7893', '321 Center St, NY 10004', 40.7158, -74.0360, 1, 0, JSON.stringify({ open: '09:00', close: '20:00' }), 200, null, 1);
    insertUser.run('Admin User', 'admin@foodlink.org', defaultHash, 'Admin', '000-000-0000', 'Admin HQ', 40.7128, -74.0060, 1, 1, null, 0, null, 1);
    
    // Seed initial donation
    const insertDonation = db.prepare(`
        INSERT INTO donations (
            donor_id, category, food_type, description, quantity_kg, expiry_time, status, 
            pickup_address, pickup_lat, pickup_lng, allergens, is_veg, prep_type, 
            storage_type, safety_confirmed, details
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertDonation.run(
        1, 'Food', '50 Loaves of Bread', 'Assorted sourdough and wheat bread', 50, 
        new Date(Date.now() + 86400000).toISOString(), 'Pending', 
        '123 Baker St, NY 10001', 40.7128, -74.0060, 'Gluten', 1, 'Restaurant', 
        'Room temperature', 1, JSON.stringify({ packaging_type: 'Paper Bag', allergens: 'Gluten' })
    );
  }
}

initDb();

export function createNotification(userId: number, message: string, type: 'info' | 'success' | 'warning' = 'info') {
  try {
    db.prepare('INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)').run(userId, message, type);
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}

export default db;
