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
  buildIncidentSla,
  applySlaFieldsToUpdate,
  computeSlaStatus,
  formatDateForDb
} = require('../utils/sla');
const {
  createDefaultWeeklySchedule,
  validateCalendarInput,
  addBusinessMs,
  getBusinessMsBetween
} = require('../utils/slaCalendar');

const POLICIES = {
  high: { response_hours: 2, resolution_hours: 8 },
  medium: { response_hours: 4, resolution_hours: 24 },
  low: { response_hours: 8, resolution_hours: 48 }
};

const MON_FRI_8_18_AR = {
  business_hours_enabled: true,
  exclude_holidays: true,
  timezone: 'America/Argentina/Buenos_Aires',
  weekly_schedule: createDefaultWeeklySchedule(),
  holidays: []
};

const hoursFrom = (date, hours) => date.getTime() + hours * 60 * 60 * 1000;

test('formatDateForDb devuelve null sin fecha y arma YYYY-MM-DD HH:MM:SS en UTC', () => {
  assert.equal(formatDateForDb(null), null);
  assert.equal(formatDateForDb(''), null);
  assert.equal(formatDateForDb(new Date('2026-03-01T08:15:45.000Z')), '2026-03-01 08:15:45');
  assert.equal(formatDateForDb('2026-03-01T08:15:45.000Z'), '2026-03-01 08:15:45');
});

test('buildIncidentSla calcula vencimientos según la prioridad y deja el SLA en curso', () => {
  const created = new Date(Date.now() + 60 * 60 * 1000);
  const result = buildIncidentSla({ priority: 'high', created_at: created, status: 'open' }, POLICIES);

  assert.equal(result.priority, 'high');
  assert.equal(result.sla_paused_at, null);
  assert.equal(result.sla_response_due.getTime(), hoursFrom(created, 2));
  assert.equal(result.sla_resolution_due.getTime(), hoursFrom(created, 8));
  assert.equal(result.sla_status, 'on_track');
});

test('buildIncidentSla usa prioridad media y marca pausa o incumplimiento', () => {
  const created = new Date();
  const medium = buildIncidentSla({ created_at: created, status: 'open' }, POLICIES);
  assert.equal(medium.priority, 'medium');
  assert.equal(medium.sla_response_due.getTime(), hoursFrom(created, 4));
  assert.equal(medium.sla_resolution_due.getTime(), hoursFrom(created, 24));

  const paused = buildIncidentSla(
    { priority: 'low', created_at: created, status: 'on-hold' },
    POLICIES
  );
  assert.equal(paused.sla_status, 'paused');
  assert.equal(paused.sla_paused_at, null);

  const overdue = new Date(Date.now() - 10 * 60 * 60 * 1000);
  const breached = buildIncidentSla({ priority: 'high', created_at: overdue, status: 'open' }, POLICIES);
  assert.equal(breached.sla_status, 'breached');
});

test('horario laboral Lun-Vie 08:00-18:00 salta fin de semana correctamente', () => {
  // Viernes 2026-05-08 17:00 ART = 2026-05-08T20:00:00Z
  const friday17 = new Date('2026-05-08T20:00:00.000Z');
  const sla = buildIncidentSla(
    { priority: 'high', created_at: friday17, status: 'open' },
    POLICIES,
    MON_FRI_8_18_AR,
    friday17
  );

  // 2h hábiles: 1h viernes (17-18) + 1h lunes (08-09) => Lunes 2026-05-11 09:00 ART = 12:00Z
  assert.equal(sla.sla_response_due.toISOString(), '2026-05-11T12:00:00.000Z');
  // 8h hábiles: 1h viernes (17-18) + 7h lunes (08-15) => Lunes 2026-05-11 15:00 ART = 18:00Z
  assert.equal(sla.sla_resolution_due.toISOString(), '2026-05-11T18:00:00.000Z');
  assert.equal(sla.sla_status, 'on_track');

  // Creado sábado 2026-05-09 11:00 ART = 14:00Z => empieza a correr lunes 08:00 ART
  const saturday11 = new Date('2026-05-09T14:00:00.000Z');
  const satSla = buildIncidentSla(
    { priority: 'high', created_at: saturday11, status: 'open' },
    POLICIES,
    MON_FRI_8_18_AR,
    saturday11
  );
  // 2h => Lunes 10:00 ART (13:00Z), 8h => Lunes 16:00 ART (19:00Z)
  assert.equal(satSla.sla_response_due.toISOString(), '2026-05-11T13:00:00.000Z');
  assert.equal(satSla.sla_resolution_due.toISOString(), '2026-05-11T19:00:00.000Z');
});

test('feriados puntuales y anuales se excluyen del cálculo SLA', () => {
  // Viernes 2026-05-08 17:00 ART, lunes 2026-05-11 es feriado puntual
  const friday17 = new Date('2026-05-08T20:00:00.000Z');
  const calExact = {
    ...MON_FRI_8_18_AR,
    holidays: [{ id: 1, holiday_date: '2026-05-11', name: 'Feriado puente', recurring: false }]
  };
  const slaExact = buildIncidentSla(
    { priority: 'high', created_at: friday17, status: 'open' },
    POLICIES,
    calExact,
    friday17
  );
  // Salta sábado, domingo y lunes feriado => Martes 2026-05-12 09:00 ART (12:00Z)
  assert.equal(slaExact.sla_response_due.toISOString(), '2026-05-12T12:00:00.000Z');

  // Feriado anual cargado con otro año (2020-05-25) aplica en 2026-05-25 (lunes)
  const friBefore25 = new Date('2026-05-22T20:00:00.000Z'); // Viernes 22/05 17:00 ART
  const calRecurring = {
    ...MON_FRI_8_18_AR,
    holidays: [{ id: 2, holiday_date: '2020-05-25', name: '25 de Mayo', recurring: true }]
  };
  const slaRec = buildIncidentSla(
    { priority: 'high', created_at: friBefore25, status: 'open' },
    POLICIES,
    calRecurring,
    friBefore25
  );
  // Martes 2026-05-26 09:00 ART (12:00Z)
  assert.equal(slaRec.sla_response_due.toISOString(), '2026-05-26T12:00:00.000Z');

  // Si exclude_holidays está desactivado, el lunes 2026-05-11 SÍ cuenta
  const calIgnoreHolidays = { ...calExact, exclude_holidays: false };
  const slaNotExcluded = buildIncidentSla(
    { priority: 'high', created_at: friday17, status: 'open' },
    POLICIES,
    calIgnoreHolidays,
    friday17
  );
  assert.equal(slaNotExcluded.sla_response_due.toISOString(), '2026-05-11T12:00:00.000Z');
});

test('soporta múltiples franjas horarias por día (jornada cortada)', () => {
  const splitCalendar = {
    business_hours_enabled: true,
    exclude_holidays: true,
    timezone: 'America/Argentina/Buenos_Aires',
    weekly_schedule: {
      ...createDefaultWeeklySchedule(),
      1: {
        enabled: true,
        ranges: [
          { start: '08:00', end: '12:00' },
          { start: '14:00', end: '18:00' }
        ]
      }
    },
    holidays: []
  };

  // Lunes 2026-05-11 11:30 ART = 14:30Z + 2h => 0.5h (11:30-12:00) + 1.5h (14:00-15:30) = 15:30 ART (18:30Z)
  const mon1130 = new Date('2026-05-11T14:30:00.000Z');
  const due = addBusinessMs(mon1130, 2 * 60 * 60 * 1000, splitCalendar);
  assert.equal(due.toISOString(), '2026-05-11T18:30:00.000Z');
});

test('pausa y reanudación en horario laboral solo extiende por horas hábiles pausadas', () => {
  // Creado viernes 2026-05-08 16:00 ART (19:00Z), alta: resp=2h (vie 18:00), res=8h (lun 14:00)
  const created = new Date('2026-05-08T19:00:00.000Z');
  const initial = buildIncidentSla(
    { priority: 'high', created_at: created, status: 'open' },
    POLICIES,
    MON_FRI_8_18_AR,
    created
  );
  assert.equal(initial.sla_response_due.toISOString(), '2026-05-08T21:00:00.000Z');
  assert.equal(initial.sla_resolution_due.toISOString(), '2026-05-11T17:00:00.000Z');

  // Se pausa viernes 17:00 ART (20:00Z) y se reanuda lunes 09:00 ART (12:00Z) => 2h hábiles de pausa
  const pausedAt = new Date('2026-05-08T20:00:00.000Z');
  const resumedAt = new Date('2026-05-11T12:00:00.000Z');

  assert.equal(getBusinessMsBetween(pausedAt, resumedAt, MON_FRI_8_18_AR), 2 * 60 * 60 * 1000);

  const oldTicket = {
    type: 'incident',
    priority: 'high',
    status: 'on-hold',
    created_at: created,
    sla_response_due: initial.sla_response_due,
    sla_resolution_due: initial.sla_resolution_due,
    sla_paused_at: pausedAt
  };

  const updated = applySlaFieldsToUpdate(
    oldTicket,
    { status: 'in-progress' },
    POLICIES,
    MON_FRI_8_18_AR,
    resumedAt
  );

  // Al reanudar lunes 09:00 ART debe quedar exactamente 1h hábil de respuesta (lun 10:00 = 13:00Z)
  // y 7h hábiles de resolución (lun 16:00 = 19:00Z)
  assert.equal(updated.sla_response_due, '2026-05-11 13:00:00');
  assert.equal(updated.sla_resolution_due, '2026-05-11 19:00:00');
  assert.equal(updated.sla_paused_at, null);
  assert.equal(updated.sla_status, 'on_track');
});

test('computeSlaStatus evalúa el umbral del 25% usando horas hábiles y no horas corridas', () => {
  // Viernes 17:00 ART, política 4h resp / 4h res => vence Lunes 11:00 ART (14:00Z)
  // En horas corridas son 66h, pero en horas hábiles son exactamente 4h.
  const customPolicies = {
    ...POLICIES,
    high: { response_hours: 4, resolution_hours: 4 }
  };
  const friday17 = new Date('2026-05-08T20:00:00.000Z');
  const initial = buildIncidentSla(
    { priority: 'high', created_at: friday17, status: 'open' },
    customPolicies,
    MON_FRI_8_18_AR,
    friday17
  );
  assert.equal(initial.sla_resolution_due.toISOString(), '2026-05-11T14:00:00.000Z');

  const ticket = {
    type: 'incident',
    priority: 'high',
    status: 'open',
    created_at: friday17,
    sla_response_due: initial.sla_response_due,
    sla_resolution_due: initial.sla_resolution_due
  };

  // Lunes 08:00 ART (11:00Z): quedan 3/4 h hábiles (75%) => on_track (en corridas sería 3/66 < 25%)
  const monday08 = new Date('2026-05-11T11:00:00.000Z');
  assert.equal(computeSlaStatus(ticket, MON_FRI_8_18_AR, monday08), 'on_track');

  // Lunes 10:15 ART (13:15Z): quedan 0.75/4 h hábiles (18.75% < 25%) => at_risk
  const monday1015 = new Date('2026-05-11T13:15:00.000Z');
  assert.equal(computeSlaStatus(ticket, MON_FRI_8_18_AR, monday1015), 'at_risk');

  // Lunes 11:01 ART (14:01Z): vencido => breached
  const monday1101 = new Date('2026-05-11T14:01:00.000Z');
  assert.equal(computeSlaStatus(ticket, MON_FRI_8_18_AR, monday1101), 'breached');
});

test('validateCalendarInput valida zona horaria, franjas superpuestas y días activos', () => {
  const badTz = validateCalendarInput({
    business_hours_enabled: true,
    timezone: 'Mars/Olympus',
    weekly_schedule: createDefaultWeeklySchedule()
  });
  assert.ok(badTz.error);

  const overlap = validateCalendarInput({
    business_hours_enabled: true,
    timezone: 'UTC',
    weekly_schedule: {
      ...createDefaultWeeklySchedule(),
      1: {
        enabled: true,
        ranges: [
          { start: '08:00', end: '13:00' },
          { start: '12:00', end: '18:00' }
        ]
      }
    }
  });
  assert.ok(overlap.error);

  const noDays = validateCalendarInput({
    business_hours_enabled: true,
    timezone: 'UTC',
    weekly_schedule: {
      0: { enabled: false, ranges: [] },
      1: { enabled: false, ranges: [] },
      2: { enabled: false, ranges: [] },
      3: { enabled: false, ranges: [] },
      4: { enabled: false, ranges: [] },
      5: { enabled: false, ranges: [] },
      6: { enabled: false, ranges: [] }
    }
  });
  assert.ok(noDays.error);

  const valid = validateCalendarInput({
    business_hours_enabled: true,
    exclude_holidays: true,
    timezone: 'America/Argentina/Buenos_Aires',
    weekly_schedule: createDefaultWeeklySchedule()
  });
  assert.equal(valid.error, undefined);
  assert.equal(valid.config.business_hours_enabled, true);
  assert.equal(valid.config.weekly_schedule['1'].ranges[0].start, '08:00');
  assert.equal(valid.config.weekly_schedule['1'].ranges[0].end, '18:00');
});
