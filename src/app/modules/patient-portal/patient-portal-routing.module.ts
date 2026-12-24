import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PatientDashboard } from './pages/patient-dashboard/patient-dashboard';
import { MyAppointments } from './pages/my-appointments/my-appointments';
import { MyPrescriptions } from './pages/my-prescriptions/my-prescriptions';
import { MyBills } from './pages/my-bills/my-bills';
import { MyProfile } from './pages/my-profile/my-profile';

export const patientPortalRoutes: Routes = [
  { path: 'dashboard', component: PatientDashboard, title: 'Dashboard - Cliniva' },
  { path: 'appointments', component: MyAppointments, title: 'My Appointments - Cliniva' },
  { path: 'prescriptions', component: MyPrescriptions, title: 'My Prescriptions - Cliniva' },
  { path: 'bills', component: MyBills, title: 'My Bills - Cliniva' },
  { path: 'profile', component: MyProfile, title: 'My Profile - Cliniva' },
  { path: 'privacy', title: 'Privacy - Cliniva', loadComponent: () => import('./pages/my-privacy/my-privacy').then((m) => m.MyPrivacy) },
  { path: 'help', title: 'Help - Cliniva', loadComponent: () => import('../help/help-page').then((m) => m.HelpPageComponent) },
  { path: 'my-security', title: 'My Sign-in Security - Cliniva', loadComponent: () => import('../security/my-security-page').then((m) => m.MySecurityPageComponent) },
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
];

@NgModule({
  imports: [RouterModule.forChild(patientPortalRoutes)],
  exports: [RouterModule],
})
export class PatientPortalRoutingModule {}
