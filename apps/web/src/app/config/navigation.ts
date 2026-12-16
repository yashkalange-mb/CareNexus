import {
  Activity,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  HeartPulse,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  Mail,
  ScrollText,
  ShieldCheck,
  Stethoscope,
  Target,
  UserCircle,
  UserPlus,
  Users,
  Bell,
  Building2,
  Server,
} from 'lucide-react';
import type { Role } from '@/types/auth';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Matches only the exact path (for portal index routes). */
  end?: boolean;
}

/** Role-aware navigation. Hiding a link is a convenience; the API authorizes every request. */
export const NAVIGATION: Record<Role, NavItem[]> = {
  PATIENT: [
    { label: 'Dashboard', to: '/patient', icon: LayoutDashboard, end: true },
    { label: 'My profile', to: '/patient/profile', icon: UserCircle },
    { label: 'My care plans', to: '/patient/care-plans', icon: HeartPulse },
    { label: 'My goals', to: '/patient/goals', icon: Target },
    { label: 'My tasks', to: '/patient/tasks', icon: ListChecks },
    { label: 'My care team', to: '/patient/care-team', icon: Users },
    { label: 'Consent & privacy', to: '/patient/consent', icon: FileCheck2 },
    { label: 'Notifications', to: '/patient/notifications', icon: Bell },
  ],
  CLINICIAN: [
    { label: 'Dashboard', to: '/clinician', icon: LayoutDashboard, end: true },
    { label: 'Assigned patients', to: '/clinician/patients', icon: Users },
    { label: 'Care plans', to: '/clinician/care-plans', icon: HeartPulse },
    { label: 'Onboarding reviews', to: '/clinician/onboarding', icon: ClipboardCheck },
    { label: 'Activity', to: '/clinician/activity', icon: Activity },
    { label: 'Notifications', to: '/clinician/notifications', icon: Bell },
  ],
  COORDINATOR: [
    { label: 'Dashboard', to: '/coordinator', icon: LayoutDashboard, end: true },
    { label: 'Onboarding queue', to: '/coordinator/onboarding', icon: ClipboardList },
    { label: 'Invitations', to: '/coordinator/invitations', icon: UserPlus },
    { label: 'Patients', to: '/coordinator/patients', icon: Users },
    { label: 'Care team assignments', to: '/coordinator/care-team', icon: Stethoscope },
    { label: 'Activity', to: '/coordinator/activity', icon: Activity },
    { label: 'Notifications', to: '/coordinator/notifications', icon: Bell },
  ],
  ADMIN: [
    { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true },
    { label: 'Users & roles', to: '/admin/users', icon: Users },
    { label: 'Organizations', to: '/admin/organizations', icon: Building2 },
    { label: 'Invitations', to: '/admin/invitations', icon: UserPlus },
    { label: 'Consent documents', to: '/admin/consent-documents', icon: ShieldCheck },
    { label: 'Notification delivery', to: '/admin/notifications', icon: Mail },
    { label: 'Audit events', to: '/admin/audit', icon: ScrollText },
    { label: 'System health', to: '/admin/health', icon: Server },
  ],
};

export const ROLE_LABEL: Record<Role, string> = {
  PATIENT: 'Patient',
  CLINICIAN: 'Clinician',
  COORDINATOR: 'Care coordinator',
  ADMIN: 'Administrator',
};
