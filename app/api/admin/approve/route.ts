import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { userId, approved } = await request.json();
    
    const stmt = db.prepare('UPDATE users SET is_approved = ? WHERE id = ?');
    stmt.run(approved ? 1 : 0, userId);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to update approval status' }, { status: 500 });
  }
}
