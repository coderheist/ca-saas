// ===========================================
// Import Template Download API Route
// ===========================================
// GET /api/imports/templates/[type] - Download import template
// ===========================================

import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import {
  CLIENT_IMPORT_COLUMNS,
  COMPLIANCE_UPDATE_COLUMNS,
  type ImportType,
} from '@/domain/import';

interface RouteParams {
  params: Promise<{ type: string }>;
}

// GET /api/imports/templates/[type] - Download template Excel file
export async function GET(request: Request, params: RouteParams) {
  try {
    const { type } = await params.params;
    const importType = type.toUpperCase().replace(/-/g, '_') as ImportType;

    let headers: string[];
    let sampleData: Record<string, string>[];
    let fileName: string;

    if (importType === 'CLIENT_BULK_IMPORT') {
      // Client import template
      headers = [
        'Client Name',
        'GSTIN',
        'Filing Type',
        'Contact Email',
        'Contact Phone',
        'Assigned Staff',
        'State',
        'PAN',
      ];

      sampleData = [
        {
          'Client Name': 'ABC Trading Co.',
          'GSTIN': '27AAAAA0000A1Z5',
          'Filing Type': 'MONTHLY',
          'Contact Email': 'contact@abctrading.com',
          'Contact Phone': '9876543210',
          'Assigned Staff': 'John Doe',
          'State': 'Maharashtra',
          'PAN': 'AAAAA0000A',
        },
        {
          'Client Name': 'XYZ Services Pvt Ltd',
          'GSTIN': '29BBBBB0000B1Z7',
          'Filing Type': 'QUARTERLY',
          'Contact Email': 'accounts@xyzservices.in',
          'Contact Phone': '9123456789',
          'Assigned Staff': 'Jane Smith',
          'State': 'Karnataka',
          'PAN': 'BBBBB0000B',
        },
      ];

      fileName = 'client-import-template.xlsx';

    } else if (importType === 'COMPLIANCE_STATUS_UPDATE') {
      // Compliance update template
      headers = [
        'Client',
        'Period',
        'Return Type',
        'Status',
        'Filed Date',
        'ARN',
      ];

      sampleData = [
        {
          'Client': 'ABC Trading Co.',
          'Period': '2024-01',
          'Return Type': 'GSTR3B',
          'Status': 'FILED',
          'Filed Date': '2024-02-15',
          'ARN': 'AA0000000000001',
        },
        {
          'Client': '27AAAAA0000A1Z5',
          'Period': '2024-01',
          'Return Type': 'GSTR1',
          'Status': 'FILED',
          'Filed Date': '2024-02-11',
          'ARN': 'AA0000000000002',
        },
      ];

      fileName = 'compliance-status-template.xlsx';

    } else {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_TYPE', message: 'Invalid template type' } },
        { status: 400 }
      );
    }

    // Create workbook with data and instructions
    const wb = XLSX.utils.book_new();

    // Data sheet
    const ws = XLSX.utils.json_to_sheet(sampleData, { header: headers });

    // Set column widths
    ws['!cols'] = headers.map(() => ({ wch: 25 }));

    XLSX.utils.book_append_sheet(wb, ws, 'Data');

    // Instructions sheet
    const instructions = getInstructions(importType);
    const instructionWs = XLSX.utils.aoa_to_sheet(instructions);
    instructionWs['!cols'] = [{ wch: 20 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(wb, instructionWs, 'Instructions');

    // Generate buffer
    const buffer = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': buffer.length.toString(),
      },
    });

  } catch (error) {
    console.error('Failed to generate template:', error);
    return NextResponse.json(
      { success: false, error: { code: 'TEMPLATE_ERROR', message: 'Failed to generate template' } },
      { status: 500 }
    );
  }
}

function getInstructions(importType: ImportType): string[][] {
  if (importType === 'CLIENT_BULK_IMPORT') {
    return [
      ['Column', 'Instructions'],
      ['Client Name', 'Required. The business/company name. Max 200 characters.'],
      ['GSTIN', 'Optional. 15-character GST Identification Number. Format: 2-digit state code + 10 PAN chars + 1 entity + Z + checksum.'],
      ['Filing Type', 'Optional. One of: MONTHLY, QUARTERLY, ANNUALLY. Defaults to MONTHLY if not specified.'],
      ['Contact Email', 'Optional. Valid email address for client communication.'],
      ['Contact Phone', 'Optional. Phone number. Max 15 characters.'],
      ['Assigned Staff', 'Optional. Name or email of staff member in your firm to assign this client to.'],
      ['State', 'Optional. State name for the client location.'],
      ['PAN', 'Optional. 10-character Permanent Account Number.'],
      ['', ''],
      ['Notes:', ''],
      ['', '- Delete the sample rows before importing your data'],
      ['', '- Column headers can be in any case (case-insensitive)'],
      ['', '- GSTIN must be unique - duplicates will be rejected'],
      ['', '- Maximum 1000 rows per import'],
    ];
  }

  return [
    ['Column', 'Instructions'],
    ['Client', 'Required. Client name or GSTIN to identify the client.'],
    ['Period', 'Required. Return period in YYYY-MM format (e.g., 2024-01 for January 2024).'],
    ['Return Type', 'Required. One of: GSTR1, GSTR3B, GSTR9, GSTR9C.'],
    ['Status', 'Required. One of: DRAFT, PREPARED, FILED.'],
    ['Filed Date', 'Optional. Date when the return was filed. Format: YYYY-MM-DD.'],
    ['ARN', 'Optional. Acknowledgment Reference Number from GST portal.'],
    ['', ''],
    ['Notes:', ''],
    ['', '- Delete the sample rows before importing your data'],
    ['', '- Client can be identified by either business name or GSTIN'],
    ['', '- If a return for the period/type already exists, it will be updated'],
    ['', '- Maximum 1000 rows per import'],
  ];
}
