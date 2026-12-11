const db = require('../db/db');
const { clearPolicyCache, loadCalendar } = require('../utils/sla');
const { validateCalendarInput, isValidIsoDate } = require('../utils/slaCalendar');

const VALID_PRIORITIES = ['low', 'medium', 'high'];

exports.getSlaPolicies = (req, res) => {
  db.query(
    `SELECT priority, response_hours, resolution_hours
     FROM sla_policies
     ORDER BY FIELD(priority, 'high', 'medium', 'low')`,
    (err, rows) => {
      if (err) {
        console.error('Error en getSlaPolicies:', err.code);
        return res.status(500).json({ message: 'Error al obtener políticas SLA' });
      }
      res.json(rows);
    }
  );
};

exports.updateSlaPolicies = (req, res) => {
  const { policies } = req.body;

  if (!Array.isArray(policies) || policies.length === 0) {
    return res.status(400).json({ message: 'Se requiere un arreglo de políticas' });
  }

  for (const policy of policies) {
    if (!VALID_PRIORITIES.includes(policy.priority)) {
      return res.status(400).json({ message: `Prioridad inválida: ${policy.priority}` });
    }
    const responseHours = Number(policy.response_hours);
    const resolutionHours = Number(policy.resolution_hours);
    if (!Number.isFinite(responseHours) || responseHours < 1 || responseHours > 720) {
      return res.status(400).json({ message: 'Horas de respuesta inválidas (1–720)' });
    }
    if (!Number.isFinite(resolutionHours) || resolutionHours < 1 || resolutionHours > 720) {
      return res.status(400).json({ message: 'Horas de resolución inválidas (1–720)' });
    }
    if (resolutionHours < responseHours) {
      return res.status(400).json({ message: 'La resolución debe ser mayor o igual que la respuesta' });
    }
  }

  let index = 0;

  const updateNext = () => {
    if (index >= policies.length) {
      clearPolicyCache();
      return res.json({ message: 'Políticas SLA actualizadas' });
    }

    const policy = policies[index];
    db.query(
      'UPDATE sla_policies SET response_hours = ?, resolution_hours = ? WHERE priority = ?',
      [Number(policy.response_hours), Number(policy.resolution_hours), policy.priority],
      (err) => {
        if (err) {
          console.error('Error en updateSlaPolicies:', err.code);
          return res.status(500).json({ message: 'Error al actualizar políticas SLA' });
        }
        index += 1;
        updateNext();
      }
    );
  };

  updateNext();
};

exports.getSlaCalendar = (req, res) => {
  loadCalendar((err, calendar) => {
    if (err) {
      console.error('Error en getSlaCalendar:', err.code);
      return res.status(500).json({ message: 'Error al obtener el calendario SLA' });
    }
    res.json(calendar);
  });
};

exports.updateSlaCalendar = (req, res) => {
  const { config, error } = validateCalendarInput(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  const scheduleJson = JSON.stringify(config.weekly_schedule);
  db.query(
    `INSERT INTO sla_calendar_config (id, business_hours_enabled, exclude_holidays, timezone, weekly_schedule)
     VALUES (1, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       business_hours_enabled = VALUES(business_hours_enabled),
       exclude_holidays = VALUES(exclude_holidays),
       timezone = VALUES(timezone),
       weekly_schedule = VALUES(weekly_schedule)`,
    [config.business_hours_enabled ? 1 : 0, config.exclude_holidays ? 1 : 0, config.timezone, scheduleJson],
    (err) => {
      if (err) {
        console.error('Error en updateSlaCalendar:', err.code);
        return res.status(500).json({ message: 'Error al actualizar el calendario SLA' });
      }

      clearPolicyCache();
      loadCalendar((reloadErr, calendar) => {
        if (reloadErr) {
          return res.json({ message: 'Calendario SLA actualizado' });
        }
        res.json({ message: 'Calendario SLA actualizado', calendar });
      });
    }
  );
};

exports.createSlaHoliday = (req, res) => {
  const holidayDate = typeof req.body.holiday_date === 'string' ? req.body.holiday_date.trim() : '';
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const recurring = Boolean(req.body.recurring);

  if (!isValidIsoDate(holidayDate)) {
    return res.status(400).json({ message: 'Fecha de feriado inválida (usá formato AAAA-MM-DD)' });
  }
  if (!name || name.length > 120) {
    return res.status(400).json({ message: 'Ingresá un nombre válido para el feriado (máx. 120 caracteres)' });
  }

  const insertHoliday = () => {
    db.query(
      'INSERT INTO sla_holidays (holiday_date, name, recurring) VALUES (?, ?, ?)',
      [holidayDate, name, recurring ? 1 : 0],
      (err, result) => {
        if (err) {
          if (err.errno === 1062) {
            return res.status(409).json({ message: 'Ese feriado ya está cargado para esa fecha' });
          }
          console.error('Error en createSlaHoliday:', err.code);
          return res.status(500).json({ message: 'Error al agregar feriado' });
        }

        clearPolicyCache();
        res.status(201).json({
          id: result.insertId,
          holiday_date: holidayDate,
          name,
          recurring
        });
      }
    );
  };

  if (recurring) {
    const mmdd = holidayDate.slice(5);
    db.query(
      "SELECT id FROM sla_holidays WHERE recurring = 1 AND DATE_FORMAT(holiday_date, '%m-%d') = ? LIMIT 1",
      [mmdd],
      (checkErr, rows) => {
        if (checkErr) {
          console.error('Error verificando feriado anual:', checkErr.code);
          return res.status(500).json({ message: 'Error al verificar feriados existentes' });
        }
        if (rows.length > 0) {
          return res.status(409).json({ message: 'Ya existe un feriado anual cargado para ese día y mes' });
        }
        insertHoliday();
      }
    );
    return;
  }

  insertHoliday();
};

exports.bulkCreateSlaHolidays = (req, res) => {
  const { holidays } = req.body;
  if (!Array.isArray(holidays) || holidays.length === 0 || holidays.length > 50) {
    return res.status(400).json({ message: 'Se requiere una lista de feriados válida (1 a 50)' });
  }

  const sanitized = [];
  for (const item of holidays) {
    const holidayDate = typeof item?.holiday_date === 'string' ? item.holiday_date.trim() : '';
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const recurring = Boolean(item?.recurring);
    if (!isValidIsoDate(holidayDate) || !name || name.length > 120) {
      return res.status(400).json({ message: 'Uno o más feriados tienen fecha o nombre inválido' });
    }
    sanitized.push({ holiday_date: holidayDate, name, recurring });
  }

  db.query(
    `SELECT DATE_FORMAT(holiday_date, '%Y-%m-%d') AS holiday_date, recurring FROM sla_holidays`,
    (selErr, existingRows) => {
      if (selErr) {
        console.error('Error leyendo feriados existentes:', selErr.code);
        return res.status(500).json({ message: 'Error al cargar feriados' });
      }

      const existingExact = new Set();
      const existingRecurringMmdd = new Set();
      for (const row of existingRows || []) {
        if (row.recurring) {
          existingRecurringMmdd.add(String(row.holiday_date).slice(5));
        } else {
          existingExact.add(String(row.holiday_date));
        }
      }

      const toInsert = [];
      for (const item of sanitized) {
        if (item.recurring) {
          const mmdd = item.holiday_date.slice(5);
          if (existingRecurringMmdd.has(mmdd)) continue;
          existingRecurringMmdd.add(mmdd);
        } else {
          if (existingExact.has(item.holiday_date)) continue;
          existingExact.add(item.holiday_date);
        }
        toInsert.push([item.holiday_date, item.name, item.recurring ? 1 : 0]);
      }

      const finish = (insertedCount) => {
        clearPolicyCache();
        loadCalendar((reloadErr, calendar) => {
          if (reloadErr) {
            return res.status(201).json({ message: 'Feriados cargados', inserted: insertedCount });
          }
          res.status(201).json({
            message:
              insertedCount > 0
                ? `Se agregaron ${insertedCount} feriados`
                : 'Todos esos feriados ya estaban cargados',
            inserted: insertedCount,
            holidays: calendar.holidays
          });
        });
      };

      if (toInsert.length === 0) {
        return finish(0);
      }

      db.query(
        'INSERT IGNORE INTO sla_holidays (holiday_date, name, recurring) VALUES ?',
        [toInsert],
        (insErr, result) => {
          if (insErr) {
            console.error('Error en bulkCreateSlaHolidays:', insErr.code);
            return res.status(500).json({ message: 'Error al cargar feriados' });
          }
          finish(result.affectedRows || 0);
        }
      );
    }
  );
};

exports.deleteSlaHoliday = (req, res) => {
  const holidayId = parseInt(req.params.id, 10);
  if (!Number.isInteger(holidayId) || holidayId < 1) {
    return res.status(400).json({ message: 'ID de feriado inválido' });
  }

  db.query('DELETE FROM sla_holidays WHERE id = ?', [holidayId], (err, result) => {
    if (err) {
      console.error('Error en deleteSlaHoliday:', err.code);
      return res.status(500).json({ message: 'Error al eliminar feriado' });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Feriado no encontrado' });
    }
    clearPolicyCache();
    res.json({ message: 'Feriado eliminado' });
  });
};
