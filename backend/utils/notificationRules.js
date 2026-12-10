const EVENT_TYPES = [
  {
    code: 'ticket_created',
    label: 'Ticket creado',
    description: 'Se dispara cuando se registra una nueva solicitud.'
  },
  {
    code: 'ticket_updated',
    label: 'Ticket actualizado',
    description:
      'Se dispara cuando cambian datos importantes del ticket (estado, prioridad, tipo, técnico, grupo, título, descripción o categoría).'
  },
  {
    code: 'ticket_status_changed',
    label: 'Cambio de estado',
    description: 'Se dispara cuando el ticket cambia de estado.'
  },
  {
    code: 'ticket_assigned',
    label: 'Asignación de técnico',
    description: 'Se dispara cuando se asigna, cambia o quita el técnico de un ticket.'
  },
  {
    code: 'ticket_resolved',
    label: 'Ticket resuelto',
    description: 'Se dispara cuando se registra la resolución del ticket.'
  },
  {
    code: 'resolution_updated',
    label: 'Resolución actualizada',
    description: 'Se dispara cuando se modifica una resolución ya registrada.'
  },
  {
    code: 'comment_from_requester',
    label: 'Comentario del solicitante',
    description: 'Se dispara cuando el solicitante deja una nota en el ticket.'
  },
  {
    code: 'comment_from_staff',
    label: 'Comentario de soporte',
    description: 'Se dispara cuando un técnico o administrador deja una nota en el ticket.'
  },
  {
    code: 'sla_due',
    label: 'Próximo vencimiento de SLA',
    description: 'Se dispara cuando un incidente entra en estado de riesgo de SLA.'
  }
];

const EVENT_TYPE_CODES = new Set(EVENT_TYPES.map((item) => item.code));

const RECIPIENT_TARGETS = [
  {
    code: 'requester',
    label: 'Solicitante del ticket',
    description: 'El usuario que creó la solicitud.'
  },
  {
    code: 'technician',
    label: 'Técnico asignado',
    description: 'El técnico actualmente asignado al ticket.'
  },
  {
    code: 'group_members',
    label: 'Grupo del ticket',
    description: 'Todos los integrantes del grupo asignado al ticket.'
  },
  {
    code: 'watchers',
    label: 'Involucrados del ticket',
    description:
      'Solicitante, técnico asignado o integrantes del grupo (si no hay técnico asignado; si el grupo está vacío, administradores).'
  },
  {
    code: 'admins',
    label: 'Administradores',
    description: 'Todos los usuarios con perfil administrador.'
  }
];

const RECIPIENT_TARGET_CODES = new Set(RECIPIENT_TARGETS.map((item) => item.code));

const TEMPLATE_VARIABLES = [
  { key: 'ticket_id', token: '{{ticket_id}}', label: 'ID del ticket', sample: '142' },
  { key: 'ticket_title', token: '{{ticket_title}}', label: 'Título del ticket', sample: 'Sin acceso a VPN' },
  { key: 'status', token: '{{status}}', label: 'Estado', sample: 'En proceso' },
  { key: 'priority', token: '{{priority}}', label: 'Prioridad', sample: 'Alta' },
  { key: 'type', token: '{{type}}', label: 'Tipo', sample: 'Incidente' },
  {
    key: 'changes',
    token: '{{changes}}',
    label: 'Resumen de cambios',
    sample: 'Estado: Abierto → En proceso · Prioridad: Media → Alta'
  },
  { key: 'due_date', token: '{{due_date}}', label: 'Vencimiento SLA', sample: '12/12/2026 18:00' },
  { key: 'group_name', token: '{{group_name}}', label: 'Grupo', sample: 'Mesa de Ayuda' },
  { key: 'category', token: '{{category}}', label: 'Categoría', sample: 'Redes' }
];

const VALID_TICKET_TYPES = new Set(['incident', 'requirement']);
const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);
const VALID_STATUSES = new Set(['open', 'in-progress', 'on-hold', 'resolved']);

const STATUS_LABELS = {
  open: 'Abierto',
  'in-progress': 'En proceso',
  'on-hold': 'En espera',
  resolved: 'Resuelto'
};

const PRIORITY_LABELS = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta'
};

const TYPE_LABELS = {
  incident: 'Incidente',
  requirement: 'Requerimiento'
};

const SYSTEM_NOTIFICATION_RULES = [
  {
    code: 'system_ticket_created_requester',
    name: 'Confirmación de ticket creado',
    description: 'Avisa al solicitante que su solicitud quedó registrada.',
    event_type: 'ticket_created',
    title_template: 'Ticket creado: "{{ticket_title}}"',
    message_template: 'Tu solicitud quedó registrada.',
    recipients: { targets: ['requester'], group_ids: [], role_ids: [], user_ids: [] },
    conditions: { ticket_types: [], priorities: [], statuses: [], group_ids: [] },
    channel_in_app: true,
    channel_email: false,
    allow_self: true,
    is_active: true,
    is_system: true
  },
  {
    code: 'system_ticket_created_watchers',
    name: 'Nuevo ticket para el equipo',
    description: 'Avisa a los integrantes del grupo asignado cuando ingresa una nueva solicitud.',
    event_type: 'ticket_created',
    title_template: 'Nuevo ticket: "{{ticket_title}}"',
    message_template: 'Se creó una solicitud en tu grupo.',
    recipients: { targets: ['watchers'], group_ids: [], role_ids: [], user_ids: [] },
    conditions: { ticket_types: [], priorities: [], statuses: [], group_ids: [] },
    channel_in_app: true,
    channel_email: false,
    allow_self: false,
    is_active: true,
    is_system: true
  },
  {
    code: 'system_ticket_updated',
    name: 'Actualización de ticket',
    description: 'Avisa a los involucrados cuando se modifican campos relevantes del ticket.',
    event_type: 'ticket_updated',
    title_template: 'Actualización en "{{ticket_title}}"',
    message_template: '{{changes}}',
    recipients: { targets: ['watchers'], group_ids: [], role_ids: [], user_ids: [] },
    conditions: { ticket_types: [], priorities: [], statuses: [], group_ids: [] },
    channel_in_app: true,
    channel_email: false,
    allow_self: false,
    is_active: true,
    is_system: true
  },
  {
    code: 'system_sla_due',
    name: 'Próximo vencimiento de SLA',
    description: 'Recuerda a los involucrados cuando un incidente se acerca a su vencimiento de resolución.',
    event_type: 'sla_due',
    title_template: 'Próximo vencimiento: "{{ticket_title}}"',
    message_template: 'El vencimiento de resolución es {{due_date}}.',
    recipients: { targets: ['watchers'], group_ids: [], role_ids: [], user_ids: [] },
    conditions: { ticket_types: ['incident'], priorities: [], statuses: [], group_ids: [] },
    channel_in_app: true,
    channel_email: false,
    allow_self: true,
    is_active: true,
    is_system: true
  },
  {
    code: 'system_ticket_resolved',
    name: 'Ticket resuelto',
    description: 'Avisa al solicitante cuando se registra la resolución de su solicitud.',
    event_type: 'ticket_resolved',
    title_template: 'Ticket resuelto: "{{ticket_title}}"',
    message_template: 'Tu solicitud fue marcada como resuelta.',
    recipients: { targets: ['requester'], group_ids: [], role_ids: [], user_ids: [] },
    conditions: { ticket_types: [], priorities: [], statuses: [], group_ids: [] },
    channel_in_app: true,
    channel_email: false,
    allow_self: false,
    is_active: true,
    is_system: true
  },
  {
    code: 'system_resolution_updated',
    name: 'Resolución actualizada',
    description: 'Avisa al solicitante cuando se edita la resolución de su ticket.',
    event_type: 'resolution_updated',
    title_template: 'Resolución actualizada en "{{ticket_title}}"',
    message_template: 'Se actualizó la resolución de tu solicitud.',
    recipients: { targets: ['requester'], group_ids: [], role_ids: [], user_ids: [] },
    conditions: { ticket_types: [], priorities: [], statuses: [], group_ids: [] },
    channel_in_app: true,
    channel_email: false,
    allow_self: false,
    is_active: true,
    is_system: true
  },
  {
    code: 'system_comment_from_requester',
    name: 'Comentario del solicitante',
    description: 'Avisa al técnico asignado cuando el solicitante agrega un comentario.',
    event_type: 'comment_from_requester',
    title_template: 'Nuevo comentario en "{{ticket_title}}"',
    message_template: 'El solicitante dejó una nota en el ticket.',
    recipients: { targets: ['technician'], group_ids: [], role_ids: [], user_ids: [] },
    conditions: { ticket_types: [], priorities: [], statuses: [], group_ids: [] },
    channel_in_app: true,
    channel_email: false,
    allow_self: false,
    is_active: true,
    is_system: true
  },
  {
    code: 'system_comment_from_staff',
    name: 'Comentario del equipo de soporte',
    description: 'Avisa al solicitante cuando soporte deja una nota en su ticket.',
    event_type: 'comment_from_staff',
    title_template: 'Nuevo comentario en "{{ticket_title}}"',
    message_template: 'El equipo de soporte dejó una nota en tu solicitud.',
    recipients: { targets: ['requester'], group_ids: [], role_ids: [], user_ids: [] },
    conditions: { ticket_types: [], priorities: [], statuses: [], group_ids: [] },
    channel_in_app: true,
    channel_email: false,
    allow_self: false,
    is_active: true,
    is_system: true
  }
];

const parseJsonField = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const uniquePositiveInts = (list) => {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((item) => Number(item)).filter((num) => Number.isInteger(num) && num > 0))];
};

const uniqueAllowedStrings = (list, allowedSet) => {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((item) => String(item || '').trim()).filter((val) => allowedSet.has(val)))];
};

const normalizeRecipients = (raw) => {
  const obj = parseJsonField(raw, {});
  return {
    targets: uniqueAllowedStrings(obj.targets, RECIPIENT_TARGET_CODES),
    group_ids: uniquePositiveInts(obj.group_ids),
    role_ids: uniquePositiveInts(obj.role_ids),
    user_ids: uniquePositiveInts(obj.user_ids)
  };
};

const normalizeConditions = (raw) => {
  const obj = parseJsonField(raw, {});
  return {
    ticket_types: uniqueAllowedStrings(obj.ticket_types, VALID_TICKET_TYPES),
    priorities: uniqueAllowedStrings(obj.priorities, VALID_PRIORITIES),
    statuses: uniqueAllowedStrings(obj.statuses, VALID_STATUSES),
    group_ids: uniquePositiveInts(obj.group_ids)
  };
};

const hasAnyRecipient = (recipients) => {
  if (!recipients) return false;
  return (
    recipients.targets.length > 0 ||
    recipients.group_ids.length > 0 ||
    recipients.role_ids.length > 0 ||
    recipients.user_ids.length > 0
  );
};

const validateRuleInput = (body = {}) => {
  const name = String(body.name || '').trim();
  if (!name) return { error: 'El nombre es requerido' };
  if (name.length > 150) return { error: 'El nombre no puede superar los 150 caracteres' };

  const descriptionRaw = body.description == null ? '' : String(body.description).trim();
  if (descriptionRaw.length > 300) {
    return { error: 'La descripción no puede superar los 300 caracteres' };
  }

  const eventType = String(body.event_type || '').trim();
  if (!EVENT_TYPE_CODES.has(eventType)) {
    return { error: 'El evento seleccionado no es válido' };
  }

  const titleTemplate = String(body.title_template || '').trim();
  if (!titleTemplate) return { error: 'El título de la notificación es requerido' };
  if (titleTemplate.length > 255) {
    return { error: 'El título de la notificación no puede superar los 255 caracteres' };
  }

  const messageTemplate = String(body.message_template || '').trim();
  if (!messageTemplate) return { error: 'El mensaje de la notificación es requerido' };

  const recipients = normalizeRecipients(body.recipients);
  if (!hasAnyRecipient(recipients)) {
    return { error: 'Seleccioná al menos un destinatario' };
  }

  const conditions = normalizeConditions(body.conditions);

  const channelInApp = body.channel_in_app !== undefined ? Boolean(body.channel_in_app) : true;
  const channelEmail = body.channel_email !== undefined ? Boolean(body.channel_email) : false;
  if (!channelInApp && !channelEmail) {
    return { error: 'Activá al menos un canal de envío (campanita o correo)' };
  }

  const allowSelf = Boolean(body.allow_self);
  const isActive = body.is_active !== undefined ? Boolean(body.is_active) : true;

  return {
    data: {
      name,
      description: descriptionRaw || null,
      event_type: eventType,
      title_template: titleTemplate,
      message_template: messageTemplate,
      recipients,
      conditions,
      channel_in_app: channelInApp,
      channel_email: channelEmail,
      allow_self: allowSelf,
      is_active: isActive
    }
  };
};

const matchesConditions = (rawConditions, ticket) => {
  const conditions = normalizeConditions(rawConditions);
  if (conditions.ticket_types.length > 0) {
    if (!ticket.type || !conditions.ticket_types.includes(String(ticket.type))) return false;
  }
  if (conditions.priorities.length > 0) {
    if (!ticket.priority || !conditions.priorities.includes(String(ticket.priority))) return false;
  }
  if (conditions.statuses.length > 0) {
    if (!ticket.status || !conditions.statuses.includes(String(ticket.status))) return false;
  }
  if (conditions.group_ids.length > 0) {
    const groupId = Number(ticket.group_id);
    if (!groupId || !conditions.group_ids.includes(groupId)) return false;
  }
  return true;
};

const clipTitle = (title) => {
  const text = String(title || '').trim() || 'Ticket';
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
};

const buildTemplateVars = (ticket = {}, extras = {}) => ({
  ticket_id: ticket.id != null ? String(ticket.id) : '',
  ticket_title: clipTitle(ticket.title),
  status: STATUS_LABELS[ticket.status] || ticket.status || '—',
  priority: PRIORITY_LABELS[ticket.priority] || ticket.priority || '—',
  type: TYPE_LABELS[ticket.type] || ticket.type || '—',
  changes: extras.changes != null ? String(extras.changes) : '',
  due_date: extras.due_date != null ? String(extras.due_date) : '',
  group_name: extras.group_name != null ? String(extras.group_name) : ticket.group_name || '—',
  category: ticket.category ? String(ticket.category) : '—'
});

const renderTemplate = (template, vars = {}) =>
  String(template || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, key) => {
    const lower = String(key).toLowerCase();
    if (Object.prototype.hasOwnProperty.call(vars, lower)) {
      return String(vars[lower] ?? '');
    }
    return match;
  });

const mapRuleRow = (row) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  description: row.description || null,
  event_type: row.event_type,
  title_template: row.title_template,
  message_template: row.message_template,
  recipients: normalizeRecipients(row.recipients),
  conditions: normalizeConditions(row.conditions),
  channel_in_app: Boolean(Number(row.channel_in_app)),
  channel_email: Boolean(Number(row.channel_email)),
  allow_self: Boolean(Number(row.allow_self)),
  is_active: Boolean(Number(row.is_active)),
  is_system: Boolean(Number(row.is_system)),
  created_by: row.created_by || null,
  created_by_email: row.created_by_email || null,
  created_at: row.created_at,
  updated_at: row.updated_at
});

const escapeHtml = (value) =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildEmailHtml = ({ title, message, ticketId, portalUrl }) => {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br />');
  const baseUrl = String(portalUrl || process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const ticketUrl = ticketId ? `${baseUrl}/tickets/${ticketId}` : baseUrl;

  return `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #1f2937; line-height: 1.5; max-width: 560px; margin: 0 auto;">
      <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 24px; background: #ffffff;">
        <h2 style="margin: 0 0 12px 0; font-size: 18px; color: #111827;">${safeTitle}</h2>
        <p style="margin: 0 0 20px 0; font-size: 14px; color: #374151;">${safeMessage}</p>
        ${
          ticketId
            ? `<a href="${escapeHtml(ticketUrl)}" style="display: inline-block; padding: 10px 16px; background: #1976d2; color: #ffffff; text-decoration: none; border-radius: 6px; font-size: 14px; font-weight: 600;">Ver ticket #${Number(ticketId)}</a>`
            : ''
        }
      </div>
      <p style="margin-top: 12px; font-size: 12px; color: #6b7280;">
        Este aviso fue enviado automáticamente por el sistema de soporte.
      </p>
    </div>
  `.trim();
};

const getSystemRuleDefault = (code) => SYSTEM_NOTIFICATION_RULES.find((item) => item.code === code) || null;

module.exports = {
  EVENT_TYPES,
  EVENT_TYPE_CODES,
  RECIPIENT_TARGETS,
  RECIPIENT_TARGET_CODES,
  TEMPLATE_VARIABLES,
  STATUS_LABELS,
  PRIORITY_LABELS,
  TYPE_LABELS,
  SYSTEM_NOTIFICATION_RULES,
  parseJsonField,
  normalizeRecipients,
  normalizeConditions,
  hasAnyRecipient,
  validateRuleInput,
  matchesConditions,
  clipTitle,
  buildTemplateVars,
  renderTemplate,
  mapRuleRow,
  escapeHtml,
  buildEmailHtml,
  getSystemRuleDefault
};
