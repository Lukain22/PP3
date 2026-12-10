import {
  Box,
  Checkbox,
  Chip,
  FormControl,
  Grid,
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Select,
  TextField,
  Typography
} from '@mui/material';
import type { SelectChangeEvent } from '@mui/material/Select';
import { CATEGORIES } from '../../lib/categories';
import { TICKET_STATUS_OPTIONS } from '../../lib/ticketStatus';
import type { DashboardFilterOptions, DashboardFilters } from '../../lib/dashboards';

const PRIORITY_OPTIONS = [
  { value: 'high', label: 'Alta' },
  { value: 'medium', label: 'Media' },
  { value: 'low', label: 'Baja' }
];

interface DashboardFiltersFieldsProps {
  value: DashboardFilters;
  onChange: (next: DashboardFilters) => void;
  options: DashboardFilterOptions;
  compact?: boolean;
}

export default function DashboardFiltersFields({
  value,
  onChange,
  options,
  compact = false
}: DashboardFiltersFieldsProps) {
  const statusSelected = value.status || [];
  const prioritySelected = value.priority || [];
  const categoriesSelected = value.categories || [];
  const groupSelected = (value.group_ids || []).map(String);
  const techSelected = (value.technician_ids || []).map(String);

  const update = (patch: Partial<DashboardFilters>) => {
    const next: DashboardFilters = { ...value, ...patch };
    if (!next.status?.length) delete next.status;
    if (!next.priority?.length) delete next.priority;
    if (!next.categories?.length) delete next.categories;
    if (!next.group_ids?.length) delete next.group_ids;
    if (!next.technician_ids?.length) delete next.technician_ids;
    if (!next.date_from) delete next.date_from;
    if (!next.date_to) delete next.date_to;
    if (!next.resolved_from) delete next.resolved_from;
    if (!next.resolved_to) delete next.resolved_to;
    onChange(next);
  };

  const handleMultiString = (field: 'status' | 'priority' | 'categories') => (
    event: SelectChangeEvent<string[]>
  ) => {
    const raw = event.target.value;
    const arr = typeof raw === 'string' ? raw.split(',') : raw;
    update({ [field]: arr });
  };

  const handleGroups = (event: SelectChangeEvent<string[]>) => {
    const raw = event.target.value;
    const arr = typeof raw === 'string' ? raw.split(',') : raw;
    const ids = arr.map((item) => parseInt(item, 10)).filter((n) => Number.isInteger(n) && n > 0);
    update({ group_ids: ids });
  };

  const handleTechnicians = (event: SelectChangeEvent<string[]>) => {
    const raw = event.target.value;
    const arr = typeof raw === 'string' ? raw.split(',') : raw;
    const ids: Array<number | 'unassigned'> = [];
    for (const item of arr) {
      if (item === 'unassigned') {
        ids.push('unassigned');
      } else {
        const n = parseInt(item, 10);
        if (Number.isInteger(n) && n > 0) ids.push(n);
      }
    }
    update({ technician_ids: ids });
  };

  const renderChips = (selected: string[], getLabel: (val: string) => string) => {
    if (selected.length === 0) return null;
    if (selected.length <= 2) {
      return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {selected.map((val) => (
            <Chip key={val} label={getLabel(val)} size="small" sx={{ height: 20, fontSize: '0.72rem' }} />
          ))}
        </Box>
      );
    }
    return (
      <Typography variant="body2" noWrap>
        {selected.length} seleccionados
      </Typography>
    );
  };

  const colSize = compact ? { xs: 12, sm: 6 } : { xs: 12, sm: 6, md: 4 };

  return (
    <Grid container spacing={1.75}>
      <Grid size={colSize}>
        <FormControl fullWidth size="small">
          <InputLabel id="dash-filter-status-label">Estado</InputLabel>
          <Select
            labelId="dash-filter-status-label"
            multiple
            value={statusSelected}
            onChange={handleMultiString('status')}
            input={<OutlinedInput label="Estado" />}
            renderValue={(selected) =>
              renderChips(
                selected,
                (val) => TICKET_STATUS_OPTIONS.find((o) => o.value === val)?.label || val
              )
            }
          >
            {TICKET_STATUS_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                <Checkbox size="small" checked={statusSelected.includes(opt.value)} />
                <ListItemText primary={opt.label} />
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      <Grid size={colSize}>
        <FormControl fullWidth size="small">
          <InputLabel id="dash-filter-priority-label">Prioridad</InputLabel>
          <Select
            labelId="dash-filter-priority-label"
            multiple
            value={prioritySelected}
            onChange={handleMultiString('priority')}
            input={<OutlinedInput label="Prioridad" />}
            renderValue={(selected) =>
              renderChips(
                selected,
                (val) => PRIORITY_OPTIONS.find((o) => o.value === val)?.label || val
              )
            }
          >
            {PRIORITY_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                <Checkbox size="small" checked={prioritySelected.includes(opt.value)} />
                <ListItemText primary={opt.label} />
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      <Grid size={colSize}>
        <FormControl fullWidth size="small">
          <InputLabel id="dash-filter-category-label">Categoría</InputLabel>
          <Select
            labelId="dash-filter-category-label"
            multiple
            value={categoriesSelected}
            onChange={handleMultiString('categories')}
            input={<OutlinedInput label="Categoría" />}
            renderValue={(selected) => renderChips(selected, (val) => val)}
          >
            {CATEGORIES.map((cat) => (
              <MenuItem key={cat} value={cat}>
                <Checkbox size="small" checked={categoriesSelected.includes(cat)} />
                <ListItemText primary={cat} />
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      <Grid size={colSize}>
        <FormControl fullWidth size="small">
          <InputLabel id="dash-filter-group-label">Mesa de ayuda</InputLabel>
          <Select
            labelId="dash-filter-group-label"
            multiple
            value={groupSelected}
            onChange={handleGroups}
            input={<OutlinedInput label="Mesa de ayuda" />}
            renderValue={(selected) =>
              renderChips(
                selected,
                (val) => options.groups.find((g) => String(g.id) === val)?.name || `Grupo #${val}`
              )
            }
          >
            {options.groups.length === 0 ? (
              <MenuItem disabled>Sin mesas de ayuda disponibles</MenuItem>
            ) : (
              options.groups.map((group) => (
                <MenuItem key={group.id} value={String(group.id)}>
                  <Checkbox size="small" checked={groupSelected.includes(String(group.id))} />
                  <ListItemText primary={group.name} />
                </MenuItem>
              ))
            )}
          </Select>
        </FormControl>
      </Grid>

      <Grid size={colSize}>
        <FormControl fullWidth size="small">
          <InputLabel id="dash-filter-tech-label">Técnico</InputLabel>
          <Select
            labelId="dash-filter-tech-label"
            multiple
            value={techSelected}
            onChange={handleTechnicians}
            input={<OutlinedInput label="Técnico" />}
            renderValue={(selected) =>
              renderChips(selected, (val) => {
                if (val === 'unassigned') return 'Sin asignar';
                return options.technicians.find((t) => String(t.id) === val)?.email || `Técnico #${val}`;
              })
            }
          >
            <MenuItem value="unassigned">
              <Checkbox size="small" checked={techSelected.includes('unassigned')} />
              <ListItemText primary="Sin asignar" />
            </MenuItem>
            {options.technicians.map((tech) => (
              <MenuItem key={tech.id} value={String(tech.id)}>
                <Checkbox size="small" checked={techSelected.includes(String(tech.id))} />
                <ListItemText primary={tech.email} />
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      <Grid size={{ xs: 12, sm: 6, md: compact ? 6 : 6 }}>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 500 }}>
          Fecha de creación
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            type="date"
            size="small"
            fullWidth
            label="Desde"
            value={value.date_from || ''}
            onChange={(e) => update({ date_from: e.target.value })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            type="date"
            size="small"
            fullWidth
            label="Hasta"
            value={value.date_to || ''}
            onChange={(e) => update({ date_to: e.target.value })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Box>
      </Grid>

      <Grid size={{ xs: 12, sm: 6, md: compact ? 6 : 6 }}>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 500 }}>
          Fecha de resolución
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            type="date"
            size="small"
            fullWidth
            label="Desde"
            value={value.resolved_from || ''}
            onChange={(e) => update({ resolved_from: e.target.value })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            type="date"
            size="small"
            fullWidth
            label="Hasta"
            value={value.resolved_to || ''}
            onChange={(e) => update({ resolved_to: e.target.value })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Box>
      </Grid>
    </Grid>
  );
}
