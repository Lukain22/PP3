const db = require('../db/db');
const { isMailConfigured } = require('../utils/mailer');
const {
  EVENT_TYPES,
  RECIPIENT_TARGETS,
  TEMPLATE_VARIABLES,
  validateRuleInput,
  mapRuleRow,
  getSystemRuleDefault
} = require('../utils/notificationRules');

const query = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

const slugify = (name) => {
  const base = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 56);
  return base || 'notificacion';
};

const uniqueCode = async (name) => {
  const base = slugify(name);
  let code = `custom_${base}`.slice(0, 72);
  let n = 2;
  while (true) {
    const rows = await query('SELECT id FROM notification_rules WHERE code = ? LIMIT 1', [code]);
    if (!rows.length) return code;
    code = `custom_${base}_${n++}`.slice(0, 80);
  }
};

const loadRule = async (id) => {
  const rows = await query(
    `SELECT r.*, u.email AS created_by_email
     FROM notification_rules r
     LEFT JOIN users u ON u.id = r.created_by
     WHERE r.id = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] ? mapRuleRow(rows[0]) : null;
};

exports.getNotificationOptions = async (req, res) => {
  try {
    const [groups, roles, users] = await Promise.all([
      query('SELECT id, name FROM `groups` ORDER BY name ASC'),
      query('SELECT id, name, code, is_active FROM roles WHERE is_active = 1 ORDER BY is_system DESC, name ASC'),
      query('SELECT id, email, role FROM users ORDER BY email ASC')
    ]);

    res.json({
      events: EVENT_TYPES,
      targets: RECIPIENT_TARGETS,
      variables: TEMPLATE_VARIABLES,
      groups,
      roles: roles.map((row) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        is_active: Boolean(Number(row.is_active))
      })),
      users,
      mail_configured: isMailConfigured()
    });
  } catch (err) {
    console.error('Error en getNotificationOptions:', err.code || err.message);
    res.status(500).json({ message: 'Error al cargar opciones de notificaciones' });
  }
};

exports.listNotificationRules = async (req, res) => {
  try {
    const rows = await query(
      `SELECT r.*, u.email AS created_by_email
       FROM notification_rules r
       LEFT JOIN users u ON u.id = r.created_by
       ORDER BY r.is_system DESC, r.event_type ASC, r.name ASC`
    );
    res.json(rows.map(mapRuleRow));
  } catch (err) {
    console.error('Error en listNotificationRules:', err.code || err.message);
    res.status(500).json({ message: 'Error al obtener las notificaciones' });
  }
};

exports.getNotificationRule = async (req, res) => {
  try {
    const rule = await loadRule(req.params.id);
    if (!rule) return res.status(404).json({ message: 'Notificación no encontrada' });
    res.json(rule);
  } catch (err) {
    console.error('Error en getNotificationRule:', err.code || err.message);
    res.status(500).json({ message: 'Error al obtener la notificación' });
  }
};

exports.createNotificationRule = async (req, res) => {
  try {
    const { error, data } = validateRuleInput(req.body);
    if (error) return res.status(400).json({ message: error });

    const code = await uniqueCode(data.name);

    const result = await query(
      `INSERT INTO notification_rules (
         code, name, description, event_type, title_template, message_template,
         recipients, conditions, channel_in_app, channel_email, allow_self,
         is_active, is_system, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        code,
        data.name,
        data.description,
        data.event_type,
        data.title_template,
        data.message_template,
        JSON.stringify(data.recipients),
        JSON.stringify(data.conditions),
        data.channel_in_app ? 1 : 0,
        data.channel_email ? 1 : 0,
        data.allow_self ? 1 : 0,
        data.is_active ? 1 : 0,
        req.user.id
      ]
    );

    const created = await loadRule(result.insertId);
    res.status(201).json(created);
  } catch (err) {
    console.error('Error en createNotificationRule:', err.code || err.message);
    res.status(500).json({ message: 'Error al crear la notificación' });
  }
};

exports.updateNotificationRule = async (req, res) => {
  try {
    const existing = await loadRule(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Notificación no encontrada' });

    const keys = Object.keys(req.body || {});
    const isActiveToggleOnly = keys.length === 1 && keys[0] === 'is_active';

    if (isActiveToggleOnly) {
      await query('UPDATE notification_rules SET is_active = ? WHERE id = ?', [
        req.body.is_active ? 1 : 0,
        existing.id
      ]);
      const updated = await loadRule(existing.id);
      return res.json(updated);
    }

    const mergedBody = {
      name: req.body.name !== undefined ? req.body.name : existing.name,
      description: req.body.description !== undefined ? req.body.description : existing.description,
      event_type: req.body.event_type !== undefined ? req.body.event_type : existing.event_type,
      title_template: req.body.title_template !== undefined ? req.body.title_template : existing.title_template,
      message_template:
        req.body.message_template !== undefined ? req.body.message_template : existing.message_template,
      recipients: req.body.recipients !== undefined ? req.body.recipients : existing.recipients,
      conditions: req.body.conditions !== undefined ? req.body.conditions : existing.conditions,
      channel_in_app:
        req.body.channel_in_app !== undefined ? req.body.channel_in_app : existing.channel_in_app,
      channel_email: req.body.channel_email !== undefined ? req.body.channel_email : existing.channel_email,
      allow_self: req.body.allow_self !== undefined ? req.body.allow_self : existing.allow_self,
      is_active: req.body.is_active !== undefined ? req.body.is_active : existing.is_active
    };

    const { error, data } = validateRuleInput(mergedBody);
    if (error) return res.status(400).json({ message: error });

    await query(
      `UPDATE notification_rules
       SET name = ?, description = ?, event_type = ?, title_template = ?, message_template = ?,
           recipients = ?, conditions = ?, channel_in_app = ?, channel_email = ?,
           allow_self = ?, is_active = ?
       WHERE id = ?`,
      [
        data.name,
        data.description,
        data.event_type,
        data.title_template,
        data.message_template,
        JSON.stringify(data.recipients),
        JSON.stringify(data.conditions),
        data.channel_in_app ? 1 : 0,
        data.channel_email ? 1 : 0,
        data.allow_self ? 1 : 0,
        data.is_active ? 1 : 0,
        existing.id
      ]
    );

    const updated = await loadRule(existing.id);
    res.json(updated);
  } catch (err) {
    console.error('Error en updateNotificationRule:', err.code || err.message);
    res.status(500).json({ message: 'Error al actualizar la notificación' });
  }
};

exports.duplicateNotificationRule = async (req, res) => {
  try {
    const source = await loadRule(req.params.id);
    if (!source) return res.status(404).json({ message: 'Notificación no encontrada' });

    const copyName = `${source.name} (copia)`.slice(0, 150);
    const code = await uniqueCode(copyName);

    const result = await query(
      `INSERT INTO notification_rules (
         code, name, description, event_type, title_template, message_template,
         recipients, conditions, channel_in_app, channel_email, allow_self,
         is_active, is_system, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        code,
        copyName,
        source.description,
        source.event_type,
        source.title_template,
        source.message_template,
        JSON.stringify(source.recipients),
        JSON.stringify(source.conditions),
        source.channel_in_app ? 1 : 0,
        source.channel_email ? 1 : 0,
        source.allow_self ? 1 : 0,
        0,
        req.user.id
      ]
    );

    const created = await loadRule(result.insertId);
    res.status(201).json(created);
  } catch (err) {
    console.error('Error en duplicateNotificationRule:', err.code || err.message);
    res.status(500).json({ message: 'Error al duplicar la notificación' });
  }
};

exports.resetNotificationRule = async (req, res) => {
  try {
    const existing = await loadRule(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Notificación no encontrada' });
    if (!existing.is_system) {
      return res.status(400).json({ message: 'Solo las notificaciones del sistema pueden restaurarse' });
    }

    const defaults = getSystemRuleDefault(existing.code);
    if (!defaults) {
      return res.status(400).json({ message: 'No hay valores predeterminados para esta notificación' });
    }

    await query(
      `UPDATE notification_rules
       SET name = ?, description = ?, event_type = ?, title_template = ?, message_template = ?,
           recipients = ?, conditions = ?, channel_in_app = ?, channel_email = ?,
           allow_self = ?, is_active = ?
       WHERE id = ?`,
      [
        defaults.name,
        defaults.description,
        defaults.event_type,
        defaults.title_template,
        defaults.message_template,
        JSON.stringify(defaults.recipients),
        JSON.stringify(defaults.conditions),
        defaults.channel_in_app ? 1 : 0,
        defaults.channel_email ? 1 : 0,
        defaults.allow_self ? 1 : 0,
        defaults.is_active ? 1 : 0,
        existing.id
      ]
    );

    const updated = await loadRule(existing.id);
    res.json(updated);
  } catch (err) {
    console.error('Error en resetNotificationRule:', err.code || err.message);
    res.status(500).json({ message: 'Error al restaurar la notificación' });
  }
};

exports.deleteNotificationRule = async (req, res) => {
  try {
    const existing = await loadRule(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Notificación no encontrada' });
    if (existing.is_system) {
      return res
        .status(400)
        .json({ message: 'Las notificaciones del sistema no se pueden eliminar; podés desactivarlas.' });
    }

    await query('DELETE FROM notification_rules WHERE id = ?', [existing.id]);
    res.json({ message: 'Notificación eliminada' });
  } catch (err) {
    console.error('Error en deleteNotificationRule:', err.code || err.message);
    res.status(500).json({ message: 'Error al eliminar la notificación' });
  }
};
