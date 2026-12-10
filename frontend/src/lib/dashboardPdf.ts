import type { ChartType } from './dashboards';
import { formatExportDate, formatExportTime } from './tableExport';

export interface DashboardPdfSlice {
  name: string;
  value: number;
  color: string;
}

export interface DashboardPdfChart {
  title: string;
  chartType?: ChartType;
  data: DashboardPdfSlice[];
}

export interface DashboardPdfRow {
  columns: 1 | 2;
  charts: DashboardPdfChart[];
}

interface PdfOptions {
  title?: string;
  charts?: DashboardPdfChart[];
  rows?: DashboardPdfRow[];
  subtitle: string;
  generatedBy: string;
}

const SCALE = 2;
const PAGE_W = 1100;
const MARGIN = 36;
const GAP = 20;
const HEADER = 98;

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function filename(at: Date, title?: string) {
  const stamp = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}_${pad(at.getHours())}${pad(at.getMinutes())}`;
  const slug = (title || 'Tablero')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return `${slug || 'Tablero'}_${stamp}.pdf`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let next = text;
  while (next.length > 1 && ctx.measureText(`${next}…`).width > maxWidth) {
    next = next.slice(0, -1);
  }
  return `${next}…`;
}

function drawPieChart(
  ctx: CanvasRenderingContext2D,
  chart: DashboardPdfChart,
  x: number,
  y: number,
  width: number
) {
  const pieRadius = 74;
  const cx = x + width / 2;
  const cy = y + 54 + 86;
  const total = chart.data.reduce((sum, slice) => sum + slice.value, 0);
  let angle = -Math.PI / 2;

  chart.data.forEach((slice) => {
    const sweep = total > 0 ? (slice.value / total) * Math.PI * 2 : 0;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, pieRadius, angle, angle + sweep);
    ctx.closePath();
    ctx.fillStyle = slice.color;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    angle += sweep;
  });

  let legendY = cy + pieRadius + 18;
  ctx.font = '14px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  chart.data.slice(0, 10).forEach((slice) => {
    const percent = total > 0 ? Math.round((slice.value / total) * 100) : 0;
    ctx.fillStyle = slice.color;
    ctx.beginPath();
    ctx.arc(x + 24, legendY + 7, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillText(fitText(ctx, `${slice.name}  ${slice.value} (${percent}%)`, width - 56), x + 38, legendY);
    legendY += 22;
  });
}

function drawColumnChart(
  ctx: CanvasRenderingContext2D,
  chart: DashboardPdfChart,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const items = chart.data.slice(0, 12);
  const padL = 44;
  const padR = 20;
  const padT = 62;
  const padB = 52;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const baseY = y + padT + plotH;
  const maxVal = Math.max(1, ...items.map((item) => item.value));

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + padL, baseY);
  ctx.lineTo(x + width - padR, baseY);
  ctx.stroke();

  const slotW = plotW / Math.max(1, items.length);
  const barW = Math.min(48, Math.max(14, slotW * 0.58));

  items.forEach((item, idx) => {
    const barH = (item.value / maxVal) * Math.max(20, plotH - 18);
    const bx = x + padL + idx * slotW + (slotW - barW) / 2;
    const by = baseY - barH;

    ctx.fillStyle = item.color || '#2563eb';
    roundRect(ctx, bx, by, barW, barH, 4);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(String(item.value), bx + barW / 2, by - 4);

    ctx.fillStyle = '#475569';
    ctx.font = '12px Inter, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(fitText(ctx, item.name, Math.max(36, slotW - 4)), bx + barW / 2, baseY + 8);
  });
}

function drawBarChart(
  ctx: CanvasRenderingContext2D,
  chart: DashboardPdfChart,
  x: number,
  y: number,
  width: number
) {
  const items = chart.data.slice(0, 10);
  const labelW = Math.min(180, width * 0.34);
  const valueW = 44;
  const barAreaW = Math.max(60, width - labelW - valueW - 44);
  const maxVal = Math.max(1, ...items.map((item) => item.value));

  let rowY = y + 60;
  const barH = 18;

  items.forEach((item) => {
    ctx.fillStyle = '#334155';
    ctx.font = '13px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitText(ctx, item.name, labelW - 8), x + 18, rowY + barH / 2);

    const bw = Math.max(4, (item.value / maxVal) * barAreaW);
    const bx = x + 18 + labelW;
    ctx.fillStyle = item.color || '#2563eb';
    roundRect(ctx, bx, rowY, bw, barH, 4);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.fillText(String(item.value), bx + bw + 8, rowY + barH / 2);

    rowY += 28;
  });
}

function drawLineChart(
  ctx: CanvasRenderingContext2D,
  chart: DashboardPdfChart,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const items = chart.data.slice(0, 20);
  const padL = 44;
  const padR = 24;
  const padT = 64;
  const padB = 50;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const baseY = y + padT + plotH;
  const maxVal = Math.max(1, ...items.map((item) => item.value));

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + padL, baseY);
  ctx.lineTo(x + width - padR, baseY);
  ctx.stroke();

  const points = items.map((item, idx) => {
    const px =
      items.length === 1 ? x + padL + plotW / 2 : x + padL + (idx / (items.length - 1)) * plotW;
    const py = baseY - (item.value / maxVal) * Math.max(20, plotH - 16);
    return { x: px, y: py, item };
  });

  const strokeColor = items[0]?.color || '#2563eb';
  if (points.length > 1) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
  }

  const labelStep = Math.max(1, Math.ceil(points.length / 8));
  points.forEach((pt, idx) => {
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(String(pt.item.value), pt.x, pt.y - 6);

    if (idx % labelStep === 0 || idx === points.length - 1) {
      ctx.fillStyle = '#475569';
      ctx.font = '11px Inter, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(fitText(ctx, pt.item.name, 56), pt.x, baseY + 8);
    }
  });
}

function cardHeight(chart: DashboardPdfChart) {
  const kind = chart.chartType || 'pie';
  if (kind === 'pie') {
    return 48 + 190 + Math.min(10, chart.data.length) * 22 + 22;
  }
  if (kind === 'bar') {
    return Math.max(240, 74 + Math.min(10, chart.data.length) * 28 + 18);
  }
  return 290;
}

function drawChartCard(
  ctx: CanvasRenderingContext2D,
  chart: DashboardPdfChart,
  x: number,
  y: number,
  width: number,
  height: number
) {
  roundRect(ctx, x, y, width, height, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '600 17px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(fitText(ctx, chart.title, width - 32), x + 16, y + 16);

  if (chart.data.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '14px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sin datos para los filtros aplicados', x + width / 2, y + height / 2);
    return;
  }

  const kind = chart.chartType || 'pie';
  if (kind === 'column') {
    drawColumnChart(ctx, chart, x, y, width, height);
  } else if (kind === 'bar') {
    drawBarChart(ctx, chart, x, y, width);
  } else if (kind === 'line') {
    drawLineChart(ctx, chart, x, y, width, height);
  } else {
    drawPieChart(ctx, chart, x, y, width);
  }
}

function normalizeRows(options: PdfOptions): DashboardPdfRow[] {
  if (options.rows && options.rows.length > 0) {
    return options.rows.filter((row) => row.charts.length > 0);
  }
  const list = options.charts || [];
  const rows: DashboardPdfRow[] = [];
  for (let i = 0; i < list.length; i += 2) {
    const slice = list.slice(i, i + 2);
    rows.push({ columns: slice.length > 1 ? 2 : 1, charts: slice });
  }
  return rows;
}

function rowHeight(row: DashboardPdfRow) {
  return Math.max(...row.charts.map(cardHeight));
}

function paintPage(rows: DashboardPdfRow[], options: PdfOptions, at: Date, showHeader: boolean) {
  const headerHeight = showHeader ? HEADER : 28;
  const bodyHeight = rows.reduce((sum, row) => sum + rowHeight(row) + GAP, 0);
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W * SCALE;
  canvas.height = (headerHeight + bodyHeight + 8) * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo preparar el PDF');
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, PAGE_W, canvas.height / SCALE);

  if (showHeader) {
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 26px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(fitText(ctx, options.title || 'Tablero', PAGE_W - MARGIN * 2), MARGIN, 22);
    ctx.fillStyle = '#475569';
    ctx.font = '14px Inter, sans-serif';
    ctx.fillText(fitText(ctx, options.subtitle, PAGE_W - MARGIN * 2), MARGIN, 56);
    ctx.fillText(
      `Generado por ${options.generatedBy || 'Usuario'} · ${formatExportDate(at)} ${formatExportTime(at)}`,
      MARGIN,
      76
    );
  }

  let y = headerHeight;
  rows.forEach((row) => {
    const h = rowHeight(row);
    const cols = row.columns === 2 && row.charts.length > 1 ? 2 : 1;
    const cardW = (PAGE_W - MARGIN * 2 - GAP * (cols - 1)) / cols;
    row.charts.forEach((chart, idx) => {
      drawChartCard(ctx, chart, MARGIN + idx * (cardW + GAP), y, cardW, h);
    });
    y += h + GAP;
  });

  return canvas;
}

function paginateRows(rows: DashboardPdfRow[]) {
  const pages: DashboardPdfRow[][] = [];
  let current: DashboardPdfRow[] = [];
  let currentHeight = HEADER;
  const limit = 1480;

  rows.forEach((row) => {
    const h = rowHeight(row) + GAP;
    if (current.length > 0 && currentHeight + h > limit) {
      pages.push(current);
      current = [row];
      currentHeight = 28 + h;
      return;
    }
    current.push(row);
    currentHeight += h;
  });

  if (current.length) pages.push(current);
  return pages;
}

export async function downloadDashboardPdf(options: PdfOptions) {
  const rows = normalizeRows(options);
  if (rows.length === 0) {
    throw new Error('No hay gráficos para exportar');
  }
  const at = new Date();
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 8;
  const contentWidth = pageWidth - margin * 2;
  const pages = paginateRows(rows);

  pages.forEach((pageRows, index) => {
    if (index > 0) pdf.addPage();
    const canvas = paintPage(pageRows, options, at, index === 0);
    const pageHeight = pdf.internal.pageSize.getHeight();
    let drawWidth = contentWidth;
    let drawHeight = (canvas.height * contentWidth) / canvas.width;
    if (drawHeight > pageHeight - margin * 2) {
      drawHeight = pageHeight - margin * 2;
      drawWidth = (canvas.width * drawHeight) / canvas.height;
    }
    const x = margin + (contentWidth - drawWidth) / 2;
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', x, margin, drawWidth, drawHeight);
  });

  const outName = filename(at, options.title);
  pdf.save(outName);
  return outName;
}
