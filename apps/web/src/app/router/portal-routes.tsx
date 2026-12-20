import { Outlet, type RouteObject } from 'react-router';
import type { Role } from '@/types/auth';
import type { PatientProfile } from '@/types/patients';
import { RequireRole } from './guards';
import { lazyNamed } from './lazy';

// Route-level code splitting: each feature module loads the first time one of its pages is opened, so a patient
// never downloads the administrator portal (and vice versa). The shell renders the Suspense fallback.
const admin = () => import('@/features/admin/admin-pages');
const AuditPage = lazyNamed(admin, 'AuditPage');
const NotificationStatusPage = lazyNamed(admin, 'NotificationStatusPage');
const OrganizationsPage = lazyNamed(admin, 'OrganizationsPage');
const SystemHealthPage = lazyNamed(admin, 'SystemHealthPage');
const ConsentDocumentsPage = lazyNamed(() => import('@/features/admin/consent-documents-page'), 'ConsentDocumentsPage');
const UsersPage = lazyNamed(() => import('@/features/admin/users-page'), 'UsersPage');
const CarePlanDetailPage = lazyNamed(() => import('@/features/care-plans/care-plan-detail-page'), 'CarePlanDetailPage');
const ClinicianCarePlansPage = lazyNamed(
  () => import('@/features/care-plans/clinician-care-plans-page'),
  'ClinicianCarePlansPage',
);
const PatientCarePlansTab = lazyNamed(() => import('@/features/care-plans/patient-care-plans-tab'), 'PatientCarePlansTab');
const patientPlans = () => import('@/features/care-plans/patient-plan-pages');
const MyCarePlansPage = lazyNamed(patientPlans, 'MyCarePlansPage');
const MyGoalsPage = lazyNamed(patientPlans, 'MyGoalsPage');
const MyTasksPage = lazyNamed(patientPlans, 'MyTasksPage');
const MyCareTeamPage = lazyNamed(() => import('@/features/care-team/my-care-team-page'), 'MyCareTeamPage');
const ConsentPrivacyPage = lazyNamed(() => import('@/features/consent/consent-privacy-page'), 'ConsentPrivacyPage');
const PatientConsentTab = lazyNamed(() => import('@/features/consent/patient-consent-tab'), 'PatientConsentTab');
const ActivityPage = lazyNamed(() => import('@/features/dashboard/activity-feed'), 'ActivityPage');
const PatientHome = lazyNamed(() => import('@/features/dashboard/patient-dashboard'), 'PatientHome');
const staffDashboards = () => import('@/features/dashboard/staff-dashboards');
const AdminDashboard = lazyNamed(staffDashboards, 'AdminDashboard');
const ClinicianDashboard = lazyNamed(staffDashboards, 'ClinicianDashboard');
const CoordinatorDashboard = lazyNamed(staffDashboards, 'CoordinatorDashboard');
const InvitationsPage = lazyNamed(() => import('@/features/invitations/invitations-page'), 'InvitationsPage');
const NotificationsPage = lazyNamed(() => import('@/features/notifications/notifications-page'), 'NotificationsPage');
const ClinicianOnboardingPage = lazyNamed(
  () => import('@/features/onboarding/clinician-onboarding-page'),
  'ClinicianOnboardingPage',
);
const OnboardingCasePage = lazyNamed(() => import('@/features/onboarding/onboarding-case-page'), 'OnboardingCasePage');
const OnboardingQueuePage = lazyNamed(() => import('@/features/onboarding/onboarding-queue-page'), 'OnboardingQueuePage');
const MyProfilePage = lazyNamed(() => import('@/features/patients/my-profile-page'), 'MyProfilePage');
const PatientDetailsPage = lazyNamed(() => import('@/features/patients/patient-details-page'), 'PatientDetailsPage');
const PatientDirectoryPage = lazyNamed(() => import('@/features/patients/patient-directory-page'), 'PatientDirectoryPage');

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
  render: (p: PatientProfile) => <PatientConsentTab patientId={p.id} />,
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
          description="Patients you are assigned to care for. Only your active care-team assignments appear here."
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
          careTeamFocus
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
