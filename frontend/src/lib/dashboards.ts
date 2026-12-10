import { apiFetch } from './api';

export type ChartType = 'pie' | 'column' | 'bar' | 'line';

export type DashboardMetric =
  | 'by_status'
  | 'by_priority'
  | 'by_type'
  | 'by_sla'
  | 'by_category'
  | 'by_subcategory'
  | 'by_group'
  | 'by_technician'
  | 'created_over_time'
  | 'resolved_over_time';

export interface DashboardFilters {
  status?: string[];
  priority?: string[];
  categories?: string[];
  group_ids?: number[];
  technician_ids?: Array<number | 'unassigned'>;
  date_from?: string;
  date_to?: string;
  resolved_from?: string;
  resolved_to?: string;
}

export interface DashboardChartConfig {
  id: string;
  title?: string;
  chartType: ChartType;
  metric: DashboardMetric;
}

export interface DashboardRow {
  id: string;
  columns: 1 | 2;
  charts: Array<DashboardChartConfig | null>;
}

export interface DashboardRecord {
  id: number | string;
  name: string;
  description?: string;
  is_predefined?: boolean;
  filters: DashboardFilters;
  layout: DashboardRow[];
  created_at?: string;
  updated_at?: string;
}

export interface ChartDatum {
  key: string;
  name: string;
  value: number;
  color: string;
}

export interface DashboardChartResult {
  data: ChartDatum[];
  total: number;
  note?: string;
}

export interface DashboardSummary {
  total: number;
  open: number;
  inProgress: number;
  onHold: number;
  resolved: number;
}

export interface DashboardQueryResponse {
  summary: DashboardSummary;
  charts: Record<string, DashboardChartResult>;
}

export interface DashboardFilterOptions {
  groups: { id: number; name: string }[];
  technicians: { id: number; email: string }[];
}

export interface DashboardsListResponse {
  predefined: DashboardRecord[];
  custom: DashboardRecord[];
}

export const CHART_TYPE_OPTIONS: { value: ChartType; label: string; description: string }[] = [
  { value: 'pie', label: 'Torta', description: 'Proporción del total por categoría' },
  { value: 'column', label: 'Columnas', description: 'Comparación vertical de valores' },
  { value: 'bar', label: 'Barras', description: 'Comparación horizontal, ideal para nombres largos' },
  { value: 'line', label: 'Líneas', description: 'Evolución o tendencia continua' }
];

export const METRIC_OPTIONS: { value: DashboardMetric; label: string; hint?: string }[] = [
  { value: 'by_status', label: 'Tickets por estado' },
  { value: 'by_priority', label: 'Tickets por prioridad', hint: 'Solo incidentes' },
  { value: 'by_type', label: 'Tickets por tipo (Incidente / Requerimiento)' },
  { value: 'by_sla', label: 'Estado de cumplimiento de SLA', hint: 'Solo incidentes' },
  { value: 'by_category', label: 'Tickets por categoría' },
  { value: 'by_subcategory', label: 'Tickets por subcategoría' },
  { value: 'by_group', label: 'Tickets por mesa de ayuda' },
  { value: 'by_technician', label: 'Tickets por técnico asignado' },
  { value: 'created_over_time', label: 'Tickets creados por fecha', hint: 'Ideal para líneas o columnas' },
  { value: 'resolved_over_time', label: 'Tickets resueltos por fecha', hint: 'Ideal para líneas o columnas' }
];

export function getMetricLabel(metric: DashboardMetric): string {
  return METRIC_OPTIONS.find((item) => item.value === metric)?.label || metric;
}

export function getChartTypeLabel(chartType: ChartType): string {
  return CHART_TYPE_OPTIONS.find((item) => item.value === chartType)?.label || chartType;
}

export function emptyDashboardFilters(): DashboardFilters {
  return {};
}

export function countActiveFilters(filters: DashboardFilters): number {
  let count = 0;
  if (filters.status?.length) count += 1;
  if (filters.priority?.length) count += 1;
  if (filters.categories?.length) count += 1;
  if (filters.group_ids?.length) count += 1;
  if (filters.technician_ids?.length) count += 1;
  if (filters.date_from || filters.date_to) count += 1;
  if (filters.resolved_from || filters.resolved_to) count += 1;
  return count;
}

export function collectRowCharts(layout: DashboardRow[]): DashboardChartConfig[] {
  const result: DashboardChartConfig[] = [];
  for (const row of layout) {
    for (const chart of row.charts) {
      if (chart) result.push(chart);
    }
  }
  return result;
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function parseResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof body?.message === 'string' ? body.message : fallbackMessage);
  }
  return body as T;
}

export async function fetchDashboards(): Promise<DashboardsListResponse> {
  const res = await apiFetch('/dashboards');
  return parseResponse<DashboardsListResponse>(res, 'No se pudieron cargar los tableros');
}

export async function fetchDashboardById(id: number | string): Promise<DashboardRecord> {
  const res = await apiFetch(`/dashboards/${id}`);
  return parseResponse<DashboardRecord>(res, 'No se pudo cargar el tablero');
}

export async function createDashboard(payload: {
  name: string;
  filters: DashboardFilters;
  layout: DashboardRow[];
}): Promise<DashboardRecord> {
  const res = await apiFetch('/dashboards', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return parseResponse<DashboardRecord>(res, 'No se pudo crear el tablero');
}

export async function updateDashboard(
  id: number | string,
  payload: {
    name: string;
    filters: DashboardFilters;
    layout: DashboardRow[];
  }
): Promise<DashboardRecord> {
  const res = await apiFetch(`/dashboards/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return parseResponse<DashboardRecord>(res, 'No se pudo actualizar el tablero');
}

export async function deleteDashboard(id: number | string): Promise<void> {
  const res = await apiFetch(`/dashboards/${id}`, { method: 'DELETE' });
  await parseResponse(res, 'No se pudo eliminar el tablero');
}

export async function fetchDashboardFilterOptions(): Promise<DashboardFilterOptions> {
  const res = await apiFetch('/dashboards/filter-options');
  return parseResponse<DashboardFilterOptions>(res, 'No se pudieron cargar las opciones de filtro');
}

export async function queryDashboardData(payload: {
  filters: DashboardFilters;
  charts: { id: string; metric: DashboardMetric; chartType?: ChartType }[];
}): Promise<DashboardQueryResponse> {
  const res = await apiFetch('/dashboards/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return parseResponse<DashboardQueryResponse>(res, 'No se pudieron consultar los datos del tablero');
}
