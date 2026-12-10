import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Box,
  Button,
  CircularProgress,
  Grid,
  IconButton,
  Paper,
  TextField,
  Tooltip,
  Typography
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SaveIcon from '@mui/icons-material/Save';
import ViewStreamOutlinedIcon from '@mui/icons-material/ViewStreamOutlined';
import ViewColumnOutlinedIcon from '@mui/icons-material/ViewColumnOutlined';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import { toast } from 'sonner';
import SupportShell from './SupportShell';
import DashboardFiltersFields from './DashboardFiltersFields';
import DashboardChartCard from './DashboardChartCard';
import ChartConfigDialog from './ChartConfigDialog';
import {
  collectRowCharts,
  countActiveFilters,
  createDashboard,
  emptyDashboardFilters,
  fetchDashboardById,
  fetchDashboardFilterOptions,
  makeId,
  queryDashboardData,
  updateDashboard,
  type DashboardChartConfig,
  type DashboardChartResult,
  type DashboardFilterOptions,
  type DashboardFilters,
  type DashboardRow
} from '../../lib/dashboards';

function createEmptyRow(columns: 1 | 2 = 1): DashboardRow {
  return {
    id: makeId('row'),
    columns,
    charts: columns === 2 ? [null, null] : [null]
  };
}

interface EditingSlot {
  rowId: string;
  slotIndex: number;
  promoteToTwoColumns?: boolean;
  initial: DashboardChartConfig | null;
}

export default function DashboardBuilder() {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const isEditing = Boolean(id);

  const [name, setName] = useState('');
  const [filters, setFilters] = useState<DashboardFilters>(emptyDashboardFilters);
  const [rows, setRows] = useState<DashboardRow[]>(() => [createEmptyRow(1)]);
  const [filterOptions, setFilterOptions] = useState<DashboardFilterOptions>({
    groups: [],
    technicians: []
  });

  const [loadingInitial, setLoadingInitial] = useState(isEditing);
  const [saving, setSaving] = useState(false);

  const [editingSlot, setEditingSlot] = useState<EditingSlot | null>(null);
  const [previewCharts, setPreviewCharts] = useState<Record<string, DashboardChartResult>>({});
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    fetchDashboardFilterOptions()
      .then(setFilterOptions)
      .catch(() => setFilterOptions({ groups: [], technicians: [] }));
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoadingInitial(true);

    fetchDashboardById(id)
      .then((dashboard) => {
        if (cancelled) return;
        setName(dashboard.name);
        setFilters(dashboard.filters || {});
        setRows(
          dashboard.layout.length > 0
            ? dashboard.layout.map((row) => ({
                ...row,
                charts:
                  row.columns === 2
                    ? [row.charts[0] || null, row.charts[1] || null]
                    : [row.charts[0] || null]
              }))
            : [createEmptyRow(1)]
        );
      })
      .catch((error) => {
        toast.error(error instanceof Error ? error.message : 'No se pudo cargar el tablero');
        navigate('/dashboard');
      })
      .finally(() => {
        if (!cancelled) setLoadingInitial(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, navigate]);

  const allCharts = useMemo(() => collectRowCharts(rows), [rows]);
  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);
  const chartsKey = useMemo(
    () => JSON.stringify(allCharts.map((c) => ({ id: c.id, metric: c.metric }))),
    [allCharts]
  );

  useEffect(() => {
    if (allCharts.length === 0) {
      setPreviewCharts({});
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);

    queryDashboardData({
      filters,
      charts: allCharts.map((c) => ({ id: c.id, metric: c.metric, chartType: c.chartType }))
    })
      .then((res) => {
        if (!cancelled) setPreviewCharts(res.charts || {});
      })
      .catch(() => {
        if (!cancelled) setPreviewCharts({});
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey, chartsKey]);

  const insertRowAt = (index: number) => {
    setRows((prev) => {
      const next = [...prev];
      next.splice(index, 0, createEmptyRow(1));
      return next;
    });
  };

  const deleteRow = (rowId: string) => {
    setRows((prev) => prev.filter((row) => row.id !== rowId));
  };

  const setRowColumns = (rowId: string, columns: 1 | 2) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId || row.columns === columns) return row;
        if (columns === 2) {
          return {
            ...row,
            columns: 2,
            charts: [row.charts[0] || null, row.charts[1] || null]
          };
        }
        const firstChart = row.charts.find(Boolean) || null;
        return {
          ...row,
          columns: 1,
          charts: [firstChart]
        };
      })
    );
  };

  const openAddChartForRow = (row: DashboardRow) => {
    const emptyIdx = row.charts.findIndex((c) => !c);
    if (emptyIdx !== -1) {
      setEditingSlot({ rowId: row.id, slotIndex: emptyIdx, initial: null });
      return;
    }
    if (row.columns === 1) {
      setEditingSlot({
        rowId: row.id,
        slotIndex: 1,
        promoteToTwoColumns: true,
        initial: null
      });
    }
  };

  const openConfigureChart = (rowId: string, slotIndex: number, chart: DashboardChartConfig) => {
    setEditingSlot({ rowId, slotIndex, initial: chart });
  };

  const deleteChartFromRow = (rowId: string, slotIndex: number) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const nextCharts = [...row.charts];
        nextCharts[slotIndex] = null;
        return { ...row, charts: nextCharts };
      })
    );
  };

  const handleSaveChartConfig = (chart: DashboardChartConfig) => {
    if (!editingSlot) return;
    const { rowId, slotIndex, promoteToTwoColumns } = editingSlot;
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const nextColumns: 1 | 2 = promoteToTwoColumns ? 2 : row.columns;
        const nextCharts: Array<DashboardChartConfig | null> =
          nextColumns === 2 ? [row.charts[0] || null, row.charts[1] || null] : [row.charts[0] || null];
        nextCharts[slotIndex] = chart;
        return {
          ...row,
          columns: nextColumns,
          charts: nextCharts
        };
      })
    );
    setEditingSlot(null);
  };

  const handleSaveDashboard = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error('Ingresá un nombre para el tablero');
      return;
    }

    const nonEmptyRows = rows.filter((row) => row.charts.some(Boolean));
    if (nonEmptyRows.length === 0) {
      toast.error('Agregá al menos un gráfico antes de guardar');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        filters,
        layout: nonEmptyRows
      };
      const saved =
        isEditing && id
          ? await updateDashboard(id, payload)
          : await createDashboard(payload);
      toast.success(isEditing ? 'Tablero actualizado' : 'Tablero creado');
      navigate(`/dashboard?id=${saved.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el tablero');
    } finally {
      setSaving(false);
    }
  };

  const activeFiltersCount = countActiveFilters(filters);

  return (
    <SupportShell
      title={isEditing ? 'Editar tablero' : 'Creador de dashboard'}
      compactTitle
      matchList
      backTo="/dashboard"
      headerAction={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Button variant="outlined" color="inherit" size="small" onClick={() => navigate('/dashboard')}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            size="small"
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
            onClick={() => void handleSaveDashboard()}
            disabled={saving || loadingInitial}
          >
            Guardar tablero
          </Button>
        </Box>
      }
    >
      {loadingInitial ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pb: 4 }}>
          {/* Nombre del dashboard */}
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper'
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>
              Información del tablero
            </Typography>
            <TextField
              fullWidth
              size="small"
              label="Nombre del dashboard"
              placeholder="Ej. Seguimiento semanal de soporte"
              value={name}
              onChange={(e) => setName(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 120 } }}
              required
            />
          </Paper>

          {/* Filtros */}
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper'
            }}
          >
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                mb: 2
              }}
            >
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  Filtros
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Definí los filtros iniciales que aplicará este dashboard (opcionales).
                </Typography>
              </Box>
              {activeFiltersCount > 0 && (
                <Button
                  size="small"
                  color="inherit"
                  startIcon={<FilterAltOffIcon fontSize="small" />}
                  onClick={() => setFilters(emptyDashboardFilters())}
                >
                  Limpiar filtros ({activeFiltersCount})
                </Button>
              )}
            </Box>

            <DashboardFiltersFields
              value={filters}
              onChange={setFilters}
              options={filterOptions}
            />
          </Paper>

          {/* Bloques de gráficos */}
          <Box>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                mb: 1
              }}
            >
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                Gráficos y distribución
              </Typography>
            </Box>

            {rows.length === 0 ? (
              <Paper
                elevation={0}
                sx={{
                  p: 4,
                  mt: 2,
                  borderRadius: 2,
                  border: '2px dashed',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  textAlign: 'center'
                }}
              >
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  No hay bloques de gráficos en este tablero.
                </Typography>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={() => insertRowAt(0)}
                >
                  Agregar fila de gráficos
                </Button>
              </Paper>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', mt: 2.5 }}>
                {/* Botón redondo "+" arriba del primer bloque */}
                <Box sx={{ display: 'flex', justifyContent: 'center', position: 'relative', mb: -2, zIndex: 2 }}>
                  <Tooltip title="Agregar fila arriba">
                    <IconButton
                      size="small"
                      aria-label="Agregar fila arriba"
                      onClick={() => insertRowAt(0)}
                      sx={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        bgcolor: 'background.paper',
                        color: 'primary.main',
                        border: '1px solid',
                        borderColor: 'primary.main',
                        boxShadow: 1,
                        '&:hover': {
                          bgcolor: 'primary.main',
                          color: '#fff'
                        }
                      }}
                    >
                      <AddIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>

                {rows.map((row, rowIndex) => {
                  const filledCount = row.charts.filter(Boolean).length;
                  const canAddChart = filledCount < 2;
                  const isLastRow = rowIndex === rows.length - 1;

                  return (
                    <Box key={row.id}>
                      {/* Contenedor del bloque de gráficos */}
                      <Paper
                        elevation={0}
                        sx={{
                          p: 2.25,
                          pt: 2.75,
                          pb: 2.75,
                          borderRadius: 2,
                          border: '1px dashed',
                          borderColor: 'divider',
                          bgcolor: 'background.paper'
                        }}
                      >
                        {/* Cabecera del bloque */}
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 1.5,
                            mb: 2
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                              Fila {rowIndex + 1}
                            </Typography>
                            <Tooltip
                              title={
                                row.columns === 1
                                  ? 'Dividir fila en 2 gráficos (mitad y mitad)'
                                  : 'Cambiar fila a 1 gráfico (ancho completo)'
                              }
                            >
                              <IconButton
                                size="small"
                                aria-label="Cambiar distribución de gráficos"
                                onClick={() => setRowColumns(row.id, row.columns === 1 ? 2 : 1)}
                                sx={{
                                  border: '1px solid',
                                  borderColor: 'divider',
                                  borderRadius: 1.5,
                                  width: 32,
                                  height: 32
                                }}
                              >
                                {row.columns === 1 ? (
                                  <ViewColumnOutlinedIcon fontSize="small" />
                                ) : (
                                  <ViewStreamOutlinedIcon fontSize="small" />
                                )}
                              </IconButton>
                            </Tooltip>
                          </Box>

                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Tooltip
                              title={
                                canAddChart
                                  ? 'Agregar un gráfico en esta fila'
                                  : 'Esta fila ya tiene el máximo de 2 gráficos'
                              }
                            >
                              <span>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<AddIcon />}
                                  onClick={() => openAddChartForRow(row)}
                                  disabled={!canAddChart}
                                >
                                  Agregar gráfico
                                </Button>
                              </span>
                            </Tooltip>
                            <Tooltip title="Eliminar bloque">
                              <IconButton
                                size="small"
                                color="error"
                                aria-label="Eliminar bloque"
                                onClick={() => deleteRow(row.id)}
                                sx={{
                                  border: '1px solid',
                                  borderColor: 'error.main',
                                  borderRadius: 1.5,
                                  width: 32,
                                  height: 32
                                }}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </Box>

                        {/* Grilla interna de 1 o 2 slots */}
                        <Grid container spacing={2}>
                          {Array.from({ length: row.columns }).map((_, slotIndex) => {
                            const chart = row.charts[slotIndex] || null;
                            const slotSize = row.columns === 1 ? { xs: 12 } : { xs: 12, md: 6 };

                            return (
                              <Grid size={slotSize} key={`${row.id}-slot-${slotIndex}`}>
                                {chart ? (
                                  <DashboardChartCard
                                    chart={chart}
                                    data={previewCharts[chart.id]?.data || []}
                                    note={previewCharts[chart.id]?.note}
                                    loading={previewLoading && !previewCharts[chart.id]}
                                    height={240}
                                    editable
                                    onConfigure={() => openConfigureChart(row.id, slotIndex, chart)}
                                    onDelete={() => deleteChartFromRow(row.id, slotIndex)}
                                  />
                                ) : (
                                  <Box
                                    sx={{
                                      height: 292,
                                      borderRadius: 2,
                                      border: '1px dashed',
                                      borderColor: 'divider',
                                      bgcolor: 'action.hover',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: 1.25,
                                      p: 2,
                                      textAlign: 'center'
                                    }}
                                  >
                                    <Typography variant="body2" color="text.secondary">
                                      Espacio disponible ({row.columns === 1 ? 'ancho completo' : 'mitad de fila'})
                                    </Typography>
                                    <Button
                                      size="small"
                                      variant="contained"
                                      startIcon={<AddIcon />}
                                      onClick={() =>
                                        setEditingSlot({
                                          rowId: row.id,
                                          slotIndex,
                                          initial: null
                                        })
                                      }
                                    >
                                      Agregar gráfico
                                    </Button>
                                  </Box>
                                )}
                              </Grid>
                            );
                          })}
                        </Grid>
                      </Paper>

                      {/* Un único botón redondo "+" entre filas consecutivas o debajo de la última fila */}
                      <Box
                        sx={{
                          display: 'flex',
                          justifyContent: 'center',
                          position: 'relative',
                          zIndex: 2,
                          ...(isLastRow ? { mt: -2 } : { my: 1 })
                        }}
                      >
                        <Tooltip title={isLastRow ? 'Agregar fila abajo' : 'Insertar fila aquí'}>
                          <IconButton
                            size="small"
                            aria-label={isLastRow ? 'Agregar fila abajo' : 'Insertar fila aquí'}
                            onClick={() => insertRowAt(rowIndex + 1)}
                            sx={{
                              width: 32,
                              height: 32,
                              borderRadius: '50%',
                              bgcolor: 'background.paper',
                              color: 'primary.main',
                              border: '1px solid',
                              borderColor: 'primary.main',
                              boxShadow: 1,
                              '&:hover': {
                                bgcolor: 'primary.main',
                                color: '#fff'
                              }
                            }}
                          >
                            <AddIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}
          </Box>
        </Box>
      )}

      <ChartConfigDialog
        open={Boolean(editingSlot)}
        initial={editingSlot?.initial}
        onClose={() => setEditingSlot(null)}
        onSave={handleSaveChartConfig}
      />
    </SupportShell>
  );
}
