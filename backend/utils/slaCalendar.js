const DEFAULT_TIMEZONE = 'America/Argentina/Buenos_Aires';

const DAY_KEYS = ['0', '1', '2', '3', '4', '5', '6'];

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const END_TIME_REGEX = /^(?:([01]\d|2[0-3]):([0-5]\d)|24:00)$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const MAX_RANGES_PER_DAY = 6;
const MAX_SEARCH_DAYS = 3660;

const WEEKDAY_MAP = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6
};

const formatterCache = new Map();

const getFormatter = (timeZone) => {
  if (!formatterCache.has(timeZone)) {
    formatterCache.set(
      timeZone,
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        weekday: 'short'
      })
    );
  }
  return formatterCache.get(timeZone);
};

const isValidTimeZone = (tz) => {
  if (typeof tz !== 'string' || !tz.trim() || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
};

const parseTimeToMinutes = (value, allow24 = false) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (allow24 && trimmed === '24:00') return 1440;
  const match = (allow24 ? END_TIME_REGEX : TIME_REGEX).exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
};

const formatMinutesToTime = (totalMinutes) => {
  if (totalMinutes === 1440) return '24:00';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

const isValidIsoDate = (dateStr) => {
  if (typeof dateStr !== 'string') return false;
  const match = DATE_REGEX.exec(dateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() + 1 === month &&
    probe.getUTCDate() === day
  );
};

const createDefaultWeeklySchedule = () => ({
  0: { enabled: false, ranges: [] },
  1: { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  2: { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  3: { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  4: { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  5: { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  6: { enabled: false, ranges: [] }
});

const createDefaultCalendar = () => ({
  business_hours_enabled: false,
  exclude_holidays: true,
  timezone: DEFAULT_TIMEZONE,
  weekly_schedule: createDefaultWeeklySchedule(),
  holidays: []
});

const validateWeeklySchedule = (rawSchedule, businessHoursEnabled = false) => {
  if (!rawSchedule || typeof rawSchedule !== 'object' || Array.isArray(rawSchedule)) {
    return { error: 'El cronograma semanal es inválido' };
  }

  const normalized = {};
  let hasWorkingTime = false;

  for (const key of DAY_KEYS) {
    const dayRaw = rawSchedule[key];
    if (!dayRaw || typeof dayRaw !== 'object') {
      normalized[key] = { enabled: false, ranges: [] };
      continue;
    }

    const enabled = Boolean(dayRaw.enabled);
    const rawRanges = Array.isArray(dayRaw.ranges) ? dayRaw.ranges : [];

    if (rawRanges.length > MAX_RANGES_PER_DAY) {
      return { error: `Máximo ${MAX_RANGES_PER_DAY} franjas horarias por día` };
    }

    const parsedRanges = [];
    for (const range of rawRanges) {
      if (!range || typeof range !== 'object') {
        return { error: 'Franja horaria inválida' };
      }
      const startMin = parseTimeToMinutes(range.start, false);
      const endMin = parseTimeToMinutes(range.end, true);
      if (startMin === null || endMin === null) {
        return { error: 'Formato de hora inválido (usá HH:MM)' };
      }
      if (endMin <= startMin) {
        return { error: 'La hora de fin debe ser posterior a la hora de inicio' };
      }
      parsedRanges.push({ startMin, endMin });
    }

    parsedRanges.sort((a, b) => a.startMin - b.startMin);

    for (let i = 1; i < parsedRanges.length; i += 1) {
      if (parsedRanges[i].startMin < parsedRanges[i - 1].endMin) {
        return { error: 'Hay franjas horarias superpuestas en el mismo día' };
      }
    }

    if (enabled && parsedRanges.length === 0) {
      return { error: 'Cada día habilitado debe tener al menos una franja horaria' };
    }

    if (enabled && parsedRanges.length > 0) {
      hasWorkingTime = true;
    }

    normalized[key] = {
      enabled,
      ranges: parsedRanges.map((r) => ({
        start: formatMinutesToTime(r.startMin),
        end: formatMinutesToTime(r.endMin)
      }))
    };
  }

  if (businessHoursEnabled && !hasWorkingTime) {
    return { error: 'Debés habilitar al menos un día con una franja horaria laboral' };
  }

  return { schedule: normalized };
};

const validateCalendarInput = (input) => {
  if (!input || typeof input !== 'object') {
    return { error: 'Configuración de calendario inválida' };
  }

  const businessHoursEnabled = Boolean(input.business_hours_enabled);
  const excludeHolidays = input.exclude_holidays === undefined ? true : Boolean(input.exclude_holidays);
  const timezone = typeof input.timezone === 'string' && input.timezone.trim()
    ? input.timezone.trim()
    : DEFAULT_TIMEZONE;

  if (!isValidTimeZone(timezone)) {
    return { error: `Zona horaria inválida: ${timezone}` };
  }

  const { schedule, error } = validateWeeklySchedule(
    input.weekly_schedule || createDefaultWeeklySchedule(),
    businessHoursEnabled
  );
  if (error) return { error };

  return {
    config: {
      business_hours_enabled: businessHoursEnabled,
      exclude_holidays: excludeHolidays,
      timezone,
      weekly_schedule: schedule
    }
  };
};

const normalizeCalendar = (raw) => {
  const defaults = createDefaultCalendar();
  if (!raw || typeof raw !== 'object') return defaults;

  const timezone = isValidTimeZone(raw.timezone) ? raw.timezone.trim() : defaults.timezone;
  const businessHoursEnabled = Boolean(raw.business_hours_enabled);
  const excludeHolidays = raw.exclude_holidays === undefined ? true : Boolean(raw.exclude_holidays);

  let parsedSchedule = raw.weekly_schedule;
  if (typeof parsedSchedule === 'string') {
    try {
      parsedSchedule = JSON.parse(parsedSchedule);
    } catch {
      parsedSchedule = defaults.weekly_schedule;
    }
  }

  const validated = validateWeeklySchedule(parsedSchedule || defaults.weekly_schedule, false);
  const weeklySchedule = validated.schedule || defaults.weekly_schedule;

  const holidays = Array.isArray(raw.holidays)
    ? raw.holidays
        .filter((h) => h && isValidIsoDate(String(h.holiday_date || '').slice(0, 10)))
        .map((h) => ({
          id: h.id,
          holiday_date: String(h.holiday_date).slice(0, 10),
          name: String(h.name || '').trim(),
          recurring: Boolean(h.recurring)
        }))
    : [];

  return {
    business_hours_enabled: businessHoursEnabled,
    exclude_holidays: excludeHolidays,
    timezone,
    weekly_schedule: weeklySchedule,
    holidays
  };
};

const getZonedParts = (date, timeZone) => {
  const parts = getFormatter(timeZone).formatToParts(date);
  const values = {};
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = part.value;
  }
  const hour = Number(values.hour) === 24 ? 0 : Number(values.hour);
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour,
    minute: Number(values.minute),
    second: Number(values.second),
    weekday: WEEKDAY_MAP[values.weekday] ?? 0
  };
};

const zonedPartsToUtcMs = ({ year, month, day, hour = 0, minute = 0, second = 0, ms = 0 }, timeZone) => {
  const naiveUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);

  const probeOffset = (utcMs) => {
    const p = getZonedParts(new Date(utcMs), timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    return asUtc - Math.floor(utcMs / 1000) * 1000;
  };

  const offset1 = probeOffset(naiveUtc);
  const guess1 = naiveUtc - offset1;
  const offset2 = probeOffset(guess1);
  return naiveUtc - offset2;
};

const addCalendarDays = ({ year, month, day }, deltaDays) => {
  const next = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
    weekday: next.getUTCDay()
  };
};

const formatYmd = ({ year, month, day }) =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const buildHolidayLookup = (calendar) => {
  const exact = new Set();
  const recurring = new Set();
  if (!calendar || !calendar.exclude_holidays || !Array.isArray(calendar.holidays)) {
    return { exact, recurring };
  }
  for (const h of calendar.holidays) {
    const ymd = String(h.holiday_date || '').slice(0, 10);
    if (!DATE_REGEX.test(ymd)) continue;
    if (h.recurring) {
      recurring.add(ymd.slice(5));
    } else {
      exact.add(ymd);
    }
  }
  return { exact, recurring };
};

const isHolidayDay = (civilDate, lookup) => {
  const ymd = formatYmd(civilDate);
  if (lookup.exact.has(ymd)) return true;
  if (lookup.recurring.has(ymd.slice(5))) return true;
  return false;
};

const getMergedRangesForWeekday = (weeklySchedule, weekday) => {
  const day = weeklySchedule && weeklySchedule[String(weekday)];
  if (!day || !day.enabled || !Array.isArray(day.ranges) || day.ranges.length === 0) {
    return [];
  }

  const parsed = day.ranges
    .map((r) => ({
      startMin: parseTimeToMinutes(r.start, false),
      endMin: parseTimeToMinutes(r.end, true)
    }))
    .filter((r) => r.startMin !== null && r.endMin !== null && r.endMin > r.startMin)
    .sort((a, b) => a.startMin - b.startMin);

  if (parsed.length === 0) return [];

  const merged = [parsed[0]];
  for (let i = 1; i < parsed.length; i += 1) {
    const prev = merged[merged.length - 1];
    if (parsed[i].startMin <= prev.endMin) {
      prev.endMin = Math.max(prev.endMin, parsed[i].endMin);
    } else {
      merged.push(parsed[i]);
    }
  }
  return merged;
};

const hasAnyWorkingRange = (weeklySchedule) =>
  DAY_KEYS.some((key) => getMergedRangesForWeekday(weeklySchedule, Number(key)).length > 0);

const getDayRangeUtcInterval = (civilDate, range, timeZone) => {
  const startMs = zonedPartsToUtcMs(
    {
      year: civilDate.year,
      month: civilDate.month,
      day: civilDate.day,
      hour: Math.floor(range.startMin / 60),
      minute: range.startMin % 60
    },
    timeZone
  );

  let endMs;
  if (range.endMin === 1440) {
    const nextDay = addCalendarDays(civilDate, 1);
    endMs = zonedPartsToUtcMs(
      {
        year: nextDay.year,
        month: nextDay.month,
        day: nextDay.day,
        hour: 0,
        minute: 0
      },
      timeZone
    );
  } else {
    endMs = zonedPartsToUtcMs(
      {
        year: civilDate.year,
        month: civilDate.month,
        day: civilDate.day,
        hour: Math.floor(range.endMin / 60),
        minute: range.endMin % 60
      },
      timeZone
    );
  }

  return { startMs, endMs };
};

const addBusinessMs = (baseDate, durationMs, calendar) => {
  const startMs = new Date(baseDate).getTime();
  if (!Number.isFinite(startMs)) return new Date(NaN);
  if (!durationMs || durationMs <= 0) return new Date(startMs);

  if (!calendar || !calendar.business_hours_enabled) {
    return new Date(startMs + durationMs);
  }

  if (!hasAnyWorkingRange(calendar.weekly_schedule)) {
    return new Date(startMs + durationMs);
  }

  const timeZone = isValidTimeZone(calendar.timezone) ? calendar.timezone : DEFAULT_TIMEZONE;
  const holidayLookup = buildHolidayLookup(calendar);

  let remainingMs = durationMs;
  let cursorMs = startMs;
  const startParts = getZonedParts(new Date(cursorMs), timeZone);
  let civilDate = {
    year: startParts.year,
    month: startParts.month,
    day: startParts.day,
    weekday: startParts.weekday
  };

  for (let steps = 0; steps < MAX_SEARCH_DAYS; steps += 1) {
    if (!isHolidayDay(civilDate, holidayLookup)) {
      const ranges = getMergedRangesForWeekday(calendar.weekly_schedule, civilDate.weekday);
      for (const range of ranges) {
        const { startMs: rangeStartMs, endMs: rangeEndMs } = getDayRangeUtcInterval(
          civilDate,
          range,
          timeZone
        );
        if (rangeEndMs <= cursorMs) continue;

        const effectiveStart = Math.max(cursorMs, rangeStartMs);
        const available = rangeEndMs - effectiveStart;
        if (available <= 0) continue;

        if (remainingMs <= available) {
          return new Date(effectiveStart + remainingMs);
        }

        remainingMs -= available;
        cursorMs = rangeEndMs;
      }
    }

    civilDate = addCalendarDays(civilDate, 1);
  }

  return new Date(cursorMs + remainingMs);
};

const getBusinessMsBetween = (fromDate, toDate, calendar) => {
  const fromMs = new Date(fromDate).getTime();
  const toMs = new Date(toDate).getTime();
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return 0;

  if (!calendar || !calendar.business_hours_enabled) {
    return toMs - fromMs;
  }

  if (!hasAnyWorkingRange(calendar.weekly_schedule)) {
    return toMs - fromMs;
  }

  const timeZone = isValidTimeZone(calendar.timezone) ? calendar.timezone : DEFAULT_TIMEZONE;
  const holidayLookup = buildHolidayLookup(calendar);

  const startParts = getZonedParts(new Date(fromMs), timeZone);
  const endParts = getZonedParts(new Date(toMs), timeZone);
  const endYmd = formatYmd(endParts);

  let civilDate = {
    year: startParts.year,
    month: startParts.month,
    day: startParts.day,
    weekday: startParts.weekday
  };

  let totalMs = 0;

  for (let steps = 0; steps < MAX_SEARCH_DAYS; steps += 1) {
    const currentYmd = formatYmd(civilDate);
    if (currentYmd > endYmd) break;

    if (!isHolidayDay(civilDate, holidayLookup)) {
      const ranges = getMergedRangesForWeekday(calendar.weekly_schedule, civilDate.weekday);
      for (const range of ranges) {
        const { startMs: rangeStartMs, endMs: rangeEndMs } = getDayRangeUtcInterval(
          civilDate,
          range,
          timeZone
        );
        const segStart = Math.max(rangeStartMs, fromMs);
        const segEnd = Math.min(rangeEndMs, toMs);
        if (segEnd > segStart) {
          totalMs += segEnd - segStart;
        }
      }
    }

    if (currentYmd === endYmd) break;
    civilDate = addCalendarDays(civilDate, 1);
  }

  return totalMs;
};

module.exports = {
  DEFAULT_TIMEZONE,
  DAY_KEYS,
  isValidTimeZone,
  isValidIsoDate,
  parseTimeToMinutes,
  formatMinutesToTime,
  createDefaultWeeklySchedule,
  createDefaultCalendar,
  validateWeeklySchedule,
  validateCalendarInput,
  normalizeCalendar,
  addBusinessMs,
  getBusinessMsBetween
};
