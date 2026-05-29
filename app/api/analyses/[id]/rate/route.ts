import { NextRequest, NextResponse } from 'next/server'
import Database from 'better-sqlite3'
import path from 'path'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const analysisId = parseInt(id)

  if (isNaN(analysisId)) {
    return NextResponse.json({ error: 'Invalid analysis ID' }, { status: 400 })
  }

  try {
    const { rating, feedbackText } = await request.json()

    if (rating !== 0 && rating !== 1) {
      return NextResponse.json({ error: 'Rating must be 0 or 1' }, { status: 400 })
    }

    const db = new Database(path.join(process.cwd(), 'data', 'poles.db'))
    
    // Check if exists
    const analysis = db.prepare('SELECT id FROM llm_analyses WHERE id = ?').get(analysisId)
    if (!analysis) {
      db.close()
      return NextResponse.json({ error: 'Analysis not found' }, { status: 404 })
    }

    db.prepare(`
      UPDATE llm_analyses 
      SET quality_rating = ?, feedback_text = ? 
      WHERE id = ?
    `).run(rating, feedbackText || null, analysisId)
    db.close()

    return NextResponse.json({ success: true, id: analysisId, rating, feedbackText })
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 500 })
  }
}
