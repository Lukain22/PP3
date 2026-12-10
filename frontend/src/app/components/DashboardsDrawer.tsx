import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  InputAdornment,
  Paper,
  TextField,
  Tooltip,
  Typography
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import AutoAwesomeMosaicOutlinedIcon from '@mui/icons-material/AutoAwesomeMosaicOutlined';
import { collectRowCharts, type DashboardRecord } from '../../lib/dashboards';

interface DashboardsDrawerProps {
  open: boolean;
  onClose: () => void;
  predefined: DashboardRecord[];
  custom: DashboardRecord[];
  activeId: string | number | null;
  onSelect: (dashboard: DashboardRecord) => void;
  onCreateNew: () => void;
  onEdit: (dashboard: DashboardRecord) => void;
  onDelete: (dashboard: DashboardRecord) => void;
}

export default function DashboardsDrawer({
  open,
  onClose,
  predefined,
  custom,
  activeId,
  onSelect,
  onCreateNew,
  onEdit,
  onDelete
}: DashboardsDrawerProps) {
  const [search, setSearch] = useState('');

  const query = search.trim().toLowerCase();

  const filteredPredefined = useMemo(
    () =>
      predefined.filter(
        (d) =>
          !query ||
          d.name.toLowerCase().includes(query) ||
          (d.description || '').toLowerCase().includes(query)
      ),
    [predefined, query]
  );

  const filteredCustom = useMemo(
    () => custom.filter((d) => !query || d.name.toLowerCase().includes(query)),
    [custom, query]
  );

  const renderCard = (dashboard: DashboardRecord) => {
    const isActive = String(dashboard.id) === String(activeId);
    const chartCount = collectRowCharts(dashboard.layout).length;

    return (
      <Paper
        key={String(dashboard.id)}
        variant="outlined"
        onClick={() => {
          onSelect(dashboard);
          onClose();
        }}
        sx={{
          p: 1.5,
          borderRadius: 2,
          cursor: 'pointer',
          borderWidth: isActive ? 2 : 1,
          borderColor: isActive ? 'primary.main' : 'divider',
          bgcolor: isActive ? 'action.selected' : 'background.paper',
          transition: 'border-color 0.15s ease, background-color 0.15s ease',
          '&:hover': {
            borderColor: 'primary.main',
            bgcolor: isActive ? 'action.selected' : 'action.hover'
          }
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minWidth: 0 }}>
            <Box sx={{ color: isActive ? 'primary.main' : 'text.secondary', mt: 0.15, display: 'flex' }}>
              {dashboard.is_predefined ? (
                <AutoAwesomeMosaicOutlinedIcon fontSize="small" />
              ) : (
                <DashboardOutlinedIcon fontSize="small" />
              )}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap title={dashboard.name}>
                {dashboard.name}
              </Typography>
              {dashboard.description && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', mt: 0.25, lineHeight: 1.3 }}
                >
                  {dashboard.description}
                </Typography>
              )}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.75 }}>
                <Chip
                  size="small"
                  label={`${chartCount} ${chartCount === 1 ? 'gráfico' : 'gráficos'}`}
                  variant="outlined"
                  sx={{ height: 20, fontSize: '0.7rem' }}
                />
                {isActive && (
                  <Chip
                    size="small"
                    label="Activo"
                    color="primary"
                    sx={{ height: 20, fontSize: '0.7rem' }}
                  />
                )}
              </Box>
            </Box>
          </Box>

          {!dashboard.is_predefined && (
            <Box
              sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <Tooltip title="Editar tablero">
                <IconButton
                  size="small"
                  aria-label="Editar tablero"
                  onClick={() => {
                    onClose();
                    onEdit(dashboard);
                  }}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Eliminar tablero">
                <IconButton
                  size="small"
                  color="error"
                  aria-label="Eliminar tablero"
                  onClick={() => onDelete(dashboard)}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          )}
        </Box>
      </Paper>
    );
  };

  return (
    <Drawer
      anchor="left"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: '100%', sm: 360 },
          maxWidth: '100vw',
          display: 'flex',
          flexDirection: 'column'
        }
      }}
    >
      <Box
        sx={{
          px: 2.25,
          py: 1.75,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid',
          borderColor: 'divider'
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          Tableros del usuario
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="Cerrar">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ p: 2, pb: 1.5 }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Buscar tablero..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              )
            }
          }}
        />
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', px: 2, pb: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, display: 'block', mb: 1 }}
          >
            Predefinidos
          </Typography>
          {filteredPredefined.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              Sin coincidencias
            </Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {filteredPredefined.map(renderCard)}
            </Box>
          )}
        </Box>

        <Divider />

        <Box>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, display: 'block', mb: 1 }}
          >
            Mis tableros ({filteredCustom.length})
          </Typography>
          {filteredCustom.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {custom.length === 0
                ? 'Todavía no creaste tableros personalizados.'
                : 'Ningún tablero coincide con tu búsqueda.'}
            </Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {filteredCustom.map(renderCard)}
            </Box>
          )}
        </Box>
      </Box>

      <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider' }}>
        <Button
          fullWidth
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => {
            onClose();
            onCreateNew();
          }}
        >
          Crear nuevo tablero
        </Button>
      </Box>
    </Drawer>
  );
}
