import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { type, period, rows } = body;

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(type === "sold" ? "List Sold" : "Laporan Keuangan");

  if (Array.isArray(rows) && rows.length > 0) {
    ws.columns = Object.keys(rows[0]).map((key) => ({ header: key, key, width: 22 }));
    rows.forEach((r: any) => ws.addRow(r));
  } else {
    ws.addRow(["Tidak ada data untuk periode " + (period || "")]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="TCGVault-${type}-${period || "all"}.xlsx"`,
    },
  });
}
