const test = require('node:test');
const assert = require('node:assert/strict');

const dbModulePath = require.resolve('../db/db');
require.cache[dbModulePath] = {
  id: dbModulePath,
  filename: dbModulePath,
  loaded: true,
  exports: {
    query() {},
    getConnection() {}
  }
};

const {
  normalizeDashboardFilters,
  normalizeDashboardLayout,
  computeDashboardData
} = require('../utils/dashboards');

test('normalizeDashboardFilters limpia valores inválidos e invierte rangos de fechas', () => {
  const filters = normalizeDashboardFilters({
    status: ['open', 'invalid', 'resolved', 'open'],
    priority: ['high', 'bogus'],
    categories: ['Hardware', 'NoExiste'],
    group_ids: ['2', 0, -5, '2', '4'],
    technician_ids: ['unassigned', '7', 'unassigned', 'abc'],
    date_from: '2026-12-10',
    date_to: '2026-12-01',
    resolved_from: '2026-12-05',
    resolved_to: '2026-12-02'
  });

  assert.deepEqual(filters, {
    status: ['open', 'resolved'],
    priority: ['high'],
    categories: ['Hardware'],
    group_ids: [2, 4],
    technician_ids: ['unassigned', 7],
    date_from: '2026-12-01',
    date_to: '2026-12-10',
    resolved_from: '2026-12-02',
    resolved_to: '2026-12-05'
  });
});

test('normalizeDashboardLayout valida distribución de 1 o 2 columnas y descarta gráficos inválidos', () => {
  const layout = normalizeDashboardLayout([
    {
      id: 'row-1',
      columns: 1,
      charts: [{ id: 'c1', chartType: 'pie', metric: 'by_status', title: 'Estados' }]
    },
    {
      id: 'row-2',
      columns: 2,
      charts: [
        { id: 'c2', chartType: 'column', metric: 'by_priority' },
        { id: 'c3', chartType: 'bar', metric: 'by_group', title: 'Mesas' }
      ]
    },
    {
      id: 'row-empty',
      columns: 1,
      charts: [{ id: 'bad', chartType: 'radar', metric: 'by_status' }]
    }
  ]);

  assert.equal(layout.length, 2);
  assert.equal(layout[0].columns, 1);
  assert.equal(layout[0].charts[0].title, 'Estados');
  assert.equal(layout[1].columns, 2);
  assert.equal(layout[1].charts[0].title, 'Distribución por prioridad');
  assert.equal(layout[1].charts[1].title, 'Mesas');
});

test('computeDashboardData agrega métricas y respeta que prioridad y SLA apliquen solo a incidentes', () => {
  const tickets = [
    {
      id: 1,
      status: 'open',
      priority: 'high',
      type: 'incident',
      category: 'Hardware',
      group_name: 'Mesa de entrada',
      technician_email: null,
      created_at: '2026-12-01T10:00:00Z',
      sla_response_due: '2099-12-01T12:00:00Z',
      sla_resolution_due: '2099-12-01T18:00:00Z'
    },
    {
      id: 2,
      status: 'resolved',
      priority: null,
      type: 'requirement',
      category: 'Software',
      group_name: 'Soporte N2',
      technician_email: 'tec@pp3.local',
      created_at: '2026-12-02T10:00:00Z',
      resolved_at: '2026-12-03T15:00:00Z'
    }
  ];

  const result = computeDashboardData(tickets, [
    { id: 'c-status', metric: 'by_status' },
    { id: 'c-prio', metric: 'by_priority' },
    { id: 'c-tech', metric: 'by_technician' },
    { id: 'c-res', metric: 'resolved_over_time' }
  ]);

  assert.deepEqual(result.summary, {
    total: 2,
    open: 1,
    inProgress: 0,
    onHold: 0,
    resolved: 1
  });
  assert.equal(result.charts['c-status'].total, 2);
  assert.equal(result.charts['c-prio'].total, 1);
  assert.equal(result.charts['c-prio'].data[0].key, 'high');
  assert.equal(result.charts['c-tech'].data.length, 2);
  assert.equal(result.charts['c-res'].total, 1);
  assert.equal(result.charts['c-res'].data[0].key, '2026-12-03');
});
