import { NextResponse } from 'next/server'
import db from '@/lib/database'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const poles = db.prepare(`
      SELECT * FROM poles ORDER BY max_pole_usage DESC
    `).all()
    return NextResponse.json({ poles })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
