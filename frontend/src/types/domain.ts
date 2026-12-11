import type { UserRole } from '../lib/auth';
import type { Category } from '../lib/categories';
import type { SlaStatus } from '../lib/sla';
import type { TicketStatus } from '../lib/ticketStatus';
import type { TicketType } from '../lib/ticketTypes';

export interface Ticket {
  id: number;
  title: string;
  description: string;
  status: TicketStatus;
  priority: string | null;
  type: TicketType;
  group_id: number | null;
  group_name: string | null;
  sla_status: SlaStatus | null;
  created_at: string;
  category?: Category | null;
  subcategory?: string | null;
  sla_response_due?: string | null;
  sla_resolution_due?: string | null;
  updated_at?: string;
  user_id?: number;
  user_email?: string;
  technician_id?: number | null;
  technician_email?: string | null;
  seen?: number | boolean;
}

export interface Comment {
  id: number;
  content: string;
  created_at: string;
  user_id: number;
  email: string;
}

export interface Group {
  id: number;
  name: string;
  description?: string | null;
  is_default?: number;
  created_at?: string;
  technicians?: { id: number; email: string }[];
}

export interface User {
  id: number;
  email: string;
  role: UserRole;
  created_at: string;
  groups?: Group[];
}

export interface TicketHistoryEntry {
  id: number;
  action: string;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
  email: string;
}

export interface SlaPolicy {
  priority: string;
  response_hours: number;
  resolution_hours: number;
}

export interface SlaTimeRange {
  start: string;
  end: string;
}

export interface SlaDaySchedule {
  enabled: boolean;
  ranges: SlaTimeRange[];
}

export type SlaWeeklySchedule = Record<string, SlaDaySchedule>;

export interface SlaHoliday {
  id: number;
  holiday_date: string;
  name: string;
  recurring: boolean;
}

export interface SlaCalendarConfig {
  business_hours_enabled: boolean;
  exclude_holidays: boolean;
  timezone: string;
  weekly_schedule: SlaWeeklySchedule;
  holidays: SlaHoliday[];
}

export interface NotificationRecipients {
  targets: string[];
  group_ids: number[];
  role_ids: number[];
  user_ids: number[];
}

export interface NotificationConditions {
  ticket_types: string[];
  priorities: string[];
  statuses: string[];
  group_ids: number[];
}

export interface NotificationRule {
  id: number;
  code: string;
  name: string;
  description: string | null;
  event_type: string;
  title_template: string;
  message_template: string;
  recipients: NotificationRecipients;
  conditions: NotificationConditions;
  channel_in_app: boolean;
  channel_email: boolean;
  allow_self: boolean;
  is_active: boolean;
  is_system: boolean;
  created_by: number | null;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationCatalogItem {
  code: string;
  label: string;
  description: string;
}

export interface NotificationVariableOption {
  key: string;
  token: string;
  label: string;
  sample: string;
}

export interface NotificationOptions {
  events: NotificationCatalogItem[];
  targets: NotificationCatalogItem[];
  variables: NotificationVariableOption[];
  groups: { id: number; name: string }[];
  roles: { id: number; name: string; code: string; is_active: boolean }[];
  users: { id: number; email: string; role: string }[];
  mail_configured: boolean;
}
