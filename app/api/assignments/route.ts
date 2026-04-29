import { NextResponse } from 'next/server';
import db, { initDb, createNotification } from '@/lib/db';

export async function POST(request: Request) {
  try {
    initDb();
    const body = await request.json();
    const { donation_id, receiver_id } = body;

    // First, verify donation exists
    const act = db.prepare('UPDATE donations SET status = ? WHERE id = ?');
    act.run('Accepted', donation_id);

    const insertAssign = db.prepare(
      'INSERT INTO assignments (donation_id, receiver_id, status) VALUES (?, ?, ?)'
    );

    const info = insertAssign.run(donation_id, receiver_id, 'Assigned');

    // Notify donor
    const donation = db.prepare('SELECT donor_id, food_type FROM donations WHERE id = ?').get(donation_id) as any;
    if (donation) {
      createNotification(donation.donor_id, `Your donation of "${donation.food_type}" has been accepted!`, 'success');
    }

    return NextResponse.json({ id: info.lastInsertRowid, success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to create assignment' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  // Update assignment status
  try {
    initDb();
    const contentType = request.headers.get('content-type') || '';
    let donation_id, status, volunteer_id;
    let proof_delivery_url: string | null = null;

    if (contentType.includes('application/json')) {
      const body = await request.json();
      donation_id = body.donation_id;
      status = body.status;
      volunteer_id = body.volunteer_id;
    } else {
      const formData = await request.formData();
      donation_id = formData.get('donation_id') as string;
      status = formData.get('status') as string;
      volunteer_id = formData.get('volunteer_id') as string;
      const proofImage = formData.get('proof_image') as File | null;
      
      if (proofImage && proofImage.size > 0) {
        const fs = await import('fs/promises');
        const path = await import('path');
        const bytes = await proofImage.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const uploadsDir = path.join(process.cwd(), 'public', 'uploads', 'delivery');
        await fs.mkdir(uploadsDir, { recursive: true });
        const filename = `${Date.now()}-delivery-${proofImage.name.replace(/\s+/g, '_')}`;
        const filePath = path.join(uploadsDir, filename);
        await fs.writeFile(filePath, buffer);
        proof_delivery_url = `/uploads/delivery/${filename}`;
      }
    }

    if (status === 'Picked Up' && volunteer_id) {
        const volunteer = db.prepare('SELECT capacity FROM users WHERE id = ?').get(volunteer_id) as any;
        const donation = db.prepare('SELECT quantity_kg FROM donations WHERE id = ?').get(donation_id) as any;
        const volunteerLimit = volunteer?.capacity || 100;
        const qtyKg = donation?.quantity_kg || 0;
        if (qtyKg > volunteerLimit) {
          return NextResponse.json({ error: `Capacity exceeded! Your limit is ${volunteerLimit}kg but this is ${qtyKg}kg.` }, { status: 400 });
        }
    }

    if (proof_delivery_url) {
      const update = db.prepare('UPDATE assignments SET status = ?, proof_delivery_url = ? WHERE donation_id = ?');
      update.run(status, proof_delivery_url, donation_id);
    } else if (volunteer_id) {
      const update = db.prepare('UPDATE assignments SET status = ?, volunteer_id = ? WHERE donation_id = ?');
      update.run(status, volunteer_id, donation_id);
    } else {
      const update = db.prepare('UPDATE assignments SET status = ? WHERE donation_id = ?');
      update.run(status, donation_id);
    }

    // Also update associated donation status for simplicity
    if (status === 'Dropped') {
      // Revert donation to Accepted and remove volunteer_id
      db.prepare('UPDATE donations SET status = "Accepted" WHERE id = ?').run(donation_id);
      db.prepare('UPDATE assignments SET volunteer_id = NULL, status = "Assigned" WHERE donation_id = ?').run(donation_id);
      return NextResponse.json({ success: true, message: 'Task dropped' });
    }

    if (status === 'Picked Up') {
      const donation = db.prepare('SELECT receiver_id, food_type FROM assignments a JOIN donations d ON a.donation_id = d.id WHERE d.id = ?').get(donation_id) as any;
      if (donation) {
        createNotification(donation.receiver_id, `A volunteer has picked up the donation: "${donation.food_type}".`, 'info');
      }
      db.prepare('UPDATE donations SET status = ? WHERE id = ?').run('In Progress', donation_id);
    }
    if (status === 'Delivered') {
      const donation = db.prepare('SELECT receiver_id, food_type FROM assignments a JOIN donations d ON a.donation_id = d.id WHERE d.id = ?').get(donation_id) as any;
      if (donation) {
        createNotification(donation.receiver_id, `Your donation "${donation.food_type}" has been delivered! Please verify.`, 'success');
      }
      db.prepare('UPDATE donations SET status = ? WHERE id = ?').run('Delivered', donation_id);
    }
    if (status === 'Completed') {
      db.prepare('UPDATE donations SET status = ? WHERE id = ?').run('Completed', donation_id);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Failed to update assignment' }, { status: 500 });
  }
}
