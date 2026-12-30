import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login';
import { adminRoleGuard } from './guards/admin-role.guard';
import { authSessionGuard } from './guards/auth-session.guard';
import { dataManagementAccessGuard } from './guards/data-management-access.guard';
import { formerAirportLink } from './shared/airport-sections/airport-views';

// Public pages (no sign-in): home, members, pilots-lounge, atc-lounge, documents, airports, charts and sceneries (old addresses), live-traffic, contacts, privacy-policy, upload-file (opened from a QR code), login, login/ivao (IVAO's log-in page comes back here), forgot-password, set-password.
// Signed-in pages: profile-settings (any user), data-management (+ its pages, by access code; atc-session-lookup is one of them) and the admin pages (admins).
// Keep the public list in sync with AdminAuthService.isPublicRoute.
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },

  {
    path: 'home',
    loadComponent: () => import('./pages/home/home').then((m) => m.HomeComponent),
  },
  {
    path: 'members',
    loadComponent: () => import('./pages/members/members').then((m) => m.MembersComponent),
  },
  {
    path: 'pilots-lounge',
    loadComponent: () => import('./pages/pilots-lounge/pilots-lounge').then((m) => m.PilotsLoungeComponent),
  },
  {
    path: 'atc-lounge',
    loadComponent: () => import('./pages/atc-lounge/atc-lounge').then((m) => m.AtcLoungeComponent),
  },
  {
    path: 'documents',
    loadComponent: () => import('./pages/documents/documents').then((m) => m.DocumentsComponent),
  },
  {
    path: 'airports',
    loadComponent: () => import('./pages/airports/airports').then((m) => m.AirportsComponent),
    // The page had the tabs that the Pilot's Lounge has now: a link to one of them leads there.
    canActivate: [
      ({ queryParams, fragment }) =>
        !queryParams['view'] ||
        inject(Router).createUrlTree(['/pilots-lounge'], { queryParams: formerAirportLink(queryParams, fragment) }),
    ],
  },
  // Older addresses of what the Pilot's Lounge shows now.
  {
    path: 'charts',
    redirectTo: ({ queryParams, fragment }) =>
      inject(Router).createUrlTree(['/pilots-lounge'], { queryParams: formerAirportLink(queryParams, fragment) }),
  },
  {
    path: 'sceneries',
    redirectTo: () => inject(Router).createUrlTree(['/pilots-lounge'], { queryParams: { view: 'sceneries' } }),
  },
  {
    path: 'live-traffic',
    loadComponent: () => import('./pages/live-traffic/live-traffic').then((m) => m.LiveTrafficComponent),
  },
  {
    path: 'contacts',
    loadComponent: () => import('./pages/contacts/contacts').then((m) => m.ContactsComponent),
  },
  {
    path: 'privacy-policy',
    loadComponent: () => import('./pages/privacy-policy/privacy-policy').then((m) => m.PrivacyPolicyComponent),
  },
  {
    // Opened on a phone from the QR code of a data management upload; the token in the address is its credential.
    path: 'upload-file',
    loadComponent: () => import('./pages/upload-file/upload-file').then((m) => m.UploadFilePageComponent),
  },

  { path: 'login', component: LoginComponent },
  {
    // Registered at IVAO as the return address of the website's client ID: do not rename.
    path: 'login/ivao',
    loadComponent: () => import('./pages/login/ivao-callback/ivao-callback').then((m) => m.IvaoCallbackComponent),
  },
  {
    path: 'set-password',
    loadComponent: () => import('./pages/login/set-password/set-password').then((m) => m.SetPasswordComponent),
  },
  {
    // Not linked: only the built-in admin has a password, everybody else logs in with IVAO.
    path: 'forgot-password',
    loadComponent: () => import('./pages/login/forgot-password/forgot-password').then((m) => m.ForgotPasswordComponent),
  },

  {
    path: 'profile-settings',
    loadComponent: () => import('./pages/profile-settings/profile-settings').then((m) => m.ProfileSettingsComponent),
    canActivate: [authSessionGuard],
  },
  {
    path: 'atc-session-lookup',
    loadComponent: () =>
      import('./pages/atc-session-lookup/atc-session-lookup').then((m) => m.AtcSessionLookupComponent),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'ATC_SESSIONS' },
  },

  {
    path: 'admin-settings',
    loadComponent: () => import('./pages/menu/admin-settings/admin-settings').then((m) => m.AdminSettingsComponent),
    canActivate: [adminRoleGuard],
  },
  {
    path: 'admin/manage_integrations',
    loadComponent: () =>
      import('./pages/admin/manage_integrations/manage_integrations').then((m) => m.ManageIntegrationsComponent),
    canActivate: [adminRoleGuard],
  },
  {
    path: 'admin/manage_user',
    loadComponent: () => import('./pages/admin/manage_user/manage_user').then((m) => m.ManageUserComponent),
    canActivate: [adminRoleGuard],
  },
  {
    path: 'admin/manage_user/:loginVid',
    loadComponent: () => import('./pages/admin/manage_user/manage_user').then((m) => m.ManageUserComponent),
    canActivate: [adminRoleGuard],
  },
  {
    path: 'admin/manage_users',
    loadComponent: () => import('./pages/admin/manage_users/manage_users').then((m) => m.ManageUsersComponent),
    canActivate: [adminRoleGuard],
  },

  {
    path: 'data-management',
    loadComponent: () => import('./pages/menu/data-management/data-management').then((m) => m.DataManagementComponent),
    canActivate: [dataManagementAccessGuard],
  },
  {
    path: 'airport-parking-manage',
    loadComponent: () =>
      import('./pages/data-management/airport-parking/airport-parking-manage').then(
        (m) => m.AirportParkingManageComponent,
      ),
    canActivate: [dataManagementAccessGuard],
    // Moves made on its map that are not saved yet.
    canDeactivate: [(page: { canLeave(): boolean | Promise<boolean> }) => page.canLeave()],
    data: { manageCode: 'AIRPORT_PARKING' },
  },
  {
    path: 'airport-terminals-manage',
    loadComponent: () =>
      import('./pages/data-management/airport-terminals/airport-terminals-manage').then(
        (m) => m.AirportTerminalsManageComponent,
      ),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'AIRPORT_TERMINALS' },
  },
  {
    path: 'atc-bookings-manage',
    loadComponent: () =>
      import('./pages/data-management/atc-bookings/atc-bookings-manage').then((m) => m.AtcBookingsManageComponent),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'ATC_BOOKINGS' },
  },
  {
    path: 'charts-manage',
    loadComponent: () => import('./pages/data-management/charts/charts-manage').then((m) => m.ChartsManageComponent),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'CHARTS' },
  },
  {
    path: 'countries-manage',
    loadComponent: () =>
      import('./pages/data-management/countries/countries-manage').then((m) => m.CountriesManageComponent),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'COUNTRIES' },
  },
  {
    path: 'documents-manage',
    loadComponent: () =>
      import('./pages/data-management/documents/documents-manage').then((m) => m.DocumentsManageComponent),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'DOCUMENTS' },
  },
  {
    path: 'events-manage',
    loadComponent: () => import('./pages/data-management/events/events-manage').then((m) => m.EventsManageComponent),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'EVENTS' },
  },
  {
    path: 'members-manage',
    loadComponent: () => import('./pages/data-management/members/members-manage').then((m) => m.MembersManageComponent),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'MEMBERS' },
  },
  {
    path: 'sceneries-manage',
    loadComponent: () =>
      import('./pages/data-management/sceneries/sceneries-manage').then((m) => m.SceneriesManageComponent),
    canActivate: [dataManagementAccessGuard],
    data: { manageCode: 'SCENERIES' },
  },

  {
    path: 'todo-list',
    loadComponent: () => import('./pages/todo-list/todo-list').then((m) => m.TodoListComponent),
  },

  { path: '**', redirectTo: 'home' },
];
