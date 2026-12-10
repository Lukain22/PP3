const db = require('../db/db');
const { enrichTicket } = require('./sla');
const { VALID_STATUSES, VALID_PRIORITIES, VALID_CATEGORIES } = require('./ticketFilters');

const VALID_CHART_TYPES = ['pie', 'column', 'bar', 'line'];

const VALID_METRICS = [
  'by_status',
  'by_priority',
  'by_type',
  'by_sla',
  'by_category',
  'by_subcategory',
  'by_group',
  'by_technician',
  'created_over_time',
  'resolved_over_time'
];

const METRIC_LABELS = {
  by_status: 'Distribución por estado',
  by_priority: 'Distribución por prioridad',
  by_type: 'Distribución por tipo',
  by_sla: 'Distribución por SLA',
  by_category: 'Distribución por categoría',
  by_subcategory: 'Distribución por subcategoría',
  by_group: 'Distribución por mesa de ayuda',
  by_technician: 'Distribución por técnico',
  created_over_time: 'Tickets creados por fecha',
  resolved_over_time: 'Tickets resueltos por fecha'
};

const STATUS_LABELS = {
  open: 'Abiertos',
  'in-progress': 'En proceso',
  'on-hold': 'En espera',
  resolved: 'Resueltos'
};

const STATUS_COLORS = {
  open: '#60A5FA',
  'in-progress': '#4F46E5',
  'on-hold': '#94A3B8',
  resolved: '#34D399'
};

const PRIORITY_LABELS = {
  high: 'Alta',
  medium: 'Media',
  low: 'Baja'
};

const PRIORITY_COLORS = {
  high: '#F87171',
  medium: '#FBBF24',
  low: '#38BDF8'
};

const TYPE_LABELS = {
  incident: 'Incidente',
  requirement: 'Requerimiento'
};

const TYPE_COLORS = {
  incident: '#ef4444',
  requirement: '#3b82f6'
};

const SLA_LABELS = {
  on_track: 'En tiempo',
  at_risk: 'Por vencer',
  breached: 'Vencido',
  met: 'Cumplido',
  paused: 'Pausado'
};

const SLA_COLORS = {
  on_track: '#34D399',
  at_risk: '#FB923C',
  breached: '#F87171',
  met: '#60A5FA',
  paused: '#94A3B8'
};

const DYNAMIC_PALETTE = [
  '#1d4ed8',
  '#047857',
  '#b45309',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#0d9488',
  '#4f46e5',
  '#dc2626',
  '#65a30d'
];

const PREDEFINED_DASHBOARDS = [
  {
    id: 'preset:general',
    name: 'Resumen general',
    description: 'Vista global de estados, tipos, prioridades y cumplimiento de SLA.',
    is_predefined: true,
    filters: {},
    layout: [
      {
        id: 'row-general-1',
        columns: 2,
        charts: [
          {
            id: 'chart-general-status',
            title: 'Distribución por estado',
            chartType: 'pie',
            metric: 'by_status'
          },
          {
            id: 'chart-general-type',
            title: 'Distribución por tipo',
            chartType: 'pie',
            metric: 'by_type'
          }
        ]
      },
      {
        id: 'row-general-2',
        columns: 2,
        charts: [
          {
            id: 'chart-general-priority',
            title: 'Distribución por prioridad',
            chartType: 'column',
            metric: 'by_priority'
          },
          {
            id: 'chart-general-sla',
            title: 'Distribución por SLA',
            chartType: 'bar',
            metric: 'by_sla'
          }
        ]
      },
      {
        id: 'row-general-3',
        columns: 1,
        charts: [
          {
            id: 'chart-general-trend',
            title: 'Tickets creados por fecha',
            chartType: 'line',
            metric: 'created_over_time'
          }
        ]
      }
    ]
  },
  {
    id: 'preset:sla',
    name: 'Seguimiento de SLA y resolución',
    description: 'Control de incidentes por SLA, prioridad y ritmo de resolución.',
    is_predefined: true,
    filters: {},
    layout: [
      {
        id: 'row-sla-1',
        columns: 2,
        charts: [
          {
            id: 'chart-sla-status',
            title: 'Estado del SLA',
            chartType: 'pie',
            metric: 'by_sla'
          },
          {
            id: 'chart-sla-priority',
            title: 'Incidentes por prioridad',
            chartType: 'column',
            metric: 'by_priority'
          }
        ]
      },
      {
        id: 'row-sla-2',
        columns: 1,
        charts: [
          {
            id: 'chart-sla-resolved',
            title: 'Tickets resueltos por fecha',
            chartType: 'line',
            metric: 'resolved_over_time'
          }
        ]
      }
    ]
  },
  {
    id: 'preset:operacion',
    name: 'Carga operativa y categorías',
    description: 'Distribución por mesa de ayuda, técnicos asignados y categorías.',
    is_predefined: true,
    filters: {},
    layout: [
      {
        id: 'row-op-1',
        columns: 2,
        charts: [
          {
            id: 'chart-op-group',
            title: 'Tickets por mesa de ayuda',
            chartType: 'bar',
            metric: 'by_group'
          },
          {
            id: 'chart-op-tech',
            title: 'Tickets por técnico',
            chartType: 'column',
            metric: 'by_technician'
          }
        ]
      },
      {
        id: 'row-op-2',
        columns: 1,
        charts: [
          {
            id: 'chart-op-category',
            title: 'Tickets por categoría',
            chartType: 'bar',
            metric: 'by_category'
          }
        ]
      }
    ]
  }
];

const initDashboardsTable = () => {
  const sql = `
    CREATE TABLE IF NOT EXISTS user_dashboards (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      name VARCHAR(120) NOT NULL,
      filters JSON NOT NULL,
      layout JSON NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;

  db.query(sql, (err) => {
    if (err) {
      console.error('Error creando tabla user_dashboards:', err.code);
      return;
    }
    console.log('Tabla user_dashboards lista');
  });
};

const isIsoDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());

const asArray = (value) => {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === '') return [];
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const normalizeDashboardFilters = (raw) => {
  let source = raw;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      source = {};
    }
  }
  source = source && typeof source === 'object' ? source : {};

  const result = {};

  const status = [...new Set(asArray(source.status).filter((v) => VALID_STATUSES.includes(v)))];
  if (status.length) result.status = status;

  const priority = [...new Set(asArray(source.priority).filter((v) => VALID_PRIORITIES.includes(v)))];
  if (priority.length) result.priority = priority;

  const categories = [...new Set(asArray(source.categories).filter((v) => VALID_CATEGORIES.includes(v)))];
  if (categories.length) result.categories = categories;

  const groupIds = [
    ...new Set(
      asArray(source.group_ids)
        .map((v) => parseInt(v, 10))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  ];
  if (groupIds.length) result.group_ids = groupIds;

  const techParts = asArray(source.technician_ids);
  const technicianIds = [];
  const seenTech = new Set();
  for (const part of techParts) {
    if (part === 'unassigned') {
      if (!seenTech.has('unassigned')) {
        seenTech.add('unassigned');
        technicianIds.push('unassigned');
      }
      continue;
    }
    const id = parseInt(part, 10);
    if (Number.isInteger(id) && id > 0 && !seenTech.has(id)) {
      seenTech.add(id);
      technicianIds.push(id);
    }
  }
  if (technicianIds.length) result.technician_ids = technicianIds;

  const normalizeRange = (fromKey, toKey) => {
    let from = isIsoDate(source[fromKey]) ? source[fromKey].trim() : null;
    let to = isIsoDate(source[toKey]) ? source[toKey].trim() : null;
    if (from && to && from > to) {
      const tmp = from;
      from = to;
      to = tmp;
    }
    if (from) result[fromKey] = from;
    if (to) result[toKey] = to;
  };

  normalizeRange('date_from', 'date_to');
  normalizeRange('resolved_from', 'resolved_to');

  return result;
};

const normalizeChartItem = (item, fallbackId) => {
  if (!item || typeof item !== 'object') return null;
  const chartType = VALID_CHART_TYPES.includes(item.chartType) ? item.chartType : null;
  const metric = VALID_METRICS.includes(item.metric) ? item.metric : null;
  if (!chartType || !metric) return null;

  const rawTitle = typeof item.title === 'string' ? item.title.trim().slice(0, 120) : '';
  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : fallbackId,
    title: rawTitle || METRIC_LABELS[metric],
    chartType,
    metric
  };
};

const normalizeDashboardLayout = (raw) => {
  let source = raw;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      source = [];
    }
  }
  if (!Array.isArray(source)) return [];

  const rows = [];
  source.slice(0, 30).forEach((row, rowIndex) => {
    if (!row || typeof row !== 'object') return;
    const rawCharts = Array.isArray(row.charts) ? row.charts : [];
    const columns = row.columns === 2 || rawCharts.filter(Boolean).length >= 2 ? 2 : 1;
    const charts = [];

    for (let i = 0; i < columns; i += 1) {
      const normalized = normalizeChartItem(rawCharts[i], `chart-${rowIndex + 1}-${i + 1}`);
      if (normalized) charts.push(normalized);
      else charts.push(null);
    }

    if (charts.some(Boolean)) {
      rows.push({
        id:
          typeof row.id === 'string' && row.id.trim()
            ? row.id.trim().slice(0, 64)
            : `row-${rowIndex + 1}`,
        columns,
        charts
      });
    }
  });

  return rows;
};

const formatDateKey = (value) => {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDateLabel = (isoDay) => {
  const [y, m, d] = isoDay.split('-');
  if (!y || !m || !d) return isoDay;
  return `${d}/${m}`;
};

const countByOrderedMap = (tickets, getKey, order, labels, colors) => {
  const counts = {};
  for (const ticket of tickets) {
    const key = getKey(ticket);
    if (!key) continue;
    counts[key] = (counts[key] || 0) + 1;
  }

  return order
    .filter((key) => counts[key] > 0)
    .map((key) => ({
      key,
      name: labels[key] || key,
      value: counts[key],
      color: colors[key] || '#64748b'
    }));
};

const countByDynamicKey = (tickets, getKey, fallbackLabel) => {
  const counts = {};
  for (const ticket of tickets) {
    const raw = getKey(ticket);
    const label = raw && String(raw).trim() ? String(raw).trim() : fallbackLabel;
    counts[label] = (counts[label] || 0) + 1;
  }

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .map(([name, value], idx) => ({
      key: name,
      name,
      value,
      color: name === fallbackLabel ? '#94a3b8' : DYNAMIC_PALETTE[idx % DYNAMIC_PALETTE.length]
    }));
};

const countByDateField = (tickets, getDate, color) => {
  const counts = {};
  for (const ticket of tickets) {
    const key = formatDateKey(getDate(ticket));
    if (!key) continue;
    counts[key] = (counts[key] || 0) + 1;
  }

  return Object.keys(counts)
    .sort()
    .map((isoDay) => ({
      key: isoDay,
      name: formatDateLabel(isoDay),
      value: counts[isoDay],
      color
    }));
};

const aggregateMetric = (enrichedTickets, metric) => {
  switch (metric) {
    case 'by_status':
      return {
        data: countByOrderedMap(
          enrichedTickets,
          (t) => t.status,
          ['open', 'in-progress', 'on-hold', 'resolved'],
          STATUS_LABELS,
          STATUS_COLORS
        )
      };

    case 'by_priority': {
      const incidents = enrichedTickets.filter((t) => (t.type || 'incident') === 'incident');
      return {
        data: countByOrderedMap(
          incidents,
          (t) => t.priority || 'medium',
          ['high', 'medium', 'low'],
          PRIORITY_LABELS,
          PRIORITY_COLORS
        ),
        note: 'Solo aplica a incidentes'
      };
    }

    case 'by_type':
      return {
        data: countByOrderedMap(
          enrichedTickets,
          (t) => t.type || 'incident',
          ['incident', 'requirement'],
          TYPE_LABELS,
          TYPE_COLORS
        )
      };

    case 'by_sla': {
      const incidents = enrichedTickets.filter(
        (t) => (t.type || 'incident') === 'incident' && t.sla_status
      );
      return {
        data: countByOrderedMap(
          incidents,
          (t) => t.sla_status,
          ['on_track', 'at_risk', 'breached', 'met', 'paused'],
          SLA_LABELS,
          SLA_COLORS
        ),
        note: 'Solo aplica a incidentes'
      };
    }

    case 'by_category':
      return {
        data: countByDynamicKey(enrichedTickets, (t) => t.category, 'Sin categoría')
      };

    case 'by_subcategory':
      return {
        data: countByDynamicKey(enrichedTickets, (t) => t.subcategory, 'Sin subcategoría')
      };

    case 'by_group':
      return {
        data: countByDynamicKey(enrichedTickets, (t) => t.group_name, 'Sin grupo')
      };

    case 'by_technician':
      return {
        data: countByDynamicKey(enrichedTickets, (t) => t.technician_email, 'Sin asignar')
      };

    case 'created_over_time':
      return {
        data: countByDateField(enrichedTickets, (t) => t.created_at, '#2563eb')
      };

    case 'resolved_over_time':
      return {
        data: countByDateField(
          enrichedTickets.filter((t) => t.resolved_at || t.status === 'resolved'),
          (t) => t.resolved_at || (t.status === 'resolved' ? t.updated_at : null),
          '#059669'
        )
      };

    default:
      return { data: [] };
  }
};

const computeDashboardData = (tickets, chartSpecs) => {
  const enriched = tickets.map((ticket) => enrichTicket(ticket));

  let open = 0;
  let inProgress = 0;
  let onHold = 0;
  let resolved = 0;
  for (const t of enriched) {
    if (t.status === 'open') open += 1;
    else if (t.status === 'in-progress') inProgress += 1;
    else if (t.status === 'on-hold') onHold += 1;
    else if (t.status === 'resolved') resolved += 1;
  }

  const charts = {};
  const specs = Array.isArray(chartSpecs) ? chartSpecs : [];
  for (const spec of specs) {
    if (!spec || !spec.id || !VALID_METRICS.includes(spec.metric)) continue;
    const agg = aggregateMetric(enriched, spec.metric);
    const total = agg.data.reduce((sum, item) => sum + item.value, 0);
    charts[spec.id] = {
      data: agg.data,
      total,
      ...(agg.note ? { note: agg.note } : {})
    };
  }

  return {
    summary: {
      total: enriched.length,
      open,
      inProgress,
      onHold,
      resolved
    },
    charts
  };
};

module.exports = {
  VALID_CHART_TYPES,
  VALID_METRICS,
  METRIC_LABELS,
  PREDEFINED_DASHBOARDS,
  initDashboardsTable,
  normalizeDashboardFilters,
  normalizeDashboardLayout,
  aggregateMetric,
  computeDashboardData
};
