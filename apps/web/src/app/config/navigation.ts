import {
  Activity,
  Bell,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  HeartPulse,
  Home,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  Mail,
  ScrollText,
  Server,
  ShieldCheck,
  Stethoscope,
  Target,
  UserCircle,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Role } from '@/types/auth';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Matches only the exact path (for portal index routes). */
  end?: boolean;
  /** Extra words the command palette matches on. */
  keywords?: string;
}

export interface NavGroup {
  /** Omitted for the first, ungrouped block. */
  label?: string;
  items: NavItem[];
}

/**
 * Role-aware navigation. Hiding a link is a convenience only; the API authorizes every request. Each role sees only
 * the destinations its portal routes define.
 */
export const NAVIGATION_GROUPS: Record<Role, NavGroup[]> = {
  PATIENT: [
    {
      items: [
        { label: 'Home', to: '/patient', icon: Home, end: true, keywords: 'dashboard overview onboarding' },
        { label: 'My tasks', to: '/patient/tasks', icon: ListChecks, keywords: 'to do' },
        { label: 'My care plans', to: '/patient/care-plans', icon: HeartPulse, keywords: 'plan' },
        { label: 'My goals', to: '/patient/goals', icon: Target },
        { label: 'My care team', to: '/patient/care-team', icon: Users, keywords: 'clinician doctor' },
      ],
    },
    {
      label: 'You',
      items: [
        { label: 'Consent & privacy', to: '/patient/consent', icon: FileCheck2, keywords: 'withdraw agree' },
        { label: 'My profile', to: '/patient/profile', icon: UserCircle, keywords: 'phone language contact' },
        { label: 'Notifications', to: '/patient/notifications', icon: Bell, keywords: 'updates inbox' },
      ],
    },
  ],
  CLINICIAN: [
    { items: [{ label: 'Dashboard', to: '/clinician', icon: LayoutDashboard, end: true, keywords: 'home' }] },
    {
      label: 'Patient care',
      items: [
        { label: 'Assigned patients', to: '/clinician/patients', icon: Users, keywords: 'patient list' },
        { label: 'Care plans', to: '/clinician/care-plans', icon: HeartPulse, keywords: 'goals tasks' },
        { label: 'Onboarding status', to: '/clinician/onboarding', icon: ClipboardCheck, keywords: 'reviews' },
      ],
    },
    {
      label: 'Updates',
      items: [
        { label: 'Activity', to: '/clinician/activity', icon: Activity, keywords: 'history' },
        { label: 'Notifications', to: '/clinician/notifications', icon: Bell, keywords: 'inbox' },
      ],
    },
  ],
  COORDINATOR: [
    { items: [{ label: 'Dashboard', to: '/coordinator', icon: LayoutDashboard, end: true, keywords: 'home' }] },
    {
      label: 'Onboarding',
      items: [
        { label: 'Onboarding queue', to: '/coordinator/onboarding', icon: ClipboardList, keywords: 'review activate' },
        { label: 'Invitations', to: '/coordinator/invitations', icon: UserPlus, keywords: 'invite' },
      ],
    },
    {
      label: 'Patients',
      items: [
        { label: 'Patients', to: '/coordinator/patients', icon: Users, keywords: 'directory' },
        { label: 'Care team assignments', to: '/coordinator/care-team', icon: Stethoscope, keywords: 'assign' },
      ],
    },
    {
      label: 'Updates',
      items: [
        { label: 'Activity', to: '/coordinator/activity', icon: Activity, keywords: 'history' },
        { label: 'Notifications', to: '/coordinator/notifications', icon: Bell, keywords: 'inbox' },
      ],
    },
  ],
  ADMIN: [
    { items: [{ label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true, keywords: 'home overview' }] },
    {
      label: 'People',
      items: [
        { label: 'Users & roles', to: '/admin/users', icon: Users, keywords: 'accounts members disable' },
        { label: 'Organizations', to: '/admin/organizations', icon: Building2 },
        { label: 'Invitations', to: '/admin/invitations', icon: UserPlus, keywords: 'invite' },
      ],
    },
    {
      label: 'Governance',
      items: [
        { label: 'Consent documents', to: '/admin/consent-documents', icon: ShieldCheck, keywords: 'publish version' },
        { label: 'Audit events', to: '/admin/audit', icon: ScrollText, keywords: 'log security' },
      ],
    },
    {
      label: 'Operations',
      items: [
        { label: 'System health', to: '/admin/health', icon: Server, keywords: 'medplum fhir outbox retry status' },
        { label: 'Notification delivery', to: '/admin/notifications', icon: Mail, keywords: 'email' },
      ],
    },
  ],
};

/** Flat list (used by tests, the command palette and breadcrumbs). */
export const NAVIGATION: Record<Role, NavItem[]> = Object.fromEntries(
  Object.entries(NAVIGATION_GROUPS).map(([role, groups]) => [role, groups.flatMap((g) => g.items)]),
) as Record<Role, NavItem[]>;

/** Mobile bottom bar for the patient portal: the most frequent destinations. */
export const PATIENT_BOTTOM_NAV = ['/patient', '/patient/tasks', '/patient/care-plans', '/patient/consent'];

/** Roles whose portal includes a personal notifications inbox. */
export const INBOX_PATH: Partial<Record<Role, string>> = {
  PATIENT: '/patient/notifications',
  CLINICIAN: '/clinician/notifications',
  COORDINATOR: '/coordinator/notifications',
};

export const ROLE_LABEL: Record<Role, string> = {
  PATIENT: 'Patient',
  CLINICIAN: 'Clinician',
  COORDINATOR: 'Care coordinator',
  ADMIN: 'Administrator',
};

export const PORTAL_LABEL: Record<Role, string> = {
  PATIENT: 'My health',
  CLINICIAN: 'Clinical workspace',
  COORDINATOR: 'Care coordination',
  ADMIN: 'Administration',
};

/** The navigation entry that owns a pathname (longest matching prefix). */
export function navItemFor(role: Role, pathname: string): NavItem | undefined {
  return NAVIGATION[role]
    .filter((i) => (i.end ? pathname === i.to : pathname === i.to || pathname.startsWith(`${i.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

/** "My tasks" → "Tasks": the bottom bar is narrow and every item is already the patient's own. */
export function shortLabel(label: string): string {
  const short = label.replace(/^My /, '');
  return short.charAt(0).toUpperCase() + short.slice(1);
}
