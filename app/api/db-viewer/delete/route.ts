import { NextResponse } from 'next/server';
import db from '../../../../lib/database';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { table, id } = body;

    if (!table || typeof id !== 'number') {
      return NextResponse.json(
        { error: 'Invalid request body. Expected { table: string, id: number }' },
        { status: 400 }
      );
    }

    if (table !== 'poles') {
      return NextResponse.json(
        { error: 'Only deletions from the "poles" table are supported via this route.' },
        { status: 403 }
      );
    }

    // Build a safe transaction to delete the pole and its related rows in one atomic operation
    const deletePoleTransaction = db.transaction((recordId: number) => {
      // Get the string pole_id which is used as the foreign key in other tables
      const pole = db.prepare('SELECT pole_id FROM poles WHERE id = ?').get(recordId) as { pole_id: string } | undefined;

      if (!pole) {
        throw new Error('POLE_NOT_FOUND');
      }

      const stringPoleId = pole.pole_id;

      // Cascade delete related records matching pole_id
      db.prepare('DELETE FROM load_cases WHERE pole_id = ?').run(stringPoleId);
      db.prepare('DELETE FROM usages WHERE pole_id = ?').run(stringPoleId);
      db.prepare('DELETE FROM ssp_plant_compliance WHERE pole_id = ?').run(stringPoleId);
      db.prepare('DELETE FROM load_case_parameters WHERE pole_id = ?').run(stringPoleId);
      db.prepare('DELETE FROM segment_stresses WHERE pole_id = ?').run(stringPoleId);

      // Finally, delete the parent pole record itself
      db.prepare('DELETE FROM poles WHERE id = ?').run(recordId);
    });

    try {
      deletePoleTransaction(id);
      return NextResponse.json({ 
        success: true, 
        message: `Successfully deleted pole ID ${id} and all related table data.` 
      });
    } catch (e: any) {
      if (e.message === 'POLE_NOT_FOUND') {
        return NextResponse.json(
          { error: `Pole with ID ${id} was not found.` },
          { status: 404 }
        );
      }
      throw e; // re-throw if it's an unexpected SQLite error
    }

  } catch (error: any) {
    console.error('Failed to handle deletion request:', error);
    return NextResponse.json(
      { error: 'Failed to process request', details: error.message },
      { status: 500 }
    );
  }
}
