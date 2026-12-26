import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportToExcel(filename, sheetName, columns, rows) {
  const data = rows.map((r) => {
    const obj = {};
    columns.forEach((c) => {
      obj[c.header] = typeof c.accessor === 'function' ? c.accessor(r) : r[c.accessor];
    });
    return obj;
  });
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportToPDF(filename, title, subtitle, columns, rows, summaryPairs = []) {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Brand header bar
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('PharmaPal', 14, 11);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(title, 14, 18);
  doc.setFontSize(8.5);
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - 14, 18, { align: 'right' });

  let y = 32;
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(9);
  if (subtitle) {
    doc.text(subtitle, 14, y);
    y += 7;
  }

  if (summaryPairs.length > 0) {
    const line = summaryPairs.map(([k, v]) => `${k}: ${v}`).join('    |    ');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(line, 14, y);
    doc.setFont('helvetica', 'normal');
    y += 6;
  }

  const head = [columns.map((c) => c.header)];
  const body = rows.map((r) =>
    columns.map((c) => {
      const v = typeof c.accessor === 'function' ? c.accessor(r) : r[c.accessor];
      return v === null || v === undefined ? '' : String(v);
    })
  );

  autoTable(doc, {
    startY: y + 2,
    head,
    body,
    theme: 'striped',
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  doc.save(`${filename}.pdf`);
}
