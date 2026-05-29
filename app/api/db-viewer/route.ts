import { NextResponse } from 'next/server';
import db from '../../../lib/database';

export async function GET() {
  try {
    const tables = [
      'poles',
      'load_cases',
      'usages',
      'ssp_plant_compliance',
      'load_case_parameters',
      'segment_stresses'
    ];

    const result: Record<string, any> = {
      summary: {},
      data: {}
    };

    for (const table of tables) {
      // Fetch all rows for the table
      const rows = db.prepare(`SELECT * FROM ${table}`).all();
      
      // Fetch row count for the table
      const countResult = db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get() as { count: number };
      
      result.data[table] = rows;
      result.summary[table] = {
        rowCount: countResult.count
      };
    }

    // Add a virtual synthetic table for allowable limits since they are hardcoded
    const allowableLimits = [
      { category: 'SHAFT', rule: 'Minimum thickness', limit: '0.1875 in (3/16")' },
      { category: 'SHAFT', rule: 'Tube max length', limit: 't <= 0.5" → 53ft, t <= 0.75" → 40ft, t <= 0.875" → 17ft, else 12ft' },
      { category: 'SHAFT', rule: 'Tube max W/T', limit: 'Warning if > 30, Fail if > 35' },
      { category: 'SHAFT', rule: 'Tube min diameter', limit: 'Depends on thickness (e.g., t <= 0.3125" → 9in)' },
      { category: 'USAGE', rule: 'Max pole usage', limit: 'Warning if > 95%, Fail if > 99.5%' },
      { category: 'USAGE', rule: 'Max base plate usage', limit: 'Warning if > 95%, Fail if > 99.5%' },
      { category: 'TAPER', rule: 'Taper range', limit: '0.15 - 0.50 in/ft' },
      { category: 'BOLTS', rule: 'Base plate hole diameter', limit: 'Calculated dynamically based on base diameter' },
      { category: 'MATERIAL', rule: 'Minimum Fa', limit: '60 ksi' },
      { category: 'LAP LENGTH', rule: 'Min tube overlap lap length', limit: '1.1 × 1.5 × inner diameter' }
    ];

    result.data['allowable_limits'] = allowableLimits;
    result.summary['allowable_limits'] = { rowCount: allowableLimits.length };

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Failed to query database:', error);
    return NextResponse.json(
      { error: 'Failed to read from the database', details: error.message },
      { status: 500 }
    );
  }
}
