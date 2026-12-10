const db = require('../db/db');
const { computeSlaStatus } = require('./sla');
const { isMailConfigured, sendMail } = require('./mailer');
const {
  STATUS_LABELS,
  PRIORITY_LABELS,
  TYPE_LABELS,
  SYSTEM_NOTIFICATION_RULES,
  matchesConditions,
  buildTemplateVars,
  renderTemplate,
  mapRuleRow,
  buildEmailHtml
} = require('./notificationRules');

const IMPORTANT_FIELDS = [
  'status',
  'priority',
  'type',
  'technician_id',
  'group_id',
  'title',
  'description',
  'category',
  'subcategory'
];

const DUE_CHECK_MS = 10 * 60 * 1000;

const query = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

const seedSystemNotificationRules = async () => {
  for (const rule of SYSTEM_NOTIFICATION_RULES) {
    try {
      await query(
        `INSERT IGNORE INTO notification_rules (
           code, name, description, event_type, title_template, message_template,
           recipients, conditions, channel_in_app, channel_email, allow_self, is_active, is_system
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          rule.code,
          rule.name,
          rule.description,
          rule.event_type,
          rule.title_template,
          rule.message_template,
          JSON.stringify(rule.recipients),
          JSON.stringify(rule.conditions),
          rule.channel_in_app ? 1 : 0,
          rule.channel_email ? 1 : 0,
          rule.allow_self ? 1 : 0,
          rule.is_active ? 1 : 0
        ]
      );
    } catch (err) {
      console.error(`Error sembrando regla de notificación ${rule.code}:`, err.code || err.message);
    }
  }
};

const initNotificationRulesTable = () => {
  const sql = `
    CREATE TABLE IF NOT EXISTS notification_rules (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(80) NOT NULL UNIQUE,
      name VARCHAR(150) NOT NULL,
      description VARCHAR(300) NULL DEFAULT NULL,
      event_type VARCHAR(50) NOT NULL,
      title_template VARCHAR(255) NOT NULL,
      message_template TEXT NOT NULL,
      recipients JSON NOT NULL,
      conditions JSON NULL DEFAULT NULL,
      channel_in_app TINYINT(1) NOT NULL DEFAULT 1,
      channel_email TINYINT(1) NOT NULL DEFAULT 0,
      allow_self TINYINT(1) NOT NULL DEFAULT 0,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      is_system TINYINT(1) NOT NULL DEFAULT 0,
      created_by INT NULL DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_notification_rules_event_active (event_type, is_active)
    )
  `;

  db.query(sql, (err) => {
    if (err) {
      console.error('Error creando tabla notification_rules:', err.code || err);
      return;
    }
    console.log('Tabla notification_rules lista');
    seedSystemNotificationRules();
    db.query(
      `CREATE TABLE IF NOT EXISTS notification_sla_sent (
        rule_id INT NOT NULL,
        ticket_id INT NOT NULL,
        due_key VARCHAR(64) NOT NULL,
        sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (rule_id, ticket_id, due_key),
        FOREIGN KEY (rule_id) REFERENCES notification_rules(id) ON DELETE CASCADE,
        FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
      )`,
      (slaErr) => {
        if (slaErr) {
          console.error('Error creando tabla notification_sla_sent:', slaErr.code || slaErr);
        }
      }
    );
  });
};

const initNotificationsTable = () => {
  const sql = `
    CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      ticket_id INT NOT NULL,
      rule_id INT NULL DEFAULT NULL,
      type VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      message TEXT NOT NULL,
      actor_user_id INT NULL DEFAULT NULL,
      read_at TIMESTAMP NULL DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_notifications_user_read (user_id, read_at),
      INDEX idx_notifications_user_created (user_id, created_at)
    )
  `;

  db.query(sql, (err) => {
    if (err) {
      console.error('Error creando tabla notifications:', err.code || err);
    } else {
      console.log('Tabla notifications lista');
      db.query('ALTER TABLE notifications ADD COLUMN rule_id INT NULL DEFAULT NULL', (alterErr) => {
        if (alterErr && alterErr.errno !== 1060) {
          console.error('Error migrando rule_id en notifications:', alterErr.code || alterErr);
        }
      });
    }
    initNotificationRulesTable();
  });
};

const createNotification = ({
  userId,
  ticketId,
  ruleId = null,
  type,
  title,
  message,
  actorUserId,
  allowSelf = false
}) => {
  if (!userId || !ticketId || !type || !title || !message) return;
  if (!allowSelf && actorUserId && Number(userId) === Number(actorUserId)) return;

  db.query(
    `INSERT INTO notifications (user_id, ticket_id, rule_id, type, title, message, actor_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, ticketId, ruleId || null, type, title, message, actorUserId || null],
    (err) => {
      if (err) {
        console.error('Error creando notificación:', err.code || err);
      }
    }
  );
};

const formatFieldChange = (field, oldVal, newVal) => {
  switch (field) {
    case 'status':
      return `Estado: ${STATUS_LABELS[oldVal] || oldVal || '—'} → ${STATUS_LABELS[newVal] || newVal}`;
    case 'priority':
      return `Prioridad: ${PRIORITY_LABELS[oldVal] || oldVal || '—'} → ${PRIORITY_LABELS[newVal] || newVal || '—'}`;
    case 'type':
      return `Tipo: ${TYPE_LABELS[oldVal] || oldVal || '—'} → ${TYPE_LABELS[newVal] || newVal}`;
    case 'technician_id':
      if (!oldVal && newVal) return 'Se asignó un técnico';
      if (oldVal && !newVal) return 'Se quitó la asignación del técnico';
      return 'Cambió el técnico asignado';
    case 'group_id':
      return 'Cambió el grupo del ticket';
    case 'title':
      return 'Cambió el título';
    case 'description':
      return 'Cambió la descripción';
    case 'category':
      return 'Cambió la categoría';
    case 'subcategory':
      return 'Cambió la subcategoría';
    default:
      return null;
  }
};

const formatDueLabel = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const loadWatchersAsync = async (ticket) => {
  const ids = new Set();
  if (ticket.user_id) ids.add(Number(ticket.user_id));
  if (ticket.technician_id) ids.add(Number(ticket.technician_id));

  if (ticket.technician_id || !ticket.group_id) {
    if (ticket.technician_id || ticket.user_id) {
      return [...ids].filter((id) => id > 0);
    }
    const admins = await query("SELECT id FROM users WHERE role = 'admin'");
    admins.forEach((row) => ids.add(Number(row.id)));
    return [...ids].filter((id) => id > 0);
  }

  const members = await query('SELECT user_id FROM user_groups WHERE group_id = ?', [ticket.group_id]);
  if (members.length) {
    members.forEach((row) => ids.add(Number(row.user_id)));
    return [...ids].filter((id) => id > 0);
  }

  const admins = await query("SELECT id FROM users WHERE role = 'admin'");
  admins.forEach((row) => ids.add(Number(row.id)));
  return [...ids].filter((id) => id > 0);
};

const resolveRecipientsAsync = async (recipients, ticket) => {
  const ids = new Set();
  const targets = recipients?.targets || [];

  if (targets.includes('requester') && ticket.user_id) {
    ids.add(Number(ticket.user_id));
  }
  if (targets.includes('technician') && ticket.technician_id) {
    ids.add(Number(ticket.technician_id));
  }
  if (targets.includes('watchers')) {
    const watchers = await loadWatchersAsync(ticket);
    watchers.forEach((id) => ids.add(id));
  }
  if (targets.includes('group_members') && ticket.group_id) {
    const rows = await query('SELECT user_id FROM user_groups WHERE group_id = ?', [ticket.group_id]);
    rows.forEach((row) => ids.add(Number(row.user_id)));
  }
  if (targets.includes('admins')) {
    const rows = await query(
      `SELECT DISTINCT u.id
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id AND r.is_active = 1
       WHERE u.role = 'admin' OR r.code = 'administrador'`
    );
    rows.forEach((row) => ids.add(Number(row.id)));
  }

  const groupIds = recipients?.group_ids || [];
  if (groupIds.length) {
    const placeholders = groupIds.map(() => '?').join(',');
    const rows = await query(`SELECT DISTINCT user_id FROM user_groups WHERE group_id IN (${placeholders})`, groupIds);
    rows.forEach((row) => ids.add(Number(row.user_id)));
  }

  const roleIds = recipients?.role_ids || [];
  if (roleIds.length) {
    const placeholders = roleIds.map(() => '?').join(',');
    const rows = await query(
      `SELECT DISTINCT ur.user_id
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       WHERE ur.role_id IN (${placeholders}) AND r.is_active = 1`,
      roleIds
    );
    rows.forEach((row) => ids.add(Number(row.user_id)));
  }

  const userIds = recipients?.user_ids || [];
  userIds.forEach((id) => {
    const num = Number(id);
    if (num > 0) ids.add(num);
  });

  return [...ids].filter((id) => Number.isInteger(id) && id > 0);
};

const sendEmailToUsers = async (userIds, { title, message, ticketId }) => {
  if (!userIds.length || !isMailConfigured()) return;

  try {
    const placeholders = userIds.map(() => '?').join(',');
    const rows = await query(`SELECT email FROM users WHERE id IN (${placeholders}) AND email IS NOT NULL`, userIds);
    const emails = [...new Set(rows.map((row) => String(row.email || '').trim()).filter(Boolean))];
    if (!emails.length) return;

    const html = buildEmailHtml({ title, message, ticketId });
    const baseUrl = String(process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
    const text = ticketId ? `${title}\n\n${message}\n\nVer ticket: ${baseUrl}/tickets/${ticketId}` : `${title}\n\n${message}`;

    await Promise.allSettled(
      emails.map((to) =>
        sendMail({ to, subject: title, text, html }).catch((err) => {
          console.error(`Error enviando notificación por email a ${to}:`, err.code || err.message);
        })
      )
    );
  } catch (err) {
    console.error('Error preparando envío de email de notificación:', err.code || err.message);
  }
};

const resolveGroupName = async (ticket, rules) => {
  if (ticket.group_name) return ticket.group_name;
  if (!ticket.group_id) return '—';
  const needsGroupName = rules.some(
    (rule) =>
      String(rule.title_template || '').includes('group_name') ||
      String(rule.message_template || '').includes('group_name')
  );
  if (!needsGroupName) return '—';
  try {
    const rows = await query('SELECT name FROM `groups` WHERE id = ? LIMIT 1', [ticket.group_id]);
    return rows[0]?.name || '—';
  } catch {
    return '—';
  }
};

const deliverRuleForTicket = async (rule, ticket, actorUserId, vars) => {
  const title = renderTemplate(rule.title_template, vars).trim().slice(0, 255);
  const message = renderTemplate(rule.message_template, vars).trim();
  if (!title || !message) return;

  const recipientIds = await resolveRecipientsAsync(rule.recipients, ticket);
  const finalUserIds = rule.allow_self
    ? recipientIds
    : recipientIds.filter((id) => !actorUserId || Number(id) !== Number(actorUserId));

  if (!finalUserIds.length) return;

  if (rule.channel_in_app) {
    finalUserIds.forEach((userId) => {
      createNotification({
        userId,
        ticketId: ticket.id,
        ruleId: rule.id,
        type: rule.event_type,
        title,
        message,
        actorUserId,
        allowSelf: true
      });
    });
  }

  if (rule.channel_email) {
    sendEmailToUsers(finalUserIds, { title, message, ticketId: ticket.id });
  }
};

const dispatchEvent = async (eventType, ticket, actorUserId, extras = {}) => {
  if (!ticket || !ticket.id) return;
  try {
    const rows = await query(
      'SELECT * FROM notification_rules WHERE event_type = ? AND is_active = 1 ORDER BY is_system DESC, id ASC',
      [eventType]
    );
    if (!rows.length) return;

    const rules = rows.map(mapRuleRow).filter((rule) => matchesConditions(rule.conditions, ticket));
    if (!rules.length) return;

    const groupName = await resolveGroupName(ticket, rules);
    const vars = buildTemplateVars(ticket, { ...extras, group_name: groupName });

    await Promise.all(
      rules.map((rule) =>
        deliverRuleForTicket(rule, ticket, actorUserId, vars).catch((err) => {
          console.error(`Error ejecutando regla de notificación #${rule.id}:`, err.code || err.message);
        })
      )
    );
  } catch (err) {
    console.error(`Error despachando notificaciones para ${eventType}:`, err.code || err.message);
  }
};

const notifyTicketCreated = (ticket, actorUserId) => {
  dispatchEvent('ticket_created', ticket, actorUserId);
};

const notifyTicketCreatorOnChanges = (ticket, actorUserId, oldTicket, updates) => {
  const changes = [];
  IMPORTANT_FIELDS.forEach((field) => {
    if (updates[field] === undefined) return;
    const oldVal = oldTicket[field];
    const newVal = updates[field];
    if (String(oldVal ?? '') === String(newVal ?? '')) return;
    const text = formatFieldChange(field, oldVal, newVal);
    if (text) changes.push(text);
  });

  if (changes.length === 0) return;

  const merged = {
    ...ticket,
    ...updates,
    id: ticket.id,
    title: updates.title !== undefined ? updates.title : ticket.title
  };

  dispatchEvent('ticket_updated', merged, actorUserId, { changes: changes.join(' · ') });

  if (updates.status !== undefined && String(oldTicket.status ?? '') !== String(updates.status ?? '')) {
    const statusChange = formatFieldChange('status', oldTicket.status, updates.status);
    dispatchEvent('ticket_status_changed', merged, actorUserId, { changes: statusChange || '' });
  }

  if (
    updates.technician_id !== undefined &&
    String(oldTicket.technician_id ?? '') !== String(updates.technician_id ?? '')
  ) {
    const assignChange = formatFieldChange('technician_id', oldTicket.technician_id, updates.technician_id);
    dispatchEvent('ticket_assigned', merged, actorUserId, { changes: assignChange || '' });
  }
};

const notifyUpcomingDeadlines = async () => {
  try {
    const ruleRows = await query(
      'SELECT * FROM notification_rules WHERE event_type = ? AND is_active = 1 ORDER BY is_system DESC, id ASC',
      ['sla_due']
    );
    if (!ruleRows.length) return;
    const rules = ruleRows.map(mapRuleRow);

    const tickets = await query(
      `SELECT t.id, t.title, t.user_id, t.technician_id, t.group_id, g.name AS group_name,
              t.type, t.priority, t.status, t.category, t.created_at, t.updated_at,
              t.sla_response_due, t.sla_resolution_due
       FROM tickets t
       LEFT JOIN \`groups\` g ON g.id = t.group_id
       WHERE t.type = 'incident'
         AND t.status IN ('open', 'in-progress')
         AND t.sla_resolution_due IS NOT NULL`
    );

    for (const ticket of tickets) {
      if (computeSlaStatus(ticket) !== 'at_risk') continue;
      const dueLabel = formatDueLabel(ticket.sla_resolution_due);
      if (!dueLabel) continue;

      const vars = buildTemplateVars(ticket, { due_date: dueLabel });

      for (const rule of rules) {
        if (!matchesConditions(rule.conditions, ticket)) continue;
        const message = renderTemplate(rule.message_template, vars).trim();
        if (!message) continue;

        const alreadySent = await query(
          'SELECT rule_id FROM notification_sla_sent WHERE rule_id = ? AND ticket_id = ? AND due_key = ? LIMIT 1',
          [rule.id, ticket.id, dueLabel]
        );
        if (alreadySent.length) continue;

        if (rule.code === 'system_sla_due') {
          const legacySent = await query(
            'SELECT id FROM notifications WHERE ticket_id = ? AND type = ? AND message = ? AND rule_id IS NULL LIMIT 1',
            [ticket.id, 'sla_due', message]
          );
          if (legacySent.length) {
            await query(
              'INSERT IGNORE INTO notification_sla_sent (rule_id, ticket_id, due_key) VALUES (?, ?, ?)',
              [rule.id, ticket.id, dueLabel]
            );
            continue;
          }
        }

        await query(
          'INSERT IGNORE INTO notification_sla_sent (rule_id, ticket_id, due_key) VALUES (?, ?, ?)',
          [rule.id, ticket.id, dueLabel]
        );

        await deliverRuleForTicket(rule, ticket, null, vars).catch((err) => {
          console.error(`Error ejecutando regla SLA #${rule.id}:`, err.code || err.message);
        });
      }
    }
  } catch (err) {
    console.error('Error buscando vencimientos:', err.code || err.message);
  }
};

const startDueNotifications = () => {
  setTimeout(notifyUpcomingDeadlines, 5000);
  const timer = setInterval(notifyUpcomingDeadlines, DUE_CHECK_MS);
  if (typeof timer.unref === 'function') timer.unref();
};

const notifyTicketCreatorOnResolution = (ticket, actorUserId, isUpdate) => {
  const merged = { ...ticket, status: 'resolved' };
  dispatchEvent(isUpdate ? 'resolution_updated' : 'ticket_resolved', merged, actorUserId);

  if (!isUpdate && ticket.status !== 'resolved') {
    const statusChange = formatFieldChange('status', ticket.status, 'resolved');
    dispatchEvent('ticket_status_changed', merged, actorUserId, { changes: statusChange || '' });
  }
};

const notifyOnComment = (ticket, actorUserId, actorRole) => {
  if (actorRole === 'user') {
    dispatchEvent('comment_from_requester', ticket, actorUserId);
    return;
  }

  if (actorRole === 'admin' || actorRole === 'technician') {
    dispatchEvent('comment_from_staff', ticket, actorUserId);
  }
};

module.exports = {
  initNotificationsTable,
  createNotification,
  notifyTicketCreated,
  notifyTicketCreatorOnChanges,
  notifyTicketCreatorOnResolution,
  notifyOnComment,
  notifyUpcomingDeadlines,
  startDueNotifications
};
