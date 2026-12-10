const db = require('../db/db');
const { getUserGroupIds } = require('../utils/groups');
const { appendExtendedListFilters } = require('../utils/ticketFilters');
const { getRequestAccess, resolveTicketViewGrant } = require('../rbac/service');
const {
  PREDEFINED_DASHBOARDS,
  normalizeDashboardFilters,
  normalizeDashboardLayout,
  computeDashboardData
} = require('../utils/dashboards');

const parseJsonField = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return value;
};

const serializeDashboard = (row) => ({
  id: row.id,
  user_id: row.user_id,
  name: row.name,
  is_predefined: false,
  filters: normalizeDashboardFilters(parseJsonField(row.filters, {})),
  layout: normalizeDashboardLayout(parseJsonField(row.layout, [])),
  created_at: row.created_at,
  updated_at: row.updated_at
});

const resolveUserTicketScope = (req, callback) => {
  const role = req.user.role;
  const userId = req.user.id;

  if (role === 'admin') {
    return callback(null, { mode: 'all', userId, groupIds: [] });
  }

  if (role === 'technician') {
    return getUserGroupIds(userId, (err, groupIds) => {
      if (err) return callback(err);
      callback(null, { mode: 'technician', userId, groupIds });
    });
  }

  getRequestAccess(req)
    .then((access) => {
      const grant = resolveTicketViewGrant(access);
      if (grant) {
        return callback(null, { mode: 'grant', userId, grant });
      }
      callback(null, { mode: 'own', userId });
    })
    .catch((err) => callback(err));
};

const appendScopeCondition = (conditions, params, scope) => {
  if (scope.mode === 'all') return;

  if (scope.mode === 'technician') {
    if (scope.groupIds.length > 0) {
      const placeholders = scope.groupIds.map(() => '?').join(', ');
      conditions.push(`(t.group_id IN (${placeholders}) OR t.user_id = ?)`);
      params.push(...scope.groupIds, scope.userId);
    } else {
      conditions.push('t.user_id = ?');
      params.push(scope.userId);
    }
    return;
  }

  if (scope.mode === 'grant') {
    const grant = scope.grant;
    if (grant.mode === 'all') return;
    if (grant.mode === 'deny') {
      if (grant.ids.length > 0) {
        const placeholders = grant.ids.map(() => '?').join(', ');
        conditions.push(`(t.user_id = ? OR (t.group_id IS NOT NULL AND t.group_id NOT IN (${placeholders})))`);
        params.push(scope.userId, ...grant.ids);
      } else {
        conditions.push('(t.user_id = ? OR t.group_id IS NOT NULL)');
        params.push(scope.userId);
      }
      return;
    }
    if (grant.ids.length > 0) {
      const placeholders = grant.ids.map(() => '?').join(', ');
      conditions.push(`(t.user_id = ? OR t.group_id IN (${placeholders}))`);
      params.push(scope.userId, ...grant.ids);
    } else {
      conditions.push('t.user_id = ?');
      params.push(scope.userId);
    }
    return;
  }

  conditions.push('t.user_id = ?');
  params.push(scope.userId);
};

exports.listDashboards = (req, res) => {
  db.query(
    `SELECT id, user_id, name, filters, layout, created_at, updated_at
     FROM user_dashboards
     WHERE user_id = ?
     ORDER BY updated_at DESC, id DESC`,
    [req.user.id],
    (err, rows) => {
      if (err) {
        console.error('Error listando dashboards:', err.code);
        return res.status(500).json({ message: 'Error al obtener tableros' });
      }
      res.json({
        predefined: PREDEFINED_DASHBOARDS,
        custom: rows.map(serializeDashboard)
      });
    }
  );
};

exports.getDashboardById = (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'ID de tablero inválido' });
  }

  db.query(
    `SELECT id, user_id, name, filters, layout, created_at, updated_at
     FROM user_dashboards
     WHERE id = ? AND user_id = ?`,
    [id, req.user.id],
    (err, rows) => {
      if (err) {
        console.error('Error obteniendo dashboard:', err.code);
        return res.status(500).json({ message: 'Error al obtener el tablero' });
      }
      if (!rows.length) {
        return res.status(404).json({ message: 'Tablero no encontrado' });
      }
      res.json(serializeDashboard(rows[0]));
    }
  );
};

exports.createDashboard = (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name) {
    return res.status(400).json({ message: 'El nombre del tablero es requerido' });
  }
  if (name.length > 120) {
    return res.status(400).json({ message: 'El nombre no puede superar los 120 caracteres' });
  }

  const filters = normalizeDashboardFilters(req.body?.filters);
  const layout = normalizeDashboardLayout(req.body?.layout);
  if (layout.length === 0) {
    return res.status(400).json({ message: 'Agregá al menos un gráfico para crear el tablero' });
  }

  db.query(
    `INSERT INTO user_dashboards (user_id, name, filters, layout)
     VALUES (?, ?, ?, ?)`,
    [req.user.id, name, JSON.stringify(filters), JSON.stringify(layout)],
    (err, result) => {
      if (err) {
        console.error('Error creando dashboard:', err.code);
        return res.status(500).json({ message: 'Error al crear el tablero' });
      }

      db.query(
        `SELECT id, user_id, name, filters, layout, created_at, updated_at
         FROM user_dashboards WHERE id = ?`,
        [result.insertId],
        (selErr, rows) => {
          if (selErr || !rows.length) {
            return res.status(201).json({
              id: result.insertId,
              user_id: req.user.id,
              name,
              is_predefined: false,
              filters,
              layout
            });
          }
          res.status(201).json(serializeDashboard(rows[0]));
        }
      );
    }
  );
};

exports.updateDashboard = (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'ID de tablero inválido' });
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name) {
    return res.status(400).json({ message: 'El nombre del tablero es requerido' });
  }
  if (name.length > 120) {
    return res.status(400).json({ message: 'El nombre no puede superar los 120 caracteres' });
  }

  const filters = normalizeDashboardFilters(req.body?.filters);
  const layout = normalizeDashboardLayout(req.body?.layout);
  if (layout.length === 0) {
    return res.status(400).json({ message: 'El tablero debe tener al menos un gráfico' });
  }

  db.query(
    `UPDATE user_dashboards
     SET name = ?, filters = ?, layout = ?
     WHERE id = ? AND user_id = ?`,
    [name, JSON.stringify(filters), JSON.stringify(layout), id, req.user.id],
    (err, result) => {
      if (err) {
        console.error('Error actualizando dashboard:', err.code);
        return res.status(500).json({ message: 'Error al actualizar el tablero' });
      }
      if (!result.affectedRows) {
        return res.status(404).json({ message: 'Tablero no encontrado' });
      }

      db.query(
        `SELECT id, user_id, name, filters, layout, created_at, updated_at
         FROM user_dashboards WHERE id = ?`,
        [id],
        (selErr, rows) => {
          if (selErr || !rows.length) {
            return res.json({ id, user_id: req.user.id, name, is_predefined: false, filters, layout });
          }
          res.json(serializeDashboard(rows[0]));
        }
      );
    }
  );
};

exports.deleteDashboard = (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'ID de tablero inválido' });
  }

  db.query(
    'DELETE FROM user_dashboards WHERE id = ? AND user_id = ?',
    [id, req.user.id],
    (err, result) => {
      if (err) {
        console.error('Error eliminando dashboard:', err.code);
        return res.status(500).json({ message: 'Error al eliminar el tablero' });
      }
      if (!result.affectedRows) {
        return res.status(404).json({ message: 'Tablero no encontrado' });
      }
      res.json({ message: 'Tablero eliminado' });
    }
  );
};

exports.getFilterOptions = (req, res) => {
  resolveUserTicketScope(req, (scopeErr, scope) => {
    if (scopeErr) {
      console.error('Error resolviendo alcance de filtros:', scopeErr.code || scopeErr.message);
      return res.status(500).json({ message: 'Error al obtener opciones de filtro' });
    }

    const loadAdminOptions = () => {
      db.query('SELECT id, name FROM `groups` ORDER BY is_default DESC, name ASC', (gErr, groups) => {
        if (gErr) return res.status(500).json({ message: 'Error al obtener grupos' });
        db.query(
          `SELECT id, email FROM users WHERE role IN ('technician', 'admin') ORDER BY email ASC`,
          (tErr, technicians) => {
            if (tErr) return res.status(500).json({ message: 'Error al obtener técnicos' });
            res.json({ groups, technicians });
          }
        );
      });
    };

    if (scope.mode === 'all' || (scope.mode === 'grant' && scope.grant.mode === 'all')) {
      return loadAdminOptions();
    }

    if (scope.mode === 'technician') {
      if (scope.groupIds.length === 0) {
        return res.json({ groups: [], technicians: [] });
      }
      const placeholders = scope.groupIds.map(() => '?').join(', ');
      return db.query(
        `SELECT id, name FROM \`groups\` WHERE id IN (${placeholders}) ORDER BY is_default DESC, name ASC`,
        scope.groupIds,
        (gErr, groups) => {
          if (gErr) return res.status(500).json({ message: 'Error al obtener grupos' });
          db.query(
            `SELECT DISTINCT u.id, u.email
             FROM users u
             JOIN user_groups ug ON ug.user_id = u.id
             WHERE ug.group_id IN (${placeholders})
             ORDER BY u.email ASC`,
            scope.groupIds,
            (tErr, technicians) => {
              if (tErr) return res.status(500).json({ message: 'Error al obtener técnicos' });
              res.json({ groups, technicians });
            }
          );
        }
      );
    }

    // Para solicitantes o espectadores con alcance puntual, devolver grupos y técnicos visibles en sus tickets
    const conditions = [];
    const params = [];
    appendScopeCondition(conditions, params, scope);
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    db.query(
      `SELECT DISTINCT g.id, g.name
       FROM tickets t
       JOIN \`groups\` g ON g.id = t.group_id
       ${whereClause}
       ORDER BY g.name ASC`,
      params,
      (gErr, groups) => {
        if (gErr) return res.status(500).json({ message: 'Error al obtener grupos' });
        db.query(
          `SELECT DISTINCT tech.id, tech.email
           FROM tickets t
           JOIN users tech ON tech.id = t.technician_id
           ${whereClause}
           ORDER BY tech.email ASC`,
          params,
          (tErr, technicians) => {
            if (tErr) return res.status(500).json({ message: 'Error al obtener técnicos' });
            res.json({ groups, technicians });
          }
        );
      }
    );
  });
};

exports.queryDashboardData = (req, res) => {
  const filters = normalizeDashboardFilters(req.body?.filters);
  const charts = Array.isArray(req.body?.charts) ? req.body.charts : [];

  resolveUserTicketScope(req, (scopeErr, scope) => {
    if (scopeErr) {
      console.error('Error resolviendo alcance del dashboard:', scopeErr.code || scopeErr.message);
      return res.status(500).json({ message: 'Error al consultar datos del tablero' });
    }

    const conditions = [];
    const params = [];

    appendScopeCondition(conditions, params, scope);

    const queryFilters = {};
    if (filters.status?.length) queryFilters.status = filters.status.join(',');
    if (filters.priority?.length) queryFilters.priority = filters.priority.join(',');
    if (filters.categories?.length) queryFilters.categories = filters.categories.join(',');
    if (filters.group_ids?.length) queryFilters.group_ids = filters.group_ids.join(',');
    if (filters.technician_ids?.length) queryFilters.technician_ids = filters.technician_ids.join(',');
    if (filters.date_from) queryFilters.date_from = filters.date_from;
    if (filters.date_to) queryFilters.date_to = filters.date_to;
    if (filters.resolved_from) queryFilters.resolved_from = filters.resolved_from;
    if (filters.resolved_to) queryFilters.resolved_to = filters.resolved_to;

    appendExtendedListFilters(conditions, params, queryFilters);

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT t.id, t.title, t.status, t.priority, t.type,
             t.category, t.subcategory,
             t.group_id, g.name AS group_name,
             t.technician_id, tech.email AS technician_email,
             t.sla_response_due, t.sla_resolution_due, t.sla_status,
             t.created_at, t.updated_at,
             tr.created_at AS resolved_at
      FROM tickets t
      LEFT JOIN \`groups\` g ON g.id = t.group_id
      LEFT JOIN users tech ON tech.id = t.technician_id
      LEFT JOIN ticket_resolutions tr ON tr.ticket_id = t.id
      ${whereClause}
      ORDER BY t.created_at DESC, t.id DESC
    `;

    db.query(sql, params, (err, rows) => {
      if (err) {
        console.error('Error consultando métricas del dashboard:', err.code);
        return res.status(500).json({ message: 'Error al consultar datos del tablero' });
      }

      const data = computeDashboardData(rows, charts);
      res.json(data);
    });
  });
};
