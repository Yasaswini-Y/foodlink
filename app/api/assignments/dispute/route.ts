import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { donation_id, reason } = await request.json();
    
    db.prepare(`
      UPDATE assignments 
      SET dispute_reason = ?, dispute_status = 'Pending' 
      WHERE donation_id = ?
    `).run(reason, donation_id);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to submit dispute' }, { status: 500 });
  }
}
