import { NextRequest, NextResponse } from 'next/server'
import db from '@/lib/database'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const decodedId = decodeURIComponent(id)

    const pole = db.prepare('SELECT * FROM poles WHERE pole_id = ?').get(decodedId)
    if (!pole) return NextResponse.json({ error: 'Pole not found' }, { status: 404 })

    const usages = db.prepare(
      'SELECT * FROM usages WHERE pole_id = ? ORDER BY maximum_usage DESC'
    ).all(decodedId)

    const load_cases = db.prepare(
      'SELECT * FROM load_cases WHERE pole_id = ? ORDER BY case_number'
    ).all(decodedId)

    return NextResponse.json({ pole, usages, load_cases })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
