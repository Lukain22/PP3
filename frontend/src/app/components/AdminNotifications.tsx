import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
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
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import { toast } from 'sonner';
import SupportShell from './SupportShell';
import { getToken } from '../../lib/auth';
import { apiFetch } from '../../lib/api';
import type { NotificationOptions, NotificationRule } from '../../types/domain';

const denseTableSx = {
  '& .MuiTableCell-root': {
    py: 0.5,
    px: 1,
    fontSize: '0.8125rem',
    lineHeight: 1.3
  },
  '& .MuiTableCell-head': {
    py: 0.625,
    fontSize: '0.75rem',
    fontWeight: 600,
    bgcolor: 'background.tableHeader'
  },
  '& .MuiChip-root': {
    height: 22,
    fontSize: '0.75rem'
  }
};

const SHORT_TARGET_LABELS: Record<string, string> = {
  requester: 'Solicitante',
  technician: 'Técnico',
  group_members: 'Grupo',
  watchers: 'Involucrados',
  admins: 'Admins'
};

function summarizeRecipients(rule: NotificationRule): string {
  const parts: string[] = [];
  for (const target of rule.recipients.targets || []) {
    parts.push(SHORT_TARGET_LABELS[target] || target);
  }
  if (rule.recipients.group_ids?.length) {
    parts.push(
      `${rule.recipients.group_ids.length} grupo${rule.recipients.group_ids.length === 1 ? '' : 's'}`
    );
  }
  if (rule.recipients.role_ids?.length) {
    parts.push(`${rule.recipients.role_ids.length} rol${rule.recipients.role_ids.length === 1 ? '' : 'es'}`);
  }
  if (rule.recipients.user_ids?.length) {
    parts.push(
      `${rule.recipients.user_ids.length} usuario${rule.recipients.user_ids.length === 1 ? '' : 's'}`
    );
  }
  return parts.join(', ') || '—';
}

export default function AdminNotifications() {
  const navigate = useNavigate();
  const [rules, setRules] = useState<NotificationRule[]>([]);
  const [options, setOptions] = useState<NotificationOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('');

  const apiCall = async (path: string, init: RequestInit = {}) => {
    const token = getToken();
    if (!token) {
      navigate('/');
      return null;
    }

    const response = await apiFetch(path, init);

    if (response.status === 401) {
      return null;
    }
    if (response.status === 403) {
      toast.error('No tenés permiso para esta acción');
      return { response, data: {} };
    }

    const data = await response.json().catch(() => ({}));
    return { response, data };
  };

  const loadRules = async () => {
    const result = await apiCall('/admin/notifications');
    if (result?.response.ok) {
      setRules(Array.isArray(result.data) ? result.data : []);
    } else if (result) {
      toast.error(result.data?.message || 'No se pudieron cargar las notificaciones');
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [rulesRes, optionsRes] = await Promise.all([
        apiCall('/admin/notifications'),
        apiCall('/admin/notifications/options')
      ]);
      if (cancelled) return;
      if (rulesRes?.response.ok) setRules(Array.isArray(rulesRes.data) ? rulesRes.data : []);
      if (optionsRes?.response.ok) setOptions(optionsRes.data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const eventLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const ev of options?.events || []) {
      map[ev.code] = ev.label;
    }
    return map;
  }, [options]);

  const toggleActive = async (rule: NotificationRule) => {
    setBusyId(rule.id);
    const result = await apiCall(`/admin/notifications/${rule.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !rule.is_active })
    });
    setBusyId(null);
    if (!result?.response.ok) {
      toast.error(result?.data?.message || 'No se pudo cambiar el estado');
      return;
    }
    toast.success(rule.is_active ? 'Notificación desactivada' : 'Notificación activada');
    await loadRules();
  };

  const duplicate = async (rule: NotificationRule) => {
    setBusyId(rule.id);
    const result = await apiCall(`/admin/notifications/${rule.id}/duplicate`, { method: 'POST' });
    setBusyId(null);
    if (!result?.response.ok) {
      toast.error(result?.data?.message || 'No se pudo duplicar');
      return;
    }
    toast.success('Notificación duplicada');
    navigate(`/admin/notifications/${result.data.id}`);
  };

  const remove = async (rule: NotificationRule) => {
    if (rule.is_system) return;
    if (!window.confirm(`¿Eliminar la notificación "${rule.name}"?`)) return;
    setBusyId(rule.id);
    const result = await apiCall(`/admin/notifications/${rule.id}`, { method: 'DELETE' });
    setBusyId(null);
    if (!result?.response.ok) {
      toast.error(result?.data?.message || 'No se pudo eliminar');
      return;
    }
    toast.success('Notificación eliminada');
    await loadRules();
  };

  const visibleRules = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rules.filter((rule) => {
      if (eventFilter && rule.event_type !== eventFilter) return false;
      if (!query) return true;
      const status = rule.is_active ? 'activo activa' : 'inactivo inactiva';
      const system = rule.is_system ? 'sistema' : 'personalizada';
      const channels = [rule.channel_in_app ? 'app campanita' : '', rule.channel_email ? 'email correo' : '']
        .filter(Boolean)
        .join(' ');
      return [
        rule.name,
        rule.description || '',
        rule.title_template,
        rule.message_template,
        eventLabelMap[rule.event_type] || rule.event_type,
        summarizeRecipients(rule),
        status,
        system,
        channels
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [rules, search, eventFilter, eventLabelMap]);

  return (
    <SupportShell
      compact
      title="Notificaciones"
      backTo="/admin"
      headerActionInline
      headerActionGrow
      headerAction={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', width: '100%' }}>
          <TextField
            size="small"
            placeholder="Buscar por nombre, evento o mensaje..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ width: { xs: '100%', sm: 290 }, '& .MuiInputBase-root': { height: 30 } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              )
            }}
          />
          <TextField
            select
            size="small"
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            sx={{ width: { xs: '100%', sm: 210 }, '& .MuiInputBase-root': { height: 30 } }}
            SelectProps={{ displayEmpty: true }}
          >
            <MenuItem value="">Todos los eventos</MenuItem>
            {(options?.events || []).map((ev) => (
              <MenuItem key={ev.code} value={ev.code}>
                {ev.label}
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="contained"
            size="small"
            startIcon={<AddIcon />}
            onClick={() => navigate('/admin/notifications/new')}
            sx={{ height: 30, ml: 'auto' }}
          >
            Nueva notificación
          </Button>
        </Box>
      }
    >
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Paper
            elevation={0}
            sx={{
              flex: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2,
              overflow: 'hidden'
            }}
          >
            <TableContainer sx={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
              <Table stickyHeader size="small" sx={denseTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>Nombre</TableCell>
                    <TableCell sx={{ width: 200 }}>Evento</TableCell>
                    <TableCell sx={{ width: 200 }}>Destinatarios</TableCell>
                    <TableCell sx={{ width: 140 }}>Canales</TableCell>
                    <TableCell sx={{ width: 110 }}>Estado</TableCell>
                    <TableCell sx={{ width: 130 }} align="right">
                      Acciones
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibleRules.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} sx={{ py: 4, textAlign: 'center' }}>
                        <Typography color="text.secondary">
                          {search.trim() || eventFilter
                            ? 'Sin resultados para ese filtro.'
                            : 'No hay notificaciones configuradas.'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    visibleRules.map((rule) => {
                      const recipientSummary = summarizeRecipients(rule);
                      const eventLabel = eventLabelMap[rule.event_type] || rule.event_type;
                      return (
                        <TableRow
                          key={rule.id}
                          hover
                          sx={{
                            opacity: rule.is_active ? 1 : 0.65,
                            '&:last-child td': { border: 0 }
                          }}
                        >
                          <TableCell sx={{ maxWidth: 320 }}>
                            <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                              <Typography
                                variant="body2"
                                noWrap
                                title={rule.name}
                                onClick={() => navigate(`/admin/notifications/${rule.id}`)}
                                sx={{
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  '&:hover': { textDecoration: 'underline' }
                                }}
                              >
                                {rule.name}
                              </Typography>
                              {rule.is_system && <Chip label="Sistema" size="small" variant="outlined" />}
                            </Stack>
                            {rule.description && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                noWrap
                                title={rule.description}
                                sx={{ display: 'block' }}
                              >
                                {rule.description}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Chip label={eventLabel} size="small" variant="outlined" color="primary" />
                          </TableCell>
                          <TableCell sx={{ maxWidth: 220 }}>
                            <Typography variant="body2" color="text.secondary" noWrap title={recipientSummary}>
                              {recipientSummary}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={0.5} alignItems="center">
                              {rule.channel_in_app && (
                                <Chip
                                  icon={<NotificationsActiveOutlinedIcon sx={{ fontSize: 14 }} />}
                                  label="App"
                                  size="small"
                                  variant="outlined"
                                />
                              )}
                              {rule.channel_email && (
                                <Chip
                                  icon={<MailOutlineIcon sx={{ fontSize: 14 }} />}
                                  label="Email"
                                  size="small"
                                  color="info"
                                  variant="outlined"
                                />
                              )}
                            </Stack>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={rule.is_active ? 'Activa' : 'Inactiva'}
                              color={rule.is_active ? 'success' : 'default'}
                              size="small"
                              variant={rule.is_active ? 'filled' : 'outlined'}
                              onClick={() => toggleActive(rule)}
                              disabled={busyId === rule.id}
                            />
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Tooltip title="Editar">
                              <IconButton
                                size="small"
                                onClick={() => navigate(`/admin/notifications/${rule.id}`)}
                              >
                                <EditOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Duplicar">
                              <IconButton
                                size="small"
                                disabled={busyId === rule.id}
                                onClick={() => duplicate(rule)}
                              >
                                <ContentCopyIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip
                              title={
                                rule.is_system
                                  ? 'Las notificaciones del sistema no se eliminan; podés desactivarlas'
                                  : 'Eliminar'
                              }
                            >
                              <span>
                                <IconButton
                                  size="small"
                                  color="error"
                                  disabled={rule.is_system || busyId === rule.id}
                                  onClick={() => remove(rule)}
                                >
                                  <DeleteOutlineIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <Box
              sx={{
                flexShrink: 0,
                px: 1.5,
                py: 0.5,
                borderTop: '1px solid',
                borderColor: 'divider',
                bgcolor: 'action.hover'
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {(search.trim() || eventFilter) && visibleRules.length !== rules.length
                  ? `${visibleRules.length} de ${rules.length} notificaciones`
                  : `${rules.length} notificaci${rules.length === 1 ? 'ón' : 'ones'}`}
              </Typography>
            </Box>
          </Paper>
        )}
      </Box>
    </SupportShell>
  );
}
