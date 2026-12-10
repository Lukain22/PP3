import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Badge,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Grid,
  IconButton,
  Paper,
  Popover,
  Tooltip,
  Typography
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import MenuIcon from '@mui/icons-material/Menu';
import AddIcon from '@mui/icons-material/Add';
import FilterListIcon from '@mui/icons-material/FilterList';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import EditIcon from '@mui/icons-material/Edit';
import CloseIcon from '@mui/icons-material/Close';
import { toast } from 'sonner';
import SupportShell from './SupportShell';
import DashboardsDrawer from './DashboardsDrawer';
import DashboardFiltersFields from './DashboardFiltersFields';
import DashboardChartCard from './DashboardChartCard';
import { downloadDashboardPdf, type DashboardPdfRow } from '../../lib/dashboardPdf';
import { getEmail } from '../../lib/auth';
import {
  collectRowCharts,
  countActiveFilters,
  deleteDashboard,
  emptyDashboardFilters,
  fetchDashboardFilterOptions,
  fetchDashboards,
  getMetricLabel,
  queryDashboardData,
  type DashboardChartResult,
  type DashboardFilterOptions,
  type DashboardFilters,
  type DashboardRecord,
  type DashboardSummary
} from '../../lib/dashboards';
import { getTicketStatusLabel } from '../../lib/ticketStatus';
import { getPriorityLabel } from '../../lib/sla';

const EMPTY_SUMMARY: DashboardSummary = {
  total: 0,
  open: 0,
  inProgress: 0,
  onHold: 0,
  resolved: 0
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const dark = useTheme().palette.mode === 'dark';

  const [predefined, setPredefined] = useState<DashboardRecord[]>([]);
  const [custom, setCustom] = useState<DashboardRecord[]>([]);
  const [activeDashboard, setActiveDashboard] = useState<DashboardRecord | null>(null);
  const [loadingDashboards, setLoadingDashboards] = useState(true);

  const [drawerOpen, setDrawerOpen] = useState(false);

  const [filters, setFilters] = useState<DashboardFilters>(emptyDashboardFilters);
  const [draftFilters, setDraftFilters] = useState<DashboardFilters>(emptyDashboardFilters);
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const [filterOptions, setFilterOptions] = useState<DashboardFilterOptions>({
    groups: [],
    technicians: []
  });

  const [summary, setSummary] = useState<DashboardSummary>(EMPTY_SUMMARY);
  const [chartResults, setChartResults] = useState<Record<string, DashboardChartResult>>({});
  const [loadingData, setLoadingData] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    fetchDashboardFilterOptions()
      .then(setFilterOptions)
      .catch(() => setFilterOptions({ groups: [], technicians: [] }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingDashboards(true);

    fetchDashboards()
      .then((res) => {
        if (cancelled) return;
        setPredefined(res.predefined || []);
        setCustom(res.custom || []);

        const all = [...(res.custom || []), ...(res.predefined || [])];
        const requestedId = searchParams.get('id');
        const matched =
          (requestedId ? all.find((item) => String(item.id) === requestedId) : null) ||
          res.predefined?.[0] ||
          res.custom?.[0] ||
          null;

        if (matched) {
          setActiveDashboard(matched);
          setFilters(matched.filters || {});
          setDraftFilters(matched.filters || {});
        }
      })
      .catch((error) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : 'No se pudieron cargar los tableros');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDashboards(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allCharts = useMemo(
    () => (activeDashboard ? collectRowCharts(activeDashboard.layout) : []),
    [activeDashboard]
  );

  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);
  const dashboardKey = activeDashboard ? `${activeDashboard.id}:${allCharts.map((c) => c.id).join(',')}` : '';

  useEffect(() => {
    if (!activeDashboard) return;
    let cancelled = false;
    setLoadingData(true);

    queryDashboardData({
      filters,
      charts: allCharts.map((chart) => ({
        id: chart.id,
        metric: chart.metric,
        chartType: chart.chartType
      }))
    })
      .then((res) => {
        if (cancelled) return;
        setSummary(res.summary || EMPTY_SUMMARY);
        setChartResults(res.charts || {});
      })
      .catch((error) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : 'Error al consultar el tablero');
          setSummary(EMPTY_SUMMARY);
          setChartResults({});
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardKey, filtersKey]);

  const selectDashboard = (dashboard: DashboardRecord) => {
    setActiveDashboard(dashboard);
    setFilters(dashboard.filters || {});
    setDraftFilters(dashboard.filters || {});
    setSearchParams({ id: String(dashboard.id) }, { replace: true });
  };

  const handleDeleteDashboard = async (dashboard: DashboardRecord) => {
    if (dashboard.is_predefined) return;
    try {
      await deleteDashboard(dashboard.id);
      const nextCustom = custom.filter((item) => String(item.id) !== String(dashboard.id));
      setCustom(nextCustom);
      toast.success(`Tablero "${dashboard.name}" eliminado`);
      if (activeDashboard && String(activeDashboard.id) === String(dashboard.id)) {
        const fallback = predefined[0] || nextCustom[0] || null;
        if (fallback) {
          selectDashboard(fallback);
        } else {
          setActiveDashboard(null);
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo eliminar el tablero');
    }
  };

  const openFilterPopover = (anchor: HTMLElement) => {
    setDraftFilters(filters);
    setFilterAnchor(anchor);
  };

  const closeFilterPopover = () => {
    setFilterAnchor(null);
  };

  const applyFilters = () => {
    setFilters(draftFilters);
    setFilterAnchor(null);
  };

  const clearFilters = () => {
    const empty = emptyDashboardFilters();
    setDraftFilters(empty);
    setFilters(empty);
    setFilterAnchor(null);
  };

  const activeFiltersCount = countActiveFilters(filters);

  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (filters.status?.length) {
      parts.push(`Estado: ${filters.status.map(getTicketStatusLabel).join(', ')}`);
    }
    if (filters.priority?.length) {
      parts.push(`Prioridad: ${filters.priority.map(getPriorityLabel).join(', ')}`);
    }
    if (filters.categories?.length) {
      parts.push(`Categoría: ${filters.categories.join(', ')}`);
    }
    if (filters.group_ids?.length) {
      const names = filters.group_ids.map(
        (gid) => filterOptions.groups.find((g) => g.id === gid)?.name || `#${gid}`
      );
      parts.push(`Mesa de ayuda: ${names.join(', ')}`);
    }
    if (filters.technician_ids?.length) {
      const names = filters.technician_ids.map((tid) =>
        tid === 'unassigned'
          ? 'Sin asignar'
          : filterOptions.technicians.find((t) => t.id === tid)?.email || `#${tid}`
      );
      parts.push(`Técnico: ${names.join(', ')}`);
    }
    if (filters.date_from || filters.date_to) {
      parts.push(`Creación: ${filters.date_from || '…'} a ${filters.date_to || '…'}`);
    }
    if (filters.resolved_from || filters.resolved_to) {
      parts.push(`Resolución: ${filters.resolved_from || '…'} a ${filters.resolved_to || '…'}`);
    }
    return parts.length > 0 ? parts.join(' · ') : 'Sin filtros activos';
  }, [filters, filterOptions]);

  const exportCharts = async () => {
    if (!activeDashboard) return;
    const pdfRows: DashboardPdfRow[] = activeDashboard.layout
      .map((row) => ({
        columns: row.columns,
        charts: row.charts
          .filter((chart): chart is NonNullable<typeof chart> => Boolean(chart))
          .map((chart) => ({
            title: chart.title?.trim() || getMetricLabel(chart.metric),
            chartType: chart.chartType,
            data: chartResults[chart.id]?.data || []
          }))
      }))
      .filter((row) => row.charts.length > 0);

    setExporting(true);
    try {
      const name = await downloadDashboardPdf({
        title: activeDashboard.name,
        rows: pdfRows,
        subtitle: filterSummaryText,
        generatedBy: getEmail()
      });
      toast.success(`Archivo descargado: ${name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo exportar el PDF');
    } finally {
      setExporting(false);
    }
  };

  const stats = useMemo(
    () => [
      { label: 'Total', value: summary.total, color: dark ? '#E2E8F0' : '#1e3a5f' },
      { label: 'Abiertos', value: summary.open, color: dark ? '#93C5FD' : '#1E40AF' },
      { label: 'En proceso', value: summary.inProgress, color: dark ? '#A5B4FC' : '#3730A3' },
      { label: 'En espera', value: summary.onHold, color: dark ? '#CBD5E1' : '#475569' },
      { label: 'Resueltos', value: summary.resolved, color: dark ? '#6EE7B7' : '#047857' }
    ],
    [summary, dark]
  );

  const iconButtonOutlineSx = {
    border: '1px solid',
    borderColor: 'divider',
    borderRadius: 1.5,
    bgcolor: 'background.paper',
    width: 36,
    height: 36
  };

  return (
    <SupportShell
      title="Tablero"
      compactTitle
      matchList
      headerActionGrow
      headerAction={
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            width: '100%',
            minWidth: 0,
            minHeight: 40
          }}
        >
          {/* Botón de 3 rayas -> Tableros del usuario */}
          <Tooltip title="Tableros del usuario">
            <IconButton
              aria-label="Tableros del usuario"
              size="small"
              onClick={() => setDrawerOpen(true)}
              sx={iconButtonOutlineSx}
            >
              <MenuIcon fontSize="small" />
            </IconButton>
          </Tooltip>

          {/* Al lado, botón "+" -> Creador de dashboard */}
          <Tooltip title="Crear nuevo dashboard">
            <IconButton
              aria-label="Crear nuevo dashboard"
              size="small"
              color="primary"
              onClick={() => navigate('/dashboard/new')}
              sx={iconButtonOutlineSx}
            >
              <AddIcon fontSize="small" />
            </IconButton>
          </Tooltip>

          {activeDashboard && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0, ml: 0.5 }}>
              <Chip
                label={activeDashboard.name}
                size="small"
                variant="outlined"
                onClick={() => setDrawerOpen(true)}
                sx={{
                  maxWidth: { xs: 160, sm: 280 },
                  fontWeight: 600,
                  bgcolor: 'background.paper'
                }}
              />
              {!activeDashboard.is_predefined && (
                <Tooltip title="Editar este tablero">
                  <IconButton
                    size="small"
                    aria-label="Editar este tablero"
                    onClick={() => navigate(`/dashboard/${activeDashboard.id}/edit`)}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </Box>
          )}

          <Box sx={{ flex: 1 }} />

          {/* A la izquierda del botón exportar PDF, botón de filtro */}
          <Tooltip title="Filtrar datos del tablero">
            <IconButton
              aria-label="Filtrar"
              size="small"
              color={activeFiltersCount > 0 ? 'primary' : 'default'}
              onClick={(e) => openFilterPopover(e.currentTarget)}
              sx={{
                ...iconButtonOutlineSx,
                ...(activeFiltersCount > 0 && { borderColor: 'primary.main' })
              }}
            >
              <Badge badgeContent={activeFiltersCount} color="primary">
                <FilterListIcon fontSize="small" />
              </Badge>
            </IconButton>
          </Tooltip>

          {/* Exportar a PDF */}
          <Tooltip title="Exportar PDF">
            <span>
              <IconButton
                aria-label="Exportar PDF"
                color="primary"
                size="small"
                onClick={() => void exportCharts()}
                disabled={loadingData || exporting || allCharts.length === 0}
                sx={iconButtonOutlineSx}
              >
                {exporting ? <CircularProgress size={16} /> : <FileDownloadIcon fontSize="small" />}
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      }
    >
      {/* Resumen de filtros activos */}
      {activeFiltersCount > 0 && (
        <Box
          sx={{
            mb: 2,
            px: 1.75,
            py: 1,
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            flexWrap: 'wrap'
          }}
        >
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
            Filtros activos: {filterSummaryText}
          </Typography>
          <Button size="small" color="inherit" onClick={clearFilters} sx={{ py: 0.25 }}>
            Limpiar filtros
          </Button>
        </Box>
      )}

      {/* Tarjetas KPI */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {stats.map((stat) => (
          <Grid size={{ xs: 6, sm: 4, md: 2.4 }} key={stat.label}>
            <Card
              elevation={0}
              sx={{
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 2,
                bgcolor: 'background.paper',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)'
              }}
            >
              <CardContent sx={{ py: 2, px: 2.25 }}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ textTransform: 'uppercase', letterSpacing: 0.5 }}
                >
                  {stat.label}
                </Typography>
                <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5, color: stat.color }}>
                  {loadingData ? '—' : stat.value}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Filas de gráficos del tablero activo */}
      {loadingDashboards ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      ) : !activeDashboard || allCharts.length === 0 ? (
        <Paper
          elevation={0}
          sx={{
            p: 4,
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            textAlign: 'center'
          }}
        >
          <Typography variant="body1" sx={{ fontWeight: 600, mb: 0.75 }}>
            Este tablero aún no tiene gráficos configurados
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Creá un tablero nuevo o elegí uno de los tableros predefinidos desde el menú.
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/dashboard/new')}>
            Crear nuevo dashboard
          </Button>
        </Paper>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pb: 3 }}>
          {activeDashboard.layout.map((row) => {
            const rowCharts = row.charts.filter((c): c is NonNullable<typeof c> => Boolean(c));
            if (rowCharts.length === 0) return null;
            const isFullWidth = row.columns === 1 || rowCharts.length === 1;

            return (
              <Grid container spacing={2} key={row.id}>
                {rowCharts.map((chart) => (
                  <Grid size={isFullWidth ? { xs: 12 } : { xs: 12, md: 6 }} key={chart.id}>
                    <DashboardChartCard
                      chart={chart}
                      data={chartResults[chart.id]?.data || []}
                      note={chartResults[chart.id]?.note}
                      loading={loadingData}
                      height={isFullWidth ? 300 : 260}
                    />
                  </Grid>
                ))}
              </Grid>
            );
          })}
        </Box>
      )}

      {/* Ventana de Tableros del usuario */}
      <DashboardsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        predefined={predefined}
        custom={custom}
        activeId={activeDashboard?.id ?? null}
        onSelect={selectDashboard}
        onCreateNew={() => navigate('/dashboard/new')}
        onEdit={(dashboard) => navigate(`/dashboard/${dashboard.id}/edit`)}
        onDelete={(dashboard) => void handleDeleteDashboard(dashboard)}
      />

      {/* Popover de filtros del tablero */}
      <Popover
        open={Boolean(filterAnchor)}
        anchorEl={filterAnchor}
        onClose={closeFilterPopover}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              width: { xs: 'calc(100vw - 24px)', sm: 580 },
              maxWidth: 'calc(100vw - 24px)',
              p: 2.25,
              mt: 1,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider'
            }
          }
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            mb: 2
          }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            Filtros del tablero
          </Typography>
          <IconButton size="small" onClick={closeFilterPopover} aria-label="Cerrar filtros">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        <DashboardFiltersFields
          value={draftFilters}
          onChange={setDraftFilters}
          options={filterOptions}
          compact
        />

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            mt: 2.5,
            pt: 1.5,
            borderTop: '1px solid',
            borderColor: 'divider'
          }}
        >
          <Button size="small" color="inherit" onClick={clearFilters}>
            Limpiar todo
          </Button>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" color="inherit" onClick={closeFilterPopover}>
              Cancelar
            </Button>
            <Button size="small" variant="contained" onClick={applyFilters}>
              Aplicar filtros
            </Button>
          </Box>
        </Box>
      </Popover>
    </SupportShell>
  );
}
