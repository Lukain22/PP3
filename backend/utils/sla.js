const db = require('../db/db');
const {
  DEFAULT_TIMEZONE,
  createDefaultCalendar,
  createDefaultWeeklySchedule,
  normalizeCalendar,
  addBusinessMs,
  getBusinessMsBetween
} = require('./slaCalendar');

const DEFAULT_POLICIES = {
  high: { response_hours: 2, resolution_hours: 8 },
  medium: { response_hours: 4, resolution_hours: 24 },
  low: { response_hours: 8, resolution_hours: 48 }
};

const DEFAULT_CALENDAR = createDefaultCalendar();

const VALID_SLA_STATUSES = ['on_track', 'at_risk', 'breached', 'met', 'paused'];
const STATUS_ON_HOLD = 'on-hold';

let cachedPolicies = null;
let cachedCalendar = null;

const clearPolicyCache = () => {
  cachedPolicies = null;
  cachedCalendar = null;
};

const getCachedCalendar = () => cachedCalendar || DEFAULT_CALENDAR;

const initSlaCalendarTables = (onReady) => {
  const configSql = `
    CREATE TABLE IF NOT EXISTS sla_calendar_config (
      id INT PRIMARY KEY,
      business_hours_enabled TINYINT(1) NOT NULL DEFAULT 0,
      exclude_holidays TINYINT(1) NOT NULL DEFAULT 1,
      timezone VARCHAR(64) NOT NULL DEFAULT '${DEFAULT_TIMEZONE}',
      weekly_schedule JSON NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `;

  const holidaysSql = `
    CREATE TABLE IF NOT EXISTS sla_holidays (
      id INT AUTO_INCREMENT PRIMARY KEY,
      holiday_date DATE NOT NULL,
      name VARCHAR(120) NOT NULL,
      recurring TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_sla_holiday_date_recurring (holiday_date, recurring)
    )
  `;

  db.query(configSql, (configErr) => {
    if (configErr) {
      console.error('Error creando tabla sla_calendar_config:', configErr.code || configErr);
      return;
    }
    console.log('Tabla sla_calendar_config lista');

    const defaultScheduleJson = JSON.stringify(createDefaultWeeklySchedule());
    db.query(
      `INSERT IGNORE INTO sla_calendar_config (id, business_hours_enabled, exclude_holidays, timezone, weekly_schedule)
       VALUES (1, 0, 1, ?, ?)`,
      [DEFAULT_TIMEZONE, defaultScheduleJson],
      (seedErr) => {
        if (seedErr) {
          console.error('Error inicializando sla_calendar_config:', seedErr.code || seedErr);
        }

        db.query(holidaysSql, (holidaysErr) => {
          if (holidaysErr) {
            console.error('Error creando tabla sla_holidays:', holidaysErr.code || holidaysErr);
            return;
          }
          console.log('Tabla sla_holidays lista');
          loadCalendar(() => {
            if (typeof onReady === 'function') onReady();
          });
        });
      }
    );
  });
};

const initSlaPoliciesTable = () => {
  const sql = `
    CREATE TABLE IF NOT EXISTS sla_policies (
      id INT AUTO_INCREMENT PRIMARY KEY,
      priority VARCHAR(20) NOT NULL UNIQUE,
      response_hours INT NOT NULL,
      resolution_hours INT NOT NULL
    )
  `;

  db.query(sql, (err) => {
    if (err) {
      console.log('Error creando tabla sla_policies:', err);
      return;
    }
    console.log('Tabla sla_policies lista');

    db.query('SELECT COUNT(*) AS count FROM sla_policies', (countErr, rows) => {
      if (countErr) return;
      if (rows[0].count > 0) return;

      const entries = Object.entries(DEFAULT_POLICIES);
      let pending = entries.length;
      entries.forEach(([priority, policy]) => {
        db.query(
          'INSERT INTO sla_policies (priority, response_hours, resolution_hours) VALUES (?, ?, ?)',
          [priority, policy.response_hours, policy.resolution_hours],
          () => {
            pending -= 1;
            if (pending === 0) console.log('Políticas SLA iniciales cargadas');
          }
        );
      });
    });
  });

  initSlaCalendarTables();
};

const loadCalendar = (callback) => {
  if (cachedCalendar) {
    callback(null, cachedCalendar);
    return;
  }

  db.query(
    'SELECT business_hours_enabled, exclude_holidays, timezone, weekly_schedule FROM sla_calendar_config WHERE id = 1',
    (configErr, configRows) => {
      if (configErr) {
        callback(configErr);
        return;
      }

      db.query(
        `SELECT id, DATE_FORMAT(holiday_date, '%Y-%m-%d') AS holiday_date, name, recurring
         FROM sla_holidays
         ORDER BY holiday_date ASC, id ASC`,
        (holidayErr, holidayRows) => {
          if (holidayErr) {
            callback(holidayErr);
            return;
          }

          const configRow = configRows && configRows[0] ? configRows[0] : {};
          const calendar = normalizeCalendar({
            business_hours_enabled: configRow.business_hours_enabled,
            exclude_holidays: configRow.exclude_holidays,
            timezone: configRow.timezone,
            weekly_schedule: configRow.weekly_schedule,
            holidays: holidayRows || []
          });

          cachedCalendar = calendar;
          callback(null, calendar);
        }
      );
    }
  );
};

const loadPolicies = (callback) => {
  const finishWithCalendar = (policies) => {
    loadCalendar((calErr, calendar) => {
      if (calErr) {
        // Si la tabla de calendario aún no está lista, continuar con el default 24/7
        callback(null, policies, DEFAULT_CALENDAR);
        return;
      }
      callback(null, policies, calendar);
    });
  };

  if (cachedPolicies) {
    finishWithCalendar(cachedPolicies);
    return;
  }

  db.query('SELECT priority, response_hours, resolution_hours FROM sla_policies', (err, rows) => {
    if (err) {
      callback(err);
      return;
    }

    const policies = { ...DEFAULT_POLICIES };
    rows.forEach((row) => {
      policies[row.priority] = {
        response_hours: row.response_hours,
        resolution_hours: row.resolution_hours
      };
    });

    cachedPolicies = policies;
    finishWithCalendar(policies);
  });
};

const addHours = (baseDate, hours, calendar = cachedCalendar) =>
  addBusinessMs(baseDate, hours * 60 * 60 * 1000, calendar || DEFAULT_CALENDAR);

const calculateSlaDates = (createdAt, priority, policies, calendar = cachedCalendar) => {
  const policy = policies[priority] || policies.medium || DEFAULT_POLICIES.medium;
  const activeCalendar = calendar || DEFAULT_CALENDAR;
  return {
    sla_response_due: addHours(createdAt, policy.response_hours, activeCalendar),
    sla_resolution_due: addHours(createdAt, policy.resolution_hours, activeCalendar)
  };
};

const computeSlaStatus = (ticket, calendar = cachedCalendar, now = new Date()) => {
  if (ticket.type !== 'incident') return null;
  if (ticket.status === STATUS_ON_HOLD) return 'paused';

  const currentTime = now instanceof Date ? now : new Date(now);
  const resolutionDue = ticket.sla_resolution_due ? new Date(ticket.sla_resolution_due) : null;
  const responseDue = ticket.sla_response_due ? new Date(ticket.sla_response_due) : null;

  if (ticket.status === 'resolved') {
    const resolvedAt = ticket.updated_at ? new Date(ticket.updated_at) : currentTime;
    if (resolutionDue && resolvedAt <= resolutionDue) return 'met';
    return 'breached';
  }

  if (resolutionDue && currentTime > resolutionDue) return 'breached';
  if (responseDue && currentTime > responseDue) return 'at_risk';

  if (resolutionDue && ticket.created_at) {
    const created = new Date(ticket.created_at);
    const activeCalendar = calendar || DEFAULT_CALENDAR;
    const totalMs = getBusinessMsBetween(created, resolutionDue, activeCalendar);
    const remainingMs = getBusinessMsBetween(currentTime, resolutionDue, activeCalendar);
    if (totalMs > 0 && remainingMs / totalMs < 0.25) return 'at_risk';
  }

  return 'on_track';
};

const clearSlaFields = () => ({
  sla_response_due: null,
  sla_resolution_due: null,
  sla_status: null,
  sla_paused_at: null
});

const buildIncidentSla = (ticket, policies, calendar = cachedCalendar, now = new Date()) => {
  const priority = ticket.priority || 'medium';
  const activeCalendar = calendar || DEFAULT_CALENDAR;
  const dates = calculateSlaDates(ticket.created_at || now, priority, policies, activeCalendar);
  const merged = { ...ticket, type: 'incident', priority, ...dates };
  return {
    priority,
    sla_response_due: dates.sla_response_due,
    sla_resolution_due: dates.sla_resolution_due,
    sla_paused_at: null,
    sla_status: computeSlaStatus(merged, activeCalendar, now)
  };
};

const resolveSlaForTicket = (ticket, policies, overrides = {}, calendar = cachedCalendar) => {
  const merged = { ...ticket, ...overrides };
  const type = merged.type || 'incident';

  if (type !== 'incident') {
    return { priority: null, ...clearSlaFields() };
  }

  return buildIncidentSla(merged, policies, calendar);
};

const enrichTicket = (ticket) => {
  if (!ticket || ticket.type !== 'incident') {
    return { ...ticket, sla_status: null };
  }
  return { ...ticket, sla_status: computeSlaStatus(ticket) };
};

const enrichTickets = (tickets) => tickets.map(enrichTicket);

const applySlaFieldsToUpdate = (
  oldTicket,
  updates,
  policies,
  calendar = cachedCalendar,
  now = new Date()
) => {
  const merged = { ...oldTicket, ...updates };

  if (merged.type !== 'incident') {
    return {
      priority: null,
      sla_response_due: null,
      sla_resolution_due: null,
      sla_status: null,
      sla_paused_at: null
    };
  }

  const activeCalendar = calendar || DEFAULT_CALENDAR;
  const currentTime = now instanceof Date ? now : new Date(now);
  const oldStatus = oldTicket.status;
  const newStatus = updates.status !== undefined ? updates.status : oldTicket.status;

  let responseDue = oldTicket.sla_response_due ? new Date(oldTicket.sla_response_due) : null;
  let resolutionDue = oldTicket.sla_resolution_due ? new Date(oldTicket.sla_resolution_due) : null;
  let pausedAt = oldTicket.sla_paused_at ? new Date(oldTicket.sla_paused_at) : null;
  let priority = merged.priority || 'medium';

  const needsFullRecalc =
    updates.priority !== undefined ||
    (updates.type === 'incident' && oldTicket.type !== 'incident') ||
    (!responseDue && !resolutionDue);

  if (needsFullRecalc && newStatus !== STATUS_ON_HOLD) {
    const built = buildIncidentSla(merged, policies, activeCalendar, currentTime);
    responseDue = built.sla_response_due;
    resolutionDue = built.sla_resolution_due;
    priority = built.priority;
    pausedAt = null;
  }

  if (updates.status !== undefined && newStatus !== oldStatus) {
    if (newStatus === STATUS_ON_HOLD && oldStatus !== STATUS_ON_HOLD) {
      pausedAt = currentTime;
    }

    if (oldStatus === STATUS_ON_HOLD && newStatus !== STATUS_ON_HOLD) {
      if (pausedAt) {
        const pauseBusinessMs = getBusinessMsBetween(pausedAt, currentTime, activeCalendar);
        if (responseDue) responseDue = addBusinessMs(responseDue, pauseBusinessMs, activeCalendar);
        if (resolutionDue) resolutionDue = addBusinessMs(resolutionDue, pauseBusinessMs, activeCalendar);
      }
      pausedAt = null;
    }
  }

  const ticketForStatus = {
    ...merged,
    priority,
    sla_response_due: responseDue,
    sla_resolution_due: resolutionDue,
    status: newStatus
  };

  const slaStatus =
    newStatus === STATUS_ON_HOLD ? 'paused' : computeSlaStatus(ticketForStatus, activeCalendar, currentTime);

  return {
    priority,
    sla_response_due: formatDateForDb(responseDue),
    sla_resolution_due: formatDateForDb(resolutionDue),
    sla_paused_at: pausedAt ? formatDateForDb(pausedAt) : null,
    sla_status: slaStatus
  };
};

const appendSlaToFields = (fields, values, updates, slaFields) => {
  Object.entries(slaFields).forEach(([key, val]) => {
    fields.push(`${key} = ?`);
    values.push(val);
    updates[key] = val;
  });
};

const formatDateForDb = (date) => {
  if (!date) return null;
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().slice(0, 19).replace('T', ' ');
};

module.exports = {
  VALID_SLA_STATUSES,
  STATUS_ON_HOLD,
  initSlaPoliciesTable,
  initSlaCalendarTables,
  loadPolicies,
  loadCalendar,
  getCachedCalendar,
  clearPolicyCache,
  clearSlaCache: clearPolicyCache,
  calculateSlaDates,
  computeSlaStatus,
  clearSlaFields,
  buildIncidentSla,
  resolveSlaForTicket,
  enrichTicket,
  enrichTickets,
  applySlaFieldsToUpdate,
  appendSlaToFields,
  formatDateForDb
};
