import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function PUT(request: Request) {
  try {
    const { userId, operating_hours, capacity, vehicle_type } = await request.json();
    
    db.prepare(`
      UPDATE users 
      SET operating_hours = ?, capacity = ?, vehicle_type = ? 
      WHERE id = ?
    `).run(JSON.stringify(operating_hours), capacity, vehicle_type, userId);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
