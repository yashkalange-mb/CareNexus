import { Outlet, type RouteObject } from 'react-router';
import { AuditPage, NotificationStatusPage, OrganizationsPage, SystemHealthPage } from '@/features/admin/admin-pages';
import { ConsentDocumentsPage } from '@/features/admin/consent-documents-page';
import { UsersPage } from '@/features/admin/users-page';
import { CarePlanDetailPage } from '@/features/care-plans/care-plan-detail-page';
import { ClinicianCarePlansPage } from '@/features/care-plans/clinician-care-plans-page';
import { PatientCarePlansTab } from '@/features/care-plans/patient-care-plans-tab';
import { MyCarePlansPage, MyGoalsPage, MyTasksPage } from '@/features/care-plans/patient-plan-pages';
import { MyCareTeamPage } from '@/features/care-team/my-care-team-page';
import { ConsentPrivacyPage } from '@/features/consent/consent-privacy-page';
import { PatientConsentTab } from '@/features/consent/patient-consent-tab';
import { ActivityPage } from '@/features/dashboard/activity-feed';
import { PatientHome } from '@/features/dashboard/patient-dashboard';
import { AdminDashboard, ClinicianDashboard, CoordinatorDashboard } from '@/features/dashboard/staff-dashboards';
import { InvitationsPage } from '@/features/invitations/invitations-page';
import { NotificationsPage } from '@/features/notifications/notifications-page';
import { ClinicianOnboardingPage } from '@/features/onboarding/clinician-onboarding-page';
import { OnboardingCasePage } from '@/features/onboarding/onboarding-case-page';
import { OnboardingQueuePage } from '@/features/onboarding/onboarding-queue-page';
import { MyProfilePage } from '@/features/patients/my-profile-page';
import { PatientDetailsPage } from '@/features/patients/patient-details-page';
import { PatientDirectoryPage } from '@/features/patients/patient-directory-page';
import type { Role } from '@/types/auth';
import { RequireRole } from './guards';

const portal = (role: Role, path: string, children: RouteObject[]): RouteObject => ({
  path,
  element: (
    <RequireRole role={role}>
      <Outlet />
    </RequireRole>
  ),
  children,
});

const consentTab = {
  value: 'consent',
  label: 'Consent',
  render: (p: { id: string }) => <PatientConsentTab patientId={p.id} />,
};

/** Role portals. Each subtree is guarded for navigation only; the API authorizes every request independently. */
export const portalRoutes: RouteObject[] = [
  portal('PATIENT', '/patient', [
    { index: true, element: <PatientHome /> },
    { path: 'profile', element: <MyProfilePage /> },
    { path: 'care-plans', element: <MyCarePlansPage /> },
    {
      path: 'care-plans/:id',
      element: <CarePlanDetailPage breadcrumbs={[{ label: 'My care plans', to: '/patient/care-plans' }]} />,
    },
    { path: 'goals', element: <MyGoalsPage /> },
    { path: 'tasks', element: <MyTasksPage /> },
    { path: 'care-team', element: <MyCareTeamPage /> },
    { path: 'consent', element: <ConsentPrivacyPage /> },
    { path: 'notifications', element: <NotificationsPage /> },
  ]),
  portal('CLINICIAN', '/clinician', [
    { index: true, element: <ClinicianDashboard /> },
    {
      path: 'patients',
      element: (
        <PatientDirectoryPage
          basePath="/clinician/patients"
          title="Assigned patients"
          description="Patients you are assigned to care for."
        />
      ),
    },
    {
      path: 'patients/:id',
      element: (
        <PatientDetailsPage
          basePath="/clinician/patients"
          extraTabs={[
            {
              value: 'care-plans',
              label: 'Care plans',
              render: (p) => <PatientCarePlansTab profile={p} linkBase="/clinician/care-plans" />,
            },
            consentTab,
          ]}
        />
      ),
    },
    { path: 'care-plans', element: <ClinicianCarePlansPage /> },
    {
      path: 'care-plans/:id',
      element: <CarePlanDetailPage breadcrumbs={[{ label: 'Care plans', to: '/clinician/care-plans' }]} />,
    },
    { path: 'onboarding', element: <ClinicianOnboardingPage /> },
    { path: 'activity', element: <ActivityPage patientLinkBase="/clinician/patients" /> },
    { path: 'notifications', element: <NotificationsPage /> },
  ]),
  portal('COORDINATOR', '/coordinator', [
    { index: true, element: <CoordinatorDashboard /> },
    { path: 'onboarding', element: <OnboardingQueuePage /> },
    { path: 'onboarding/:id', element: <OnboardingCasePage /> },
    { path: 'invitations', element: <InvitationsPage /> },
    { path: 'patients', element: <PatientDirectoryPage basePath="/coordinator/patients" /> },
    { path: 'patients/:id', element: <PatientDetailsPage basePath="/coordinator/patients" extraTabs={[consentTab]} /> },
    {
      path: 'care-team',
      element: (
        <PatientDirectoryPage
          basePath="/coordinator/patients"
          title="Care team assignments"
          description="Each patient's current care team. Open a patient and use the Care team tab to assign or end assignments."
        />
      ),
    },
    { path: 'activity', element: <ActivityPage patientLinkBase="/coordinator/patients" /> },
    { path: 'notifications', element: <NotificationsPage /> },
  ]),
  portal('ADMIN', '/admin', [
    { index: true, element: <AdminDashboard /> },
    { path: 'users', element: <UsersPage /> },
    { path: 'organizations', element: <OrganizationsPage /> },
    { path: 'invitations', element: <InvitationsPage /> },
    { path: 'consent-documents', element: <ConsentDocumentsPage /> },
    { path: 'notifications', element: <NotificationStatusPage /> },
    { path: 'audit', element: <AuditPage /> },
    { path: 'health', element: <SystemHealthPage /> },
  ]),
];
