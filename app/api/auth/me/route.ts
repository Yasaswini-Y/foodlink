import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import db from '@/lib/db';

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ user: null }, { status: 200 });
    }
    const userId = session.id || session.userId;
    const user = db.prepare('SELECT id, name, email, role, address, is_approved, is_admin, capacity, vehicle_type, operating_hours FROM users WHERE id = ?').get(userId) as any;
    
    if (!user) {
      return NextResponse.json({ user: null }, { status: 200 });
    }
    
    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to authenticate session' }, { status: 500 });
  }
}
