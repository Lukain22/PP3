import {
  Box,
  CircularProgress,
  IconButton,
  Paper,
  Tooltip,
  Typography
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import SettingsIcon from '@mui/icons-material/Settings';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  getMetricLabel,
  type ChartDatum,
  type DashboardChartConfig
} from '../../lib/dashboards';

interface DashboardChartCardProps {
  chart: DashboardChartConfig;
  data: ChartDatum[];
  loading?: boolean;
  note?: string;
  height?: number;
  editable?: boolean;
  onConfigure?: () => void;
  onDelete?: () => void;
}

export default function DashboardChartCard({
  chart,
  data,
  loading = false,
  note,
  height = 260,
  editable = false,
  onConfigure,
  onDelete
}: DashboardChartCardProps) {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const gridStroke = dark ? '#243044' : '#e2e8f0';
  const axisTick = dark ? '#94a3b8' : '#475569';
  const tooltipStyle = {
    backgroundColor: dark ? '#111827' : '#ffffff',
    borderColor: dark ? '#334155' : '#e2e8f0',
    borderRadius: 8,
    color: dark ? '#f8fafc' : '#0f172a',
    fontSize: 13
  };

  const title = chart.title?.trim() || getMetricLabel(chart.metric);

  const renderChart = () => {
    if (loading) {
      return (
        <Box sx={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CircularProgress size={28} />
        </Box>
      );
    }

    if (!data || data.length === 0) {
      return (
        <Box
          sx={{
            height,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 0.5,
            color: 'text.secondary'
          }}
        >
          <Typography variant="body2" color="text.secondary">
            Sin datos para los filtros aplicados
          </Typography>
          {note && (
            <Typography variant="caption" color="text.secondary">
              {note}
            </Typography>
          )}
        </Box>
      );
    }

    if (chart.chartType === 'pie') {
      return (
        <Box sx={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="48%"
                outerRadius={80}
                label
              >
                {data.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Pie>
              <RechartsTooltip contentStyle={tooltipStyle} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </Box>
      );
    }

    if (chart.chartType === 'column') {
      return (
        <Box sx={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: axisTick, fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: gridStroke }}
                interval={0}
                angle={data.length > 6 ? -20 : 0}
                textAnchor={data.length > 6 ? 'end' : 'middle'}
                height={data.length > 6 ? 50 : 30}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: axisTick, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                width={36}
              />
              <RechartsTooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" name="Tickets" radius={[6, 6, 0, 0]} maxBarSize={56}>
                {data.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Box>
      );
    }

    if (chart.chartType === 'bar') {
      return (
        <Box sx={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 6, right: 20, left: 10, bottom: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fill: axisTick, fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: gridStroke }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={120}
                tick={{ fill: axisTick, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <RechartsTooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" name="Tickets" radius={[0, 6, 6, 0]} maxBarSize={28}>
                {data.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Box>
      );
    }

    // line
    const lineColor = data[0]?.color || (dark ? '#60a5fa' : '#2563eb');
    return (
      <Box sx={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis
              dataKey="name"
              tick={{ fill: axisTick, fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: gridStroke }}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: axisTick, fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <RechartsTooltip contentStyle={tooltipStyle} />
            <Line
              type="monotone"
              dataKey="value"
              name="Tickets"
              stroke={lineColor}
              strokeWidth={2.5}
              dot={{ r: 4, fill: lineColor }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </Box>
    );
  };

  return (
    <Paper
      elevation={0}
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        bgcolor: 'background.paper',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
        p: 2.25,
        height: '100%',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1,
          mb: 1.5
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.3 }} noWrap title={title}>
            {title}
          </Typography>
          {!editable && note && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
              {note}
            </Typography>
          )}
        </Box>

        {editable && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            <Tooltip title="Configurar gráfico">
              <IconButton
                size="small"
                color="primary"
                aria-label="Configurar gráfico"
                onClick={onConfigure}
              >
                <SettingsIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Eliminar gráfico">
              <IconButton
                size="small"
                color="error"
                aria-label="Eliminar gráfico"
                onClick={onDelete}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        )}
      </Box>

      <Box sx={{ flex: 1, minHeight: 0 }}>{renderChart()}</Box>
    </Paper>
  );
}
