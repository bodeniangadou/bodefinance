import { KINDS, POLES, ACCOUNT_TYPES, type Data, type Transaction } from './types';
import { dateFr, money } from './format';
import { balance } from './finance';

const accountName = (d: Data, id?: string | null) => d.accounts.find((a) => a.id === id)?.name || '';
export const HEAD = ['Date', 'Type', 'Montant', 'Compte', 'Vers', 'Catégorie', 'Note'];
export const toRow = (d: Data, t: Transaction): (string | number)[] => [dateFr(t.date), KINDS[t.kind], t.amount, accountName(d, t.account_id), accountName(d, t.to_account_id), t.category || '', t.note || ''];

// neutralise l'injection de formules à l'ouverture dans un tableur
const cell = (v: string | number) => {
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (d: Data, list: Transaction[]) => '﻿' + [HEAD, ...list.map((t) => toRow(d, t))].map((r) => r.map(cell).join(';')).join('\r\n');

export type Report = { title: string; period: string; currency: string; summary: [string, number][]; transactions: Transaction[]; chart?: { name: string; value: number }[] };

export async function toXlsx(d: Data, r: Report): Promise<ArrayBuffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MY FINANCE';
  const sheet = (name: string, head: string[], rows: (string | number)[][]) => {
    const ws = wb.addWorksheet(name);
    ws.addRow(head); ws.addRows(rows);
    ws.getRow(1).font = { bold: true, color: { argb: 'FF1C1917' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFACC15' } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.columns.forEach((c) => { c.width = 20; c.numFmt = '#,##0'; });
    return ws;
  };
  sheet('Résumé', ['Indicateur', 'Valeur'], [['Rapport', r.title], ['Période', r.period], ['Généré le', new Date().toLocaleString('fr-FR')], ...r.summary]);
  const ws = sheet('Opérations', HEAD, r.transactions.map((t) => toRow(d, t)));
  r.transactions.forEach((t, i) => { const c = ws.getCell(i + 2, 1); c.value = new Date(`${t.date}T00:00:00Z`); c.numFmt = 'dd/mm/yyyy'; });
  sheet('Comptes', ['Compte', 'Type', 'Pôle', 'Solde de départ', 'Solde actuel'], d.accounts.filter((a) => !a.archived).map((a) => [a.name, ACCOUNT_TYPES[a.type] || a.type, POLES[a.pole], a.initial_balance, balance(d, a.id)]));
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function toPdf(d: Data, r: Report): Promise<ArrayBuffer> {
  const { jsPDF } = await import('jspdf');
  const { autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF();
  doc.setFillColor(250, 204, 21).rect(0, 0, 210, 30, 'F');
  doc.setTextColor(28, 25, 23).setFontSize(18).text('MY FINANCE', 14, 13).setFontSize(12).text(r.title, 14, 22);
  doc.setFontSize(9).text(`Période : ${r.period}`, 14, 38).text(`Généré le ${new Date().toLocaleString('fr-FR')}`, 196, 38, { align: 'right' });
  const style = { headStyles: { fillColor: [250, 204, 21] as [number, number, number], textColor: [28, 25, 23] as [number, number, number] }, styles: { fontSize: 8 } };
  autoTable(doc, { ...style, startY: 43, head: [['Indicateur', 'Montant']], body: r.summary.map(([k, v]) => [k, money(v, r.currency)]) });
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  const bars = (r.chart || []).slice(0, 8);
  if (bars.length) {
    if (y + bars.length * 7 + 8 > 285) { doc.addPage(); y = 16; }
    doc.setFontSize(11).text('Répartition des dépenses', 14, y);
    const max = Math.max(...bars.map((b) => b.value), 1);
    bars.forEach((b, i) => { const yy = y + 4 + i * 7; doc.setFontSize(8).text(b.name.slice(0, 28), 14, yy + 4); doc.setFillColor(234, 179, 8).rect(65, yy, (b.value / max) * 90, 5, 'F'); doc.text(money(b.value, r.currency), 196, yy + 4, { align: 'right' }); });
    y += bars.length * 7 + 12;
  }
  const sum = (k: Transaction['kind']) => r.transactions.filter((t) => t.kind === k).reduce((s, t) => s + t.amount, 0);
  autoTable(doc, {
    ...style, startY: y, head: [['Date', 'Type', 'Compte', 'Catégorie', 'Note', 'Montant']],
    body: r.transactions.map((t) => [dateFr(t.date), KINDS[t.kind], accountName(d, t.account_id) + (t.to_account_id ? ` > ${accountName(d, t.to_account_id)}` : ''), t.category || '', t.note || '', money(t.amount, r.currency)]),
    foot: [['', '', '', '', 'Total revenus', money(sum('income'), r.currency)], ['', '', '', '', 'Total dépenses', money(sum('expense'), r.currency)]],
    footStyles: { fillColor: [254, 249, 195], textColor: 20 }, showFoot: 'lastPage',
  });
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFontSize(8).setTextColor(120).text(`Page ${i} / ${pages}`, 196, 291, { align: 'right' }); }
  return doc.output('arraybuffer');
}

export function download(name: string, content: BlobPart, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
