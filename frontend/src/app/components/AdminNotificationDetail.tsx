import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  MenuItem,
  OutlinedInput,
  Paper,
  Select,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import RestoreIcon from '@mui/icons-material/Restore';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import { toast } from 'sonner';
import SupportShell from './SupportShell';
import { getToken } from '../../lib/auth';
import { apiFetch } from '../../lib/api';
import type { NotificationOptions, NotificationRule } from '../../types/domain';

const TICKET_TYPE_OPTIONS = [
  { code: 'incident', label: 'Incidente' },
  { code: 'requirement', label: 'Requerimiento' }
];

const PRIORITY_OPTIONS = [
  { code: 'high', label: 'Alta' },
  { code: 'medium', label: 'Media' },
  { code: 'low', label: 'Baja' }
];

const STATUS_OPTIONS = [
  { code: 'open', label: 'Abierto' },
  { code: 'in-progress', label: 'En proceso' },
  { code: 'on-hold', label: 'En espera' },
  { code: 'resolved', label: 'Resuelto' }
];

function renderPreview(template: string, variables: { key: string; sample: string }[]): string {
  const sampleMap: Record<string, string> = {};
  for (const item of variables) {
    sampleMap[item.key] = item.sample;
  }
  return String(template || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, key) => {
    const lower = String(key).toLowerCase();
    return Object.prototype.hasOwnProperty.call(sampleMap, lower) ? sampleMap[lower] : match;
  });
}

export default function AdminNotificationDetail() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [options, setOptions] = useState<NotificationOptions | null>(null);

  const [isSystem, setIsSystem] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState('ticket_created');
  const [titleTemplate, setTitleTemplate] = useState('');
  const [messageTemplate, setMessageTemplate] = useState('');

  const [targets, setTargets] = useState<string[]>(['watchers']);
  const [recipientGroupIds, setRecipientGroupIds] = useState<number[]>([]);
  const [recipientRoleIds, setRecipientRoleIds] = useState<number[]>([]);
  const [recipientUserIds, setRecipientUserIds] = useState<number[]>([]);

  const [condTicketTypes, setCondTicketTypes] = useState<string[]>([]);
  const [condPriorities, setCondPriorities] = useState<string[]>([]);
  const [condStatuses, setCondStatuses] = useState<string[]>([]);
  const [condGroupIds, setCondGroupIds] = useState<number[]>([]);

  const [channelInApp, setChannelInApp] = useState(true);
  const [channelEmail, setChannelEmail] = useState(false);
  const [allowSelf, setAllowSelf] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const activeFieldRef = useRef<'title' | 'message'>('message');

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
    const data = await response.json().catch(() => ({}));
    return { response, data };
  };

  const applyRuleToForm = (rule: NotificationRule) => {
    setIsSystem(Boolean(rule.is_system));
    setName(rule.name || '');
    setDescription(rule.description || '');
    setEventType(rule.event_type || 'ticket_created');
    setTitleTemplate(rule.title_template || '');
    setMessageTemplate(rule.message_template || '');
    setTargets(rule.recipients?.targets || []);
    setRecipientGroupIds(rule.recipients?.group_ids || []);
    setRecipientRoleIds(rule.recipients?.role_ids || []);
    setRecipientUserIds(rule.recipients?.user_ids || []);
    setCondTicketTypes(rule.conditions?.ticket_types || []);
    setCondPriorities(rule.conditions?.priorities || []);
    setCondStatuses(rule.conditions?.statuses || []);
    setCondGroupIds(rule.conditions?.group_ids || []);
    setChannelInApp(rule.channel_in_app !== false);
    setChannelEmail(Boolean(rule.channel_email));
    setAllowSelf(Boolean(rule.allow_self));
    setIsActive(rule.is_active !== false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const optionsRes = await apiCall('/admin/notifications/options');
      if (cancelled) return;
      if (!optionsRes?.response.ok) {
        toast.error(optionsRes?.data?.message || 'No se pudieron cargar las opciones');
        setLoading(false);
        return;
      }
      setOptions(optionsRes.data);

      if (!isNew) {
        const ruleRes = await apiCall(`/admin/notifications/${id}`);
        if (cancelled) return;
        if (!ruleRes?.response.ok) {
          toast.error(ruleRes?.data?.message || 'Notificación no encontrada');
          navigate('/admin/notifications');
          return;
        }
        applyRuleToForm(ruleRes.data as NotificationRule);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [id, isNew]);

  const selectedEvent = useMemo(
    () => (options?.events || []).find((ev) => ev.code === eventType) || null,
    [options, eventType]
  );

  const previewTitle = useMemo(
    () => renderPreview(titleTemplate, options?.variables || []),
    [titleTemplate, options]
  );

  const previewMessage = useMemo(
    () => renderPreview(messageTemplate, options?.variables || []),
    [messageTemplate, options]
  );

  const toggleInList = <T,>(list: T[], value: T, setter: (next: T[]) => void) => {
    setter(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  };

  const insertVariable = (token: string) => {
    if (activeFieldRef.current === 'title') {
      setTitleTemplate((prev) => (prev ? `${prev} ${token}` : token));
    } else {
      setMessageTemplate((prev) => (prev ? `${prev} ${token}` : token));
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('El nombre es requerido');
      return;
    }
    if (!titleTemplate.trim()) {
      toast.error('El título de la notificación es requerido');
      return;
    }
    if (!messageTemplate.trim()) {
      toast.error('El mensaje de la notificación es requerido');
      return;
    }
    if (
      targets.length === 0 &&
      recipientGroupIds.length === 0 &&
      recipientRoleIds.length === 0 &&
      recipientUserIds.length === 0
    ) {
      toast.error('Seleccioná al menos un destinatario');
      return;
    }
    if (!channelInApp && !channelEmail) {
      toast.error('Activá al menos un canal de envío');
      return;
    }

    setSaving(true);
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      event_type: eventType,
      title_template: titleTemplate.trim(),
      message_template: messageTemplate.trim(),
      recipients: {
        targets,
        group_ids: recipientGroupIds,
        role_ids: recipientRoleIds,
        user_ids: recipientUserIds
      },
      conditions: {
        ticket_types: condTicketTypes,
        priorities: condPriorities,
        statuses: condStatuses,
        group_ids: condGroupIds
      },
      channel_in_app: channelInApp,
      channel_email: channelEmail,
      allow_self: allowSelf,
      is_active: isActive
    };

    const result = await apiCall(isNew ? '/admin/notifications' : `/admin/notifications/${id}`, {
      method: isNew ? 'POST' : 'PATCH',
      body: JSON.stringify(payload)
    });
    setSaving(false);

    if (!result?.response.ok) {
      toast.error(result?.data?.message || 'No se pudo guardar la notificación');
      return;
    }

    toast.success(isNew ? 'Notificación creada' : 'Notificación actualizada');
    navigate('/admin/notifications');
  };

  const handleResetSystem = async () => {
    if (!isSystem || isNew) return;
    if (
      !window.confirm(
        '¿Restaurar esta notificación del sistema a su configuración original? Se perderán las ediciones actuales.'
      )
    ) {
      return;
    }
    setResetting(true);
    const result = await apiCall(`/admin/notifications/${id}/reset`, { method: 'POST' });
    setResetting(false);
    if (!result?.response.ok) {
      toast.error(result?.data?.message || 'No se pudo restaurar la notificación');
      return;
    }
    applyRuleToForm(result.data as NotificationRule);
    toast.success('Notificación restaurada a valores predeterminados');
  };

  if (loading) {
    return (
      <SupportShell title="Notificación" backTo="/admin/notifications">
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      </SupportShell>
    );
  }

  const groupNameById = new Map((options?.groups || []).map((g) => [g.id, g.name]));
  const roleNameById = new Map((options?.roles || []).map((r) => [r.id, r.name]));
  const userEmailById = new Map((options?.users || []).map((u) => [u.id, u.email]));

  return (
    <SupportShell
      title={isNew ? 'Nueva notificación' : name || 'Editar notificación'}
      subtitle="Definí cuándo se dispara el aviso, el texto que ven los usuarios, a quién llega y por qué canal."
      backTo="/admin/notifications"
      breadcrumbs={[
        { label: 'Administración', to: '/admin' },
        { label: 'Notificaciones', to: '/admin/notifications' },
        { label: isNew ? 'Nueva' : 'Editar' }
      ]}
    >
      <Stack spacing={2.5} sx={{ pb: 3 }}>
        {/* General */}
        <Paper
          elevation={0}
          sx={{ p: { xs: 2, md: 3 }, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 600 }}>
                General
              </Typography>
              {isSystem && <Chip label="Sistema" size="small" variant="outlined" />}
            </Stack>
            <FormControlLabel
              control={<Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />}
              label={isActive ? 'Activa' : 'Inactiva'}
            />
          </Stack>
          <Stack spacing={2}>
            <TextField
              label="Nombre"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Alerta de incidente de prioridad alta"
              required
              fullWidth
            />
            <TextField
              label="Descripción"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción interna para identificar el propósito de esta regla"
              fullWidth
              multiline
              minRows={2}
            />
            <TextField
              select
              label="Evento disparador"
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              helperText={selectedEvent?.description || ''}
              fullWidth
            >
              {(options?.events || []).map((ev) => (
                <MenuItem key={ev.code} value={ev.code}>
                  {ev.label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </Paper>

        {/* Contenido */}
        <Paper
          elevation={0}
          sx={{ p: { xs: 2, md: 3 }, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
        >
          <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 600 }}>
            Contenido del mensaje
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.5 }}>
            Hacé clic en una variable para insertarla en el último campo seleccionado (título o mensaje).
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2 }}>
            {(options?.variables || []).map((v) => (
              <Tooltip key={v.key} title={`${v.label} (ej: ${v.sample})`}>
                <Chip
                  label={v.token}
                  size="small"
                  variant="outlined"
                  onClick={() => insertVariable(v.token)}
                  sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}
                />
              </Tooltip>
            ))}
          </Box>
          <Stack spacing={2}>
            <TextField
              label="Título de la notificación"
              value={titleTemplate}
              onFocus={() => {
                activeFieldRef.current = 'title';
              }}
              onChange={(e) => setTitleTemplate(e.target.value)}
              placeholder='Ej: Nuevo ticket: "{{ticket_title}}"'
              required
              fullWidth
            />
            <TextField
              label="Mensaje"
              value={messageTemplate}
              onFocus={() => {
                activeFieldRef.current = 'message';
              }}
              onChange={(e) => setMessageTemplate(e.target.value)}
              placeholder="Ej: Se registró el ticket #{{ticket_id}} con prioridad {{priority}}."
              required
              fullWidth
              multiline
              minRows={3}
            />
          </Stack>

          {(titleTemplate.trim() || messageTemplate.trim()) && (
            <Box
              sx={{
                mt: 2.5,
                p: 2,
                borderRadius: 1.5,
                border: '1px dashed',
                borderColor: 'divider',
                bgcolor: 'action.hover'
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                <NotificationsNoneIcon fontSize="small" color="action" />
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  VISTA PREVIA CON DATOS DE EJEMPLO
                </Typography>
              </Stack>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {previewTitle || '(Sin título)'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-line', mt: 0.25 }}>
                {previewMessage || '(Sin mensaje)'}
              </Typography>
            </Box>
          )}
        </Paper>

        {/* Destinatarios */}
        <Paper
          elevation={0}
          sx={{ p: { xs: 2, md: 3 }, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
        >
          <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 600 }}>
            Destinatarios
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.5 }}>
            Elegí quiénes reciben este aviso cuando se dispara el evento. Se eliminan duplicados automáticamente.
          </Typography>
          <Stack spacing={0.5} sx={{ mb: 2 }}>
            {(options?.targets || []).map((target) => (
              <FormControlLabel
                key={target.code}
                control={
                  <Checkbox
                    checked={targets.includes(target.code)}
                    onChange={() => toggleInList(targets, target.code, setTargets)}
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {target.label}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {target.description}
                    </Typography>
                  </Box>
                }
                sx={{ alignItems: 'flex-start', '& .MuiCheckbox-root': { pt: 0.25 } }}
              />
            ))}
          </Stack>

          <Divider sx={{ my: 2 }} />

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Grupos específicos</InputLabel>
                <Select
                  multiple
                  value={recipientGroupIds}
                  onChange={(e) => setRecipientGroupIds(e.target.value as number[])}
                  input={<OutlinedInput label="Grupos específicos" />}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((gid) => (
                        <Chip key={gid} size="small" label={groupNameById.get(gid) || `#${gid}`} />
                      ))}
                    </Box>
                  )}
                >
                  {(options?.groups || []).map((group) => (
                    <MenuItem key={group.id} value={group.id}>
                      <Checkbox size="small" checked={recipientGroupIds.includes(group.id)} />
                      {group.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Roles específicos</InputLabel>
                <Select
                  multiple
                  value={recipientRoleIds}
                  onChange={(e) => setRecipientRoleIds(e.target.value as number[])}
                  input={<OutlinedInput label="Roles específicos" />}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((rid) => (
                        <Chip key={rid} size="small" label={roleNameById.get(rid) || `#${rid}`} />
                      ))}
                    </Box>
                  )}
                >
                  {(options?.roles || []).map((role) => (
                    <MenuItem key={role.id} value={role.id}>
                      <Checkbox size="small" checked={recipientRoleIds.includes(role.id)} />
                      {role.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Usuarios específicos</InputLabel>
                <Select
                  multiple
                  value={recipientUserIds}
                  onChange={(e) => setRecipientUserIds(e.target.value as number[])}
                  input={<OutlinedInput label="Usuarios específicos" />}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((uid) => (
                        <Chip key={uid} size="small" label={userEmailById.get(uid) || `#${uid}`} />
                      ))}
                    </Box>
                  )}
                >
                  {(options?.users || []).map((user) => (
                    <MenuItem key={user.id} value={user.id}>
                      <Checkbox size="small" checked={recipientUserIds.includes(user.id)} />
                      {user.email}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>

          <Box sx={{ mt: 2 }}>
            <FormControlLabel
              control={<Checkbox checked={allowSelf} onChange={(e) => setAllowSelf(e.target.checked)} />}
              label="Notificar también al usuario que realiza la acción"
            />
          </Box>
        </Paper>

        {/* Condiciones */}
        <Paper
          elevation={0}
          sx={{ p: { xs: 2, md: 3 }, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
        >
          <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 600 }}>
            Condiciones (opcional)
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
            Limitá esta notificación a determinados tipos, prioridades, estados o grupos. Si un filtro queda vacío,
            aplica a todos.
          </Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Tipo de ticket</InputLabel>
                <Select
                  multiple
                  value={condTicketTypes}
                  onChange={(e) => setCondTicketTypes(e.target.value as string[])}
                  input={<OutlinedInput label="Tipo de ticket" />}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((code) => (
                        <Chip
                          key={code}
                          size="small"
                          label={TICKET_TYPE_OPTIONS.find((item) => item.code === code)?.label || code}
                        />
                      ))}
                    </Box>
                  )}
                >
                  {TICKET_TYPE_OPTIONS.map((opt) => (
                    <MenuItem key={opt.code} value={opt.code}>
                      <Checkbox size="small" checked={condTicketTypes.includes(opt.code)} />
                      {opt.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Prioridad</InputLabel>
                <Select
                  multiple
                  value={condPriorities}
                  onChange={(e) => setCondPriorities(e.target.value as string[])}
                  input={<OutlinedInput label="Prioridad" />}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((code) => (
                        <Chip
                          key={code}
                          size="small"
                          label={PRIORITY_OPTIONS.find((item) => item.code === code)?.label || code}
                        />
                      ))}
                    </Box>
                  )}
                >
                  {PRIORITY_OPTIONS.map((opt) => (
                    <MenuItem key={opt.code} value={opt.code}>
                      <Checkbox size="small" checked={condPriorities.includes(opt.code)} />
                      {opt.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Estado</InputLabel>
                <Select
                  multiple
                  value={condStatuses}
                  onChange={(e) => setCondStatuses(e.target.value as string[])}
                  input={<OutlinedInput label="Estado" />}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((code) => (
                        <Chip
                          key={code}
                          size="small"
                          label={STATUS_OPTIONS.find((item) => item.code === code)?.label || code}
                        />
                      ))}
                    </Box>
                  )}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <MenuItem key={opt.code} value={opt.code}>
                      <Checkbox size="small" checked={condStatuses.includes(opt.code)} />
                      {opt.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <FormControl fullWidth size="small">
                <InputLabel>Grupo del ticket</InputLabel>
                <Select
                  multiple
                  value={condGroupIds}
                  onChange={(e) => setCondGroupIds(e.target.value as number[])}
                  input={<OutlinedInput label="Grupo del ticket" />}
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {selected.map((gid) => (
                        <Chip key={gid} size="small" label={groupNameById.get(gid) || `#${gid}`} />
                      ))}
                    </Box>
                  )}
                >
                  {(options?.groups || []).map((group) => (
                    <MenuItem key={group.id} value={group.id}>
                      <Checkbox size="small" checked={condGroupIds.includes(group.id)} />
                      {group.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </Paper>

        {/* Canales */}
        <Paper
          elevation={0}
          sx={{ p: { xs: 2, md: 3 }, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
        >
          <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 600 }}>
            Canales de envío
          </Typography>
          <Stack spacing={1} sx={{ mt: 1 }}>
            <FormControlLabel
              control={<Switch checked={channelInApp} onChange={(e) => setChannelInApp(e.target.checked)} />}
              label="Notificación en la aplicación (campanita)"
            />
            <FormControlLabel
              control={<Switch checked={channelEmail} onChange={(e) => setChannelEmail(e.target.checked)} />}
              label="Enviar también por correo electrónico (Email)"
            />
            {channelEmail && options && !options.mail_configured && (
              <Alert severity="info" sx={{ mt: 1 }}>
                El servicio de correo no está configurado en el servidor (<code>GMAIL_USER</code> /{' '}
                <code>GMAIL_APP_PASSWORD</code>). La opción quedará guardada, pero los correos solo se enviarán cuando
                se configure el SMTP.
              </Alert>
            )}
          </Stack>
        </Paper>

        {/* Acciones */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
          <Button
            variant="contained"
            startIcon={<SaveIcon />}
            disabled={saving || resetting}
            onClick={handleSave}
          >
            {saving ? 'Guardando...' : isNew ? 'Crear notificación' : 'Guardar cambios'}
          </Button>
          {isSystem && !isNew && (
            <Button
              variant="outlined"
              startIcon={<RestoreIcon />}
              disabled={saving || resetting}
              onClick={handleResetSystem}
            >
              {resetting ? 'Restaurando...' : 'Restaurar predeterminado'}
            </Button>
          )}
          <Button variant="text" disabled={saving || resetting} onClick={() => navigate('/admin/notifications')}>
            Cancelar
          </Button>
        </Stack>
      </Stack>
    </SupportShell>
  );
}
