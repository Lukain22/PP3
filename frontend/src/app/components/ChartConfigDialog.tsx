import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  MenuItem,
  Paper,
  TextField,
  Typography
} from '@mui/material';
import PieChartIcon from '@mui/icons-material/PieChart';
import BarChartIcon from '@mui/icons-material/BarChart';
import AlignHorizontalLeftIcon from '@mui/icons-material/AlignHorizontalLeft';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import {
  CHART_TYPE_OPTIONS,
  METRIC_OPTIONS,
  getMetricLabel,
  makeId,
  type ChartType,
  type DashboardChartConfig,
  type DashboardMetric
} from '../../lib/dashboards';

interface ChartConfigDialogProps {
  open: boolean;
  initial?: DashboardChartConfig | null;
  onClose: () => void;
  onSave: (chart: DashboardChartConfig) => void;
}

const CHART_TYPE_ICONS: Record<ChartType, ReactNode> = {
  pie: <PieChartIcon fontSize="medium" />,
  column: <BarChartIcon fontSize="medium" />,
  bar: <AlignHorizontalLeftIcon fontSize="medium" />,
  line: <ShowChartIcon fontSize="medium" />
};

export default function ChartConfigDialog({
  open,
  initial,
  onClose,
  onSave
}: ChartConfigDialogProps) {
  const [chartType, setChartType] = useState<ChartType>('pie');
  const [metric, setMetric] = useState<DashboardMetric>('by_status');
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (!open) return;
    setChartType(initial?.chartType || 'pie');
    setMetric(initial?.metric || 'by_status');
    setTitle(initial?.title || '');
  }, [open, initial]);

  const selectedMetricMeta = METRIC_OPTIONS.find((item) => item.value === metric);

  const handleConfirm = () => {
    onSave({
      id: initial?.id || makeId('chart'),
      chartType,
      metric,
      title: title.trim() || getMetricLabel(metric)
    });
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 600 }}>
        {initial ? 'Configurar gráfico' : 'Agregar gráfico'}
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pt: 0.5 }}>
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.25 }}>
              Tipo de gráfico
            </Typography>
            <Grid container spacing={1.25}>
              {CHART_TYPE_OPTIONS.map((option) => {
                const selected = chartType === option.value;
                return (
                  <Grid size={{ xs: 6 }} key={option.value}>
                    <Paper
                      variant="outlined"
                      onClick={() => setChartType(option.value)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setChartType(option.value);
                        }
                      }}
                      sx={{
                        p: 1.5,
                        cursor: 'pointer',
                        borderRadius: 2,
                        borderWidth: selected ? 2 : 1,
                        borderColor: selected ? 'primary.main' : 'divider',
                        bgcolor: selected ? 'action.selected' : 'background.paper',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                        transition: 'border-color 0.15s ease, background-color 0.15s ease',
                        '&:hover': {
                          borderColor: 'primary.main'
                        }
                      }}
                    >
                      <Box sx={{ color: selected ? 'primary.main' : 'text.secondary', display: 'flex' }}>
                        {CHART_TYPE_ICONS[option.value]}
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {option.label}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>
                          {option.description}
                        </Typography>
                      </Box>
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          </Box>

          <TextField
            select
            fullWidth
            size="small"
            label="Métrica a visualizar"
            value={metric}
            onChange={(e) => {
              const nextMetric = e.target.value as DashboardMetric;
              const prevDefault = getMetricLabel(metric);
              setMetric(nextMetric);
              if (!title.trim() || title.trim() === prevDefault) {
                setTitle(getMetricLabel(nextMetric));
              }
            }}
            helperText={selectedMetricMeta?.hint}
          >
            {METRIC_OPTIONS.map((item) => (
              <MenuItem key={item.value} value={item.value}>
                {item.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            fullWidth
            size="small"
            label="Título del gráfico (opcional)"
            placeholder={getMetricLabel(metric)}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 120 } }}
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.75 }}>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button onClick={handleConfirm} variant="contained">
          {initial ? 'Guardar cambios' : 'Agregar gráfico'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
