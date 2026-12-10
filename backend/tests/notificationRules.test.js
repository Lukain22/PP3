const test = require('node:test');
const assert = require('node:assert/strict');

const {
  SYSTEM_NOTIFICATION_RULES,
  validateRuleInput,
  matchesConditions,
  buildTemplateVars,
  renderTemplate,
  buildEmailHtml
} = require('../utils/notificationRules');

test('las reglas de sistema predeterminadas pasan la validación completa', () => {
  assert.ok(SYSTEM_NOTIFICATION_RULES.length >= 8);
  for (const rule of SYSTEM_NOTIFICATION_RULES) {
    const { error, data } = validateRuleInput(rule);
    assert.equal(error, undefined, `Regla ${rule.code} falló validación: ${error}`);
    assert.equal(data.event_type, rule.event_type);
  }
});

test('validateRuleInput rechaza campos faltantes, eventos inválidos o sin canales/destinatarios', () => {
  assert.ok(validateRuleInput({}).error);
  assert.ok(
    validateRuleInput({
      name: 'Regla',
      event_type: 'invalid_event',
      title_template: 'Hola',
      message_template: 'Mundo',
      recipients: { targets: ['requester'] }
    }).error
  );
  assert.ok(
    validateRuleInput({
      name: 'Sin destinatarios',
      event_type: 'ticket_created',
      title_template: 'Hola',
      message_template: 'Mundo',
      recipients: { targets: [], group_ids: [], role_ids: [], user_ids: [] }
    }).error
  );
  assert.ok(
    validateRuleInput({
      name: 'Sin canales',
      event_type: 'ticket_created',
      title_template: 'Hola',
      message_template: 'Mundo',
      recipients: { targets: ['admins'] },
      channel_in_app: false,
      channel_email: false
    }).error
  );
});

test('matchesConditions evalúa tipo, prioridad, estado y grupo correctamente', () => {
  const ticket = { type: 'incident', priority: 'high', status: 'open', group_id: 3 };

  assert.equal(matchesConditions({}, ticket), true);
  assert.equal(matchesConditions({ ticket_types: ['incident'], priorities: ['high'] }, ticket), true);
  assert.equal(matchesConditions({ ticket_types: ['requirement'] }, ticket), false);
  assert.equal(matchesConditions({ priorities: ['low', 'medium'] }, ticket), false);
  assert.equal(matchesConditions({ statuses: ['open', 'in-progress'], group_ids: [3, 5] }, ticket), true);
  assert.equal(matchesConditions({ group_ids: [9] }, ticket), false);
});

test('renderTemplate reemplaza variables conocidas y conserva texto seguro', () => {
  const vars = buildTemplateVars(
    { id: 42, title: 'Falla de red', status: 'in-progress', priority: 'high', type: 'incident', category: 'Redes' },
    { changes: 'Estado: Abierto → En proceso', group_name: 'Infraestructura' }
  );

  const rendered = renderTemplate('Ticket #{{ticket_id}} ({{priority}}) - {{ticket_title}} [{{group_name}}]', vars);
  assert.equal(rendered, 'Ticket #42 (Alta) - Falla de red [Infraestructura]');

  const withUnknown = renderTemplate('{{status}} {{desconocida}}', vars);
  assert.equal(withUnknown, 'En proceso {{desconocida}}');
});

test('buildEmailHtml escapa HTML peligroso e incluye el enlace al ticket', () => {
  const html = buildEmailHtml({
    title: 'Alerta <script>alert(1)</script>',
    message: 'Línea 1\nLínea 2',
    ticketId: 15,
    portalUrl: 'http://localhost:5173'
  });

  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('&lt;script&gt;'), true);
  assert.equal(html.includes('http://localhost:5173/tickets/15'), true);
});
