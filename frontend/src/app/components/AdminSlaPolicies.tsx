import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ScheduleIcon from '@mui/icons-material/Schedule';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import { toast } from 'sonner';
import SupportShell from './SupportShell';
import { getToken } from '../../lib/auth';
import { apiFetch } from '../../lib/api';
import { PRIORITY_LABELS } from '../../lib/sla';
import type {
  SlaCalendarConfig,
  SlaHoliday,
  SlaPolicy,
  SlaTimeRange,
  SlaWeeklySchedule
} from '../../types/domain';

const PRIORITY_ORDER = ['high', 'medium', 'low'];

const WEEKDAYS_ORDERED = [
  { key: '1', label: 'Lunes', short: 'Lun' },
  { key: '2', label: 'Martes', short: 'Mar' },
  { key: '3', label: 'Miércoles', short: 'Mié' },
  { key: '4', label: 'Jueves', short: 'Jue' },
  { key: '5', label: 'Viernes', short: 'Vie' },
  { key: '6', label: 'Sábado', short: 'Sáb' },
  { key: '0', label: 'Domingo', short: 'Dom' }
];

const TIMEZONE_OPTIONS = [
  { value: 'America/Argentina/Buenos_Aires', label: 'Argentina (UTC-3 · Buenos Aires)' },
  { value: 'America/Montevideo', label: 'Uruguay (UTC-3 · Montevideo)' },
  { value: 'America/Santiago', label: 'Chile (Santiago)' },
  { value: 'America/Asuncion', label: 'Paraguay (Asunción)' },
  { value: 'America/Lima', label: 'Perú (UTC-5 · Lima)' },
  { value: 'America/Bogota', label: 'Colombia (UTC-5 · Bogotá)' },
  { value: 'America/Mexico_City', label: 'México (Ciudad de México)' },
  { value: 'Europe/Madrid', label: 'España (Madrid)' },
  { value: 'UTC', label: 'UTC' }
];

const DEFAULT_WEEKLY_SCHEDULE: SlaWeeklySchedule = {
  '0': { enabled: false, ranges: [] },
  '1': { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  '2': { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  '3': { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  '4': { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  '5': { enabled: true, ranges: [{ start: '08:00', end: '18:00' }] },
  '6': { enabled: false, ranges: [] }
};

const DEFAULT_CALENDAR: SlaCalendarConfig = {
  business_hours_enabled: false,
  exclude_holidays: true,
  timezone: 'America/Argentina/Buenos_Aires',
  weekly_schedule: DEFAULT_WEEKLY_SCHEDULE,
  holidays: []
};

const FIXED_AR_HOLIDAYS = (year: number) => [
  { holiday_date: `${year}-01-01`, name: 'Año Nuevo', recurring: true },
  { holiday_date: `${year}-03-24`, name: 'Día Nacional de la Memoria', recurring: true },
  { holiday_date: `${year}-04-02`, name: 'Día del Veterano y de los Caídos en Malvinas', recurring: true },
  { holiday_date: `${year}-05-01`, name: 'Día del Trabajador', recurring: true },
  { holiday_date: `${year}-05-25`, name: 'Día de la Revolución de Mayo', recurring: true },
  { holiday_date: `${year}-06-20`, name: 'Paso a la Inmortalidad del Gral. Belgrano', recurring: true },
  { holiday_date: `${year}-07-09`, name: 'Día de la Independencia', recurring: true },
  { holiday_date: `${year}-12-08`, name: 'Inmaculada Concepción de María', recurring: true },
  { holiday_date: `${year}-12-25`, name: 'Navidad', recurring: true }
];

function parseMinutes(time: string): number | null {
  if (time === '24:00') return 1440;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function computeDayMinutes(ranges: SlaTimeRange[]): number {
  return ranges.reduce((acc, r) => {
    const start = parseMinutes(r.start);
    const end = parseMinutes(r.end);
    if (start === null || end === null || end <= start) return acc;
    return acc + (end - start);
  }, 0);
}

function formatDurationHours(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0 h';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) return `${hours} h`;
  return `${hours} h ${mins} min`;
}

function formatHolidayDate(dateStr: string, recurring: boolean): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (recurring) {
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: 'long', timeZone: 'UTC' });
  }
  return d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

function summarizeEnabledDays(schedule: SlaWeeklySchedule): string {
  const enabledIndices = WEEKDAYS_ORDERED.map((d, idx) => ({ ...d, idx })).filter(
    (d) => schedule[d.key]?.enabled
  );
  if (enabledIndices.length === 0) return 'Sin días habilitados';
  if (enabledIndices.length === 7) return 'Todos los días';

  const isContiguous = enabledIndices.every(
    (item, i) => i === 0 || item.idx === enabledIndices[i - 1].idx + 1
  );
  if (isContiguous && enabledIndices.length >= 2) {
    return `${enabledIndices[0].short} a ${enabledIndices[enabledIndices.length - 1].short}`;
  }
  return enabledIndices.map((d) => d.short).join(', ');
}

export default function AdminSlaPolicies() {
  const navigate = useNavigate();
  const [policies, setPolicies] = useState<SlaPolicy[]>([]);
  const [calendar, setCalendar] = useState<SlaCalendarConfig>(DEFAULT_CALENDAR);
  const [loading, setLoading] = useState(true);
  const [savingPolicies, setSavingPolicies] = useState(false);
  const [savingCalendar, setSavingCalendar] = useState(false);

  // Rango semanal y horario rápido
  const [quickFromDay, setQuickFromDay] = useState('1'); // Lunes
  const [quickToDay, setQuickToDay] = useState('5'); // Viernes
  const [quickStart, setQuickStart] = useState('08:00');
  const [quickEnd, setQuickEnd] = useState('18:00');

  // Formulario de feriado nuevo
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayRecurring, setNewHolidayRecurring] = useState(false);
  const [addingHoliday, setAddingHoliday] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [deletingHolidayId, setDeletingHolidayId] = useState<number | null>(null);

  const apiCall = async (path: string, options: RequestInit = {}) => {
    const token = getToken();
    if (!token) {
      navigate('/');
      return null;
    }

    const response = await apiFetch(path, options);

    if (response.status === 401) {
      return null;
    }
    if (response.status === 403) {
      navigate('/dashboard');
      return null;
    }

    const data = await response.json().catch(() => ({}));
    return { response, data };
  };

  const loadAll = async () => {
    setLoading(true);
    const [policiesResult, calendarResult] = await Promise.all([
      apiCall('/admin/sla-policies'),
      apiCall('/admin/sla-calendar')
    ]);

    if (policiesResult?.response.ok) {
      const rows = Array.isArray(policiesResult.data) ? policiesResult.data : [];
      setPolicies(
        PRIORITY_ORDER.map((p) => rows.find((r: SlaPolicy) => r.priority === p)).filter(
          Boolean
        ) as SlaPolicy[]
      );
    }

    if (calendarResult?.response.ok && calendarResult.data) {
      setCalendar({
        business_hours_enabled: Boolean(calendarResult.data.business_hours_enabled),
        exclude_holidays:
          calendarResult.data.exclude_holidays === undefined
            ? true
            : Boolean(calendarResult.data.exclude_holidays),
        timezone: calendarResult.data.timezone || DEFAULT_CALENDAR.timezone,
        weekly_schedule: calendarResult.data.weekly_schedule || DEFAULT_WEEKLY_SCHEDULE,
        holidays: Array.isArray(calendarResult.data.holidays) ? calendarResult.data.holidays : []
      });
    }

    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const weeklyMinutes = useMemo(() => {
    return WEEKDAYS_ORDERED.reduce((sum, day) => {
      const cfg = calendar.weekly_schedule[day.key];
      if (!cfg?.enabled) return sum;
      return sum + computeDayMinutes(cfg.ranges);
    }, 0);
  }, [calendar.weekly_schedule]);

  const timezoneSelectOptions = useMemo(() => {
    const exists = TIMEZONE_OPTIONS.some((opt) => opt.value === calendar.timezone);
    if (exists) return TIMEZONE_OPTIONS;
    return [{ value: calendar.timezone, label: calendar.timezone }, ...TIMEZONE_OPTIONS];
  }, [calendar.timezone]);

  const handlePolicyChange = (
    priority: string,
    field: 'response_hours' | 'resolution_hours',
    value: string
  ) => {
    setPolicies((prev) =>
      prev.map((p) =>
        p.priority === priority ? { ...p, [field]: value === '' ? ('' as unknown as number) : Number(value) } : p
      )
    );
  };

  const handleSavePolicies = async () => {
    for (const p of policies) {
      const rh = Number(p.response_hours);
      const rs = Number(p.resolution_hours);
      if (!rh || !rs || rh < 1 || rs < 1) {
        toast.error('Completá horas válidas para todas las prioridades');
        return;
      }
      if (rs < rh) {
        toast.error(`En ${PRIORITY_LABELS[p.priority]}: resolución debe ser ≥ respuesta`);
        return;
      }
    }

    setSavingPolicies(true);
    try {
      const result = await apiCall('/admin/sla-policies', {
        method: 'PUT',
        body: JSON.stringify({
          policies: policies.map((p) => ({
            priority: p.priority,
            response_hours: Number(p.response_hours),
            resolution_hours: Number(p.resolution_hours)
          }))
        })
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error(result.data.message || 'No se pudieron guardar las políticas');
        return;
      }
      toast.success('Políticas SLA actualizadas');
    } catch {
      toast.error('Error conectando con el backend');
    } finally {
      setSavingPolicies(false);
    }
  };

  const updateDay = (dayKey: string, updater: (prev: { enabled: boolean; ranges: SlaTimeRange[] }) => { enabled: boolean; ranges: SlaTimeRange[] }) => {
    setCalendar((prev) => {
      const current = prev.weekly_schedule[dayKey] || { enabled: false, ranges: [] };
      return {
        ...prev,
        weekly_schedule: {
          ...prev.weekly_schedule,
          [dayKey]: updater(current)
        }
      };
    });
  };

  const handleToggleDay = (dayKey: string, enabled: boolean) => {
    updateDay(dayKey, (current) => ({
      enabled,
      ranges:
        enabled && current.ranges.length === 0
          ? [{ start: quickStart || '08:00', end: quickEnd || '18:00' }]
          : current.ranges
    }));
  };

  const handleRangeChange = (
    dayKey: string,
    index: number,
    field: 'start' | 'end',
    value: string
  ) => {
    updateDay(dayKey, (current) => ({
      ...current,
      ranges: current.ranges.map((r, i) => (i === index ? { ...r, [field]: value } : r))
    }));
  };

  const handleAddRange = (dayKey: string) => {
    updateDay(dayKey, (current) => {
      if (current.ranges.length >= 6) return current;
      const last = current.ranges[current.ranges.length - 1];
      let nextStart = '14:00';
      let nextEnd = '18:00';
      if (last) {
        const lastEndMin = parseMinutes(last.end);
        if (lastEndMin !== null && lastEndMin < 23 * 60) {
          const suggestedStart = Math.min(lastEndMin + 60, 22 * 60);
          const suggestedEnd = Math.min(suggestedStart + 240, 23 * 60 + 59);
          nextStart = formatMinutes(suggestedStart);
          nextEnd = formatMinutes(suggestedEnd);
        }
      }
      return {
        enabled: true,
        ranges: [...current.ranges, { start: nextStart, end: nextEnd }]
      };
    });
  };

  const handleRemoveRange = (dayKey: string, index: number) => {
    updateDay(dayKey, (current) => {
      const nextRanges = current.ranges.filter((_, i) => i !== index);
      return {
        enabled: nextRanges.length > 0 ? current.enabled : false,
        ranges: nextRanges
      };
    });
  };

  const applyRangeToDays = (fromKey: string, toKey: string, start: string, end: string) => {
    const startMin = parseMinutes(start);
    const endMin = parseMinutes(end);
    if (startMin === null || endMin === null || endMin <= startMin) {
      toast.error('La hora de fin debe ser posterior a la hora de inicio');
      return;
    }

    const fromIdx = WEEKDAYS_ORDERED.findIndex((d) => d.key === fromKey);
    const toIdx = WEEKDAYS_ORDERED.findIndex((d) => d.key === toKey);
    if (fromIdx < 0 || toIdx < 0) return;

    const activeKeys = new Set<string>();
    if (fromIdx <= toIdx) {
      for (let i = fromIdx; i <= toIdx; i += 1) activeKeys.add(WEEKDAYS_ORDERED[i].key);
    } else {
      for (let i = fromIdx; i < WEEKDAYS_ORDERED.length; i += 1) activeKeys.add(WEEKDAYS_ORDERED[i].key);
      for (let i = 0; i <= toIdx; i += 1) activeKeys.add(WEEKDAYS_ORDERED[i].key);
    }

    setCalendar((prev) => {
      const nextSchedule: SlaWeeklySchedule = {};
      for (const d of WEEKDAYS_ORDERED) {
        if (activeKeys.has(d.key)) {
          nextSchedule[d.key] = { enabled: true, ranges: [{ start, end }] };
        } else {
          nextSchedule[d.key] = { enabled: false, ranges: [] };
        }
      }
      return {
        ...prev,
        business_hours_enabled: true,
        weekly_schedule: nextSchedule
      };
    });
  };

  const handleSaveCalendar = async () => {
    for (const day of WEEKDAYS_ORDERED) {
      const cfg = calendar.weekly_schedule[day.key];
      if (!cfg?.enabled) continue;
      if (!cfg.ranges.length) {
        toast.error(`${day.label}: agregá al menos una franja horaria`);
        return;
      }
      const parsed = cfg.ranges.map((r) => ({
        start: parseMinutes(r.start),
        end: parseMinutes(r.end)
      }));
      for (const r of parsed) {
        if (r.start === null || r.end === null || r.end <= r.start) {
          toast.error(`${day.label}: revisá que cada hora de fin sea posterior a la de inicio`);
          return;
        }
      }
      const sorted = [...parsed].sort((a, b) => (a.start as number) - (b.start as number));
      for (let i = 1; i < sorted.length; i += 1) {
        if ((sorted[i].start as number) < (sorted[i - 1].end as number)) {
          toast.error(`${day.label}: hay franjas horarias superpuestas`);
          return;
        }
      }
    }

    if (calendar.business_hours_enabled && weeklyMinutes === 0) {
      toast.error('Habilitá al menos un día con horario laboral');
      return;
    }

    setSavingCalendar(true);
    try {
      const result = await apiCall('/admin/sla-calendar', {
        method: 'PUT',
        body: JSON.stringify({
          business_hours_enabled: calendar.business_hours_enabled,
          exclude_holidays: calendar.exclude_holidays,
          timezone: calendar.timezone,
          weekly_schedule: calendar.weekly_schedule
        })
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error(result.data.message || 'No se pudo guardar el horario laboral');
        return;
      }
      if (result.data.calendar) {
        setCalendar(result.data.calendar);
      }
      toast.success('Horario laboral SLA actualizado');
    } catch {
      toast.error('Error conectando con el backend');
    } finally {
      setSavingCalendar(false);
    }
  };

  const handleAddHoliday = async () => {
    if (!newHolidayDate) {
      toast.error('Seleccioná una fecha para el feriado');
      return;
    }
    if (!newHolidayName.trim()) {
      toast.error('Ingresá un nombre o descripción del feriado');
      return;
    }

    setAddingHoliday(true);
    try {
      const result = await apiCall('/admin/sla-holidays', {
        method: 'POST',
        body: JSON.stringify({
          holiday_date: newHolidayDate,
          name: newHolidayName.trim(),
          recurring: newHolidayRecurring
        })
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error(result.data.message || 'No se pudo agregar el feriado');
        return;
      }

      const created: SlaHoliday = result.data;
      setCalendar((prev) => ({
        ...prev,
        holidays: [...prev.holidays, created].sort((a, b) =>
          a.holiday_date.localeCompare(b.holiday_date)
        )
      }));
      setNewHolidayDate('');
      setNewHolidayName('');
      setNewHolidayRecurring(false);
      toast.success('Feriado agregado');
    } catch {
      toast.error('Error conectando con el backend');
    } finally {
      setAddingHoliday(false);
    }
  };

  const handleLoadArHolidays = async () => {
    setBulkLoading(true);
    try {
      const year = new Date().getFullYear();
      const result = await apiCall('/admin/sla-holidays/bulk', {
        method: 'POST',
        body: JSON.stringify({ holidays: FIXED_AR_HOLIDAYS(year) })
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error(result.data.message || 'No se pudieron cargar los feriados');
        return;
      }
      if (Array.isArray(result.data.holidays)) {
        setCalendar((prev) => ({ ...prev, holidays: result.data.holidays }));
      }
      toast.success(result.data.message || 'Feriados cargados');
    } catch {
      toast.error('Error conectando con el backend');
    } finally {
      setBulkLoading(false);
    }
  };

  const handleDeleteHoliday = async (holiday: SlaHoliday) => {
    setDeletingHolidayId(holiday.id);
    try {
      const result = await apiCall(`/admin/sla-holidays/${holiday.id}`, {
        method: 'DELETE'
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error(result.data.message || 'No se pudo eliminar el feriado');
        return;
      }
      setCalendar((prev) => ({
        ...prev,
        holidays: prev.holidays.filter((h) => h.id !== holiday.id)
      }));
      toast.success('Feriado eliminado');
    } catch {
      toast.error('Error conectando con el backend');
    } finally {
      setDeletingHolidayId(null);
    }
  };

  const hoursUnitLabel = calendar.business_hours_enabled ? 'horas hábiles' : 'horas corridas';

  return (
    <SupportShell
      title="Políticas SLA"
      subtitle={
        calendar.business_hours_enabled
          ? 'Tiempos de respuesta y resolución por prioridad (solo incidentes). Horario laboral activo.'
          : 'Tiempos de respuesta y resolución por prioridad (solo incidentes). Horas corridas 24/7.'
      }
      backTo="/admin"
    >
      <Paper
        elevation={0}
        sx={{ p: 2.5, border: '1px solid', borderColor: 'divider', borderRadius: 2, mb: 2.5 }}
      >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Los cambios aplican a <strong>incidentes nuevos</strong> y cuando se modifica la prioridad de uno
          existente. El estado <strong>En espera</strong> pausa el temporizador SLA hasta reanudar el ticket.
        </Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Chip
            size="small"
            color={calendar.business_hours_enabled ? 'primary' : 'default'}
            label={
              calendar.business_hours_enabled
                ? `Horario laboral activo (${summarizeEnabledDays(calendar.weekly_schedule)} · ${formatDurationHours(weeklyMinutes)}/sem)`
                : 'Modo 24/7 (horas corridas)'
            }
          />
          {calendar.business_hours_enabled && (
            <Chip
              size="small"
              variant="outlined"
              color={calendar.exclude_holidays ? 'success' : 'default'}
              label={
                calendar.exclude_holidays
                  ? `Feriados excluidos (${calendar.holidays.length})`
                  : 'Feriados no excluidos'
              }
            />
          )}
        </Stack>
      </Paper>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Stack spacing={3}>
          {/* Sección 1: Políticas por prioridad */}
          <Paper
            elevation={0}
            sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}
          >
            <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                Tiempos objetivo por prioridad
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Expresados en <strong>{hoursUnitLabel}</strong>.
              </Typography>
            </Box>

            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell sx={{ fontWeight: 600 }}>Prioridad</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Respuesta ({hoursUnitLabel})</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Resolución ({hoursUnitLabel})</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {policies.map((policy) => (
                    <TableRow key={policy.priority}>
                      <TableCell sx={{ fontWeight: 600 }}>
                        {PRIORITY_LABELS[policy.priority] || policy.priority}
                      </TableCell>
                      <TableCell>
                        <TextField
                          type="number"
                          size="small"
                          value={policy.response_hours}
                          onChange={(e) =>
                            handlePolicyChange(policy.priority, 'response_hours', e.target.value)
                          }
                          inputProps={{ min: 1, max: 720 }}
                          sx={{ width: 120 }}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          type="number"
                          size="small"
                          value={policy.resolution_hours}
                          onChange={(e) =>
                            handlePolicyChange(policy.priority, 'resolution_hours', e.target.value)
                          }
                          inputProps={{ min: 1, max: 720 }}
                          sx={{ width: 120 }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            <Stack
              direction="row"
              spacing={1.5}
              sx={{ p: 2.5, borderTop: '1px solid', borderColor: 'divider' }}
            >
              <Button
                variant="contained"
                startIcon={<SaveIcon />}
                disabled={savingPolicies}
                onClick={handleSavePolicies}
              >
                {savingPolicies ? 'Guardando...' : 'Guardar políticas'}
              </Button>
            </Stack>
          </Paper>

          {/* Sección 2: Horario laboral y rangos semanales */}
          <Paper
            elevation={0}
            sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              justifyContent="space-between"
              spacing={1.5}
              sx={{ px: 2.5, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}
            >
              <Stack direction="row" spacing={1.25} alignItems="center">
                <ScheduleIcon color="primary" />
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Horario laboral y rangos semanales
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Definí en qué días y franjas horarias corre el tiempo de SLA. Fuera de este horario el
                    reloj queda pausado.
                  </Typography>
                </Box>
              </Stack>

              <FormControlLabel
                control={
                  <Switch
                    checked={calendar.business_hours_enabled}
                    onChange={(e) =>
                      setCalendar((prev) => ({ ...prev, business_hours_enabled: e.target.checked }))
                    }
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Usar horario laboral
                  </Typography>
                }
                sx={{ m: 0, whiteSpace: 'nowrap' }}
              />
            </Stack>

            <Box sx={{ p: 2.5 }}>
              {!calendar.business_hours_enabled && (
                <Alert severity="info" sx={{ mb: 2.5 }}>
                  El cálculo actual está en modo <strong>24/7 (horas corridas)</strong>. Activá{' '}
                  <strong>Usar horario laboral</strong> y guardá los cambios para que el SLA solo corra dentro
                  de la jornada configurada.
                </Alert>
              )}

              <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={2}
                alignItems={{ xs: 'stretch', md: 'center' }}
                justifyContent="space-between"
                sx={{ mb: 2.5 }}
              >
                <TextField
                  select
                  size="small"
                  label="Zona horaria"
                  value={calendar.timezone}
                  onChange={(e) => setCalendar((prev) => ({ ...prev, timezone: e.target.value }))}
                  sx={{ minWidth: { xs: '100%', sm: 300 } }}
                >
                  {timezoneSelectOptions.map((tz) => (
                    <MenuItem key={tz.value} value={tz.value}>
                      {tz.label}
                    </MenuItem>
                  ))}
                </TextField>

                <FormControlLabel
                  control={
                    <Switch
                      checked={calendar.exclude_holidays}
                      onChange={(e) =>
                        setCalendar((prev) => ({ ...prev, exclude_holidays: e.target.checked }))
                      }
                    />
                  }
                  label="Excluir feriados del cálculo SLA"
                  sx={{ m: 0 }}
                />
              </Stack>

              {/* Configuración rápida de rango semanal y horario */}
              <Box
                sx={{
                  p: 2,
                  mb: 2.5,
                  borderRadius: 1.5,
                  bgcolor: 'action.hover',
                  border: '1px solid',
                  borderColor: 'divider'
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 1.5 }}>
                  Aplicación rápida por rango de días y horario
                </Typography>

                <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap alignItems="center">
                  <TextField
                    select
                    size="small"
                    label="Desde"
                    value={quickFromDay}
                    onChange={(e) => setQuickFromDay(e.target.value)}
                    sx={{ minWidth: 130, bgcolor: 'background.paper' }}
                  >
                    {WEEKDAYS_ORDERED.map((d) => (
                      <MenuItem key={d.key} value={d.key}>
                        {d.label}
                      </MenuItem>
                    ))}
                  </TextField>

                  <TextField
                    select
                    size="small"
                    label="Hasta"
                    value={quickToDay}
                    onChange={(e) => setQuickToDay(e.target.value)}
                    sx={{ minWidth: 130, bgcolor: 'background.paper' }}
                  >
                    {WEEKDAYS_ORDERED.map((d) => (
                      <MenuItem key={d.key} value={d.key}>
                        {d.label}
                      </MenuItem>
                    ))}
                  </TextField>

                  <TextField
                    type="time"
                    size="small"
                    label="Hora inicio"
                    value={quickStart}
                    onChange={(e) => setQuickStart(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    sx={{ width: 135, bgcolor: 'background.paper' }}
                  />

                  <TextField
                    type="time"
                    size="small"
                    label="Hora fin"
                    value={quickEnd}
                    onChange={(e) => setQuickEnd(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    sx={{ width: 135, bgcolor: 'background.paper' }}
                  />

                  <Button
                    variant="outlined"
                    onClick={() => applyRangeToDays(quickFromDay, quickToDay, quickStart, quickEnd)}
                  >
                    Aplicar rango
                  </Button>
                </Stack>

                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center', mr: 0.5 }}>
                    Atajos:
                  </Typography>
                  <Chip
                    size="small"
                    variant="outlined"
                    label="Lun–Vie 08:00–18:00"
                    onClick={() => {
                      setQuickFromDay('1');
                      setQuickToDay('5');
                      setQuickStart('08:00');
                      setQuickEnd('18:00');
                      applyRangeToDays('1', '5', '08:00', '18:00');
                    }}
                  />
                  <Chip
                    size="small"
                    variant="outlined"
                    label="Lun–Vie 09:00–18:00"
                    onClick={() => {
                      setQuickFromDay('1');
                      setQuickToDay('5');
                      setQuickStart('09:00');
                      setQuickEnd('18:00');
                      applyRangeToDays('1', '5', '09:00', '18:00');
                    }}
                  />
                  <Chip
                    size="small"
                    variant="outlined"
                    label="Lun–Sáb 08:00–13:00"
                    onClick={() => {
                      setQuickFromDay('1');
                      setQuickToDay('6');
                      setQuickStart('08:00');
                      setQuickEnd('13:00');
                      applyRangeToDays('1', '6', '08:00', '13:00');
                    }}
                  />
                </Stack>
              </Box>

              {/* Detalle por día de la semana */}
              <TableContainer
                sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5, overflow: 'hidden' }}
              >
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ bgcolor: 'action.hover' }}>
                      <TableCell sx={{ fontWeight: 600, width: 170 }}>Día</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Franjas horarias</TableCell>
                      <TableCell sx={{ fontWeight: 600, width: 120 }} align="right">
                        Jornada
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {WEEKDAYS_ORDERED.map((day) => {
                      const cfg = calendar.weekly_schedule[day.key] || { enabled: false, ranges: [] };
                      const dayMins = cfg.enabled ? computeDayMinutes(cfg.ranges) : 0;

                      return (
                        <TableRow key={day.key} sx={{ opacity: cfg.enabled ? 1 : 0.72 }}>
                          <TableCell>
                            <FormControlLabel
                              control={
                                <Switch
                                  size="small"
                                  checked={cfg.enabled}
                                  onChange={(e) => handleToggleDay(day.key, e.target.checked)}
                                />
                              }
                              label={
                                <Typography variant="body2" sx={{ fontWeight: cfg.enabled ? 600 : 400 }}>
                                  {day.label}
                                </Typography>
                              }
                              sx={{ m: 0 }}
                            />
                          </TableCell>

                          <TableCell sx={{ py: 1.25 }}>
                            {!cfg.enabled ? (
                              <Chip size="small" variant="outlined" label="No laborable (SLA pausado)" />
                            ) : (
                              <Stack spacing={1}>
                                {cfg.ranges.map((range, idx) => (
                                  <Stack
                                    key={`${day.key}-${idx}`}
                                    direction="row"
                                    spacing={1}
                                    alignItems="center"
                                    flexWrap="wrap"
                                    useFlexGap
                                  >
                                    <TextField
                                      type="time"
                                      size="small"
                                      value={range.start}
                                      onChange={(e) =>
                                        handleRangeChange(day.key, idx, 'start', e.target.value)
                                      }
                                      sx={{ width: 125 }}
                                    />
                                    <Typography variant="body2" color="text.secondary">
                                      a
                                    </Typography>
                                    <TextField
                                      type="time"
                                      size="small"
                                      value={range.end}
                                      onChange={(e) =>
                                        handleRangeChange(day.key, idx, 'end', e.target.value)
                                      }
                                      sx={{ width: 125 }}
                                    />

                                    {cfg.ranges.length > 1 && (
                                      <Tooltip title="Quitar franja">
                                        <IconButton
                                          size="small"
                                          color="error"
                                          onClick={() => handleRemoveRange(day.key, idx)}
                                        >
                                          <DeleteOutlineIcon fontSize="small" />
                                        </IconButton>
                                      </Tooltip>
                                    )}

                                    {idx === cfg.ranges.length - 1 && cfg.ranges.length < 6 && (
                                      <Button
                                        size="small"
                                        startIcon={<AddIcon />}
                                        onClick={() => handleAddRange(day.key)}
                                      >
                                        Franja
                                      </Button>
                                    )}
                                  </Stack>
                                ))}
                              </Stack>
                            )}
                          </TableCell>

                          <TableCell align="right">
                            <Typography variant="body2" color={dayMins > 0 ? 'text.primary' : 'text.secondary'}>
                              {dayMins > 0 ? formatDurationHours(dayMins) : '—'}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>

            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              justifyContent="space-between"
              sx={{ p: 2.5, borderTop: '1px solid', borderColor: 'divider' }}
            >
              <Button
                variant="contained"
                startIcon={<SaveIcon />}
                disabled={savingCalendar}
                onClick={handleSaveCalendar}
              >
                {savingCalendar ? 'Guardando...' : 'Guardar horario laboral'}
              </Button>
              <Typography variant="body2" color="text.secondary">
                Total configurado: <strong>{formatDurationHours(weeklyMinutes)} hábiles / semana</strong>
              </Typography>
            </Stack>
          </Paper>

          {/* Sección 3: Feriados excluidos */}
          <Paper
            elevation={0}
            sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              justifyContent="space-between"
              spacing={1.5}
              sx={{ px: 2.5, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}
            >
              <Stack direction="row" spacing={1.25} alignItems="center">
                <EventBusyIcon color="primary" />
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Calendario de feriados
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Los días cargados aquí no consumen tiempo de SLA cuando la exclusión de feriados está
                    activa.
                  </Typography>
                </Box>
              </Stack>

              <Button
                variant="outlined"
                size="small"
                startIcon={<AutoFixHighIcon />}
                disabled={bulkLoading}
                onClick={handleLoadArHolidays}
              >
                {bulkLoading ? 'Cargando...' : 'Cargar feriados fijos (AR)'}
              </Button>
            </Stack>

            <Box sx={{ p: 2.5 }}>
              {(!calendar.business_hours_enabled || !calendar.exclude_holidays) && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  Los feriados que agregues quedarán guardados, pero solo se excluyen cuando{' '}
                  <strong>Usar horario laboral</strong> y <strong>Excluir feriados</strong> estén activos y
                  guardados.
                </Alert>
              )}

              <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={1.5}
                alignItems={{ xs: 'stretch', md: 'center' }}
                sx={{ mb: 2.5 }}
              >
                <TextField
                  type="date"
                  size="small"
                  label="Fecha"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  sx={{ minWidth: 170 }}
                />

                <TextField
                  size="small"
                  label="Descripción del feriado"
                  placeholder="Ej: Día de la Independencia"
                  value={newHolidayName}
                  onChange={(e) => setNewHolidayName(e.target.value)}
                  inputProps={{ maxLength: 120 }}
                  sx={{ flex: 1, minWidth: 220 }}
                />

                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={newHolidayRecurring}
                      onChange={(e) => setNewHolidayRecurring(e.target.checked)}
                    />
                  }
                  label={<Typography variant="body2">Repetir todos los años</Typography>}
                  sx={{ m: 0, whiteSpace: 'nowrap' }}
                />

                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  disabled={addingHoliday}
                  onClick={handleAddHoliday}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  {addingHoliday ? 'Agregando...' : 'Agregar feriado'}
                </Button>
              </Stack>

              <Divider sx={{ mb: 2 }} />

              {calendar.holidays.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                  No hay feriados configurados todavía. Podés agregarlos manualmente o usar el botón de
                  feriados fijos.
                </Typography>
              ) : (
                <TableContainer
                  sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5, overflow: 'hidden' }}
                >
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell sx={{ fontWeight: 600, width: 170 }}>Fecha</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Descripción</TableCell>
                        <TableCell sx={{ fontWeight: 600, width: 160 }}>Frecuencia</TableCell>
                        <TableCell sx={{ fontWeight: 600, width: 80 }} align="right">
                          Acción
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {calendar.holidays.map((holiday) => (
                        <TableRow key={holiday.id}>
                          <TableCell sx={{ fontWeight: 500 }}>
                            {formatHolidayDate(holiday.holiday_date, holiday.recurring)}
                          </TableCell>
                          <TableCell>{holiday.name}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              variant="outlined"
                              color={holiday.recurring ? 'primary' : 'default'}
                              label={holiday.recurring ? 'Anual' : 'Fecha única'}
                            />
                          </TableCell>
                          <TableCell align="right">
                            <Tooltip title="Eliminar feriado">
                              <IconButton
                                size="small"
                                color="error"
                                disabled={deletingHolidayId === holiday.id}
                                onClick={() => handleDeleteHoliday(holiday)}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          </Paper>

          <Box>
            <Button variant="text" onClick={() => navigate('/admin')}>
              Volver al panel
            </Button>
          </Box>
        </Stack>
      )}
    </SupportShell>
  );
}
