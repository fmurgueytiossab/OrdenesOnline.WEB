import { GestionRepresentantesComponent } from './orders/pages/gestion-representantes/gestion-representantes';
import { ReglasResponsablesComponent } from './orders/pages/reglas-responsables/reglas-responsables';
import { GruposRepresentantesComponent } from './orders/pages/grupos-representantes/grupos-representantes';
import { MiDisponibilidadComponent } from './orders/pages/ausencias/mi-disponibilidad';
import { Routes, UrlMatcher } from '@angular/router';
import { AuthGuard } from './Auth/auth.guard';
import { ChangePasswordComponent } from './ChangePassword/ChangePassword';
import { ForgotPasswordComponent } from './ForgotPassword/ForgotPassword';
import { FormularioComponent } from './formulario/formulario';
import { LoginComponent } from './login/login';
import { ClientPortalLayoutComponent } from './orders/layouts/client-portal-layout/client-portal-layout';
import { ClientOrdersComponent } from './orders/pages/client-orders/client-orders';
import { OrderTrackingComponent } from './orders/pages/order-tracking/order-tracking';
import { ProposalReviewComponent } from './orders/pages/proposal-review/proposal-review';
import { RepresentantesAdminComponent, representantesAdminGuard } from './orders/pages/representantes-admin/representantes-admin';

const clientLoginMatcher: UrlMatcher = (segments) =>
  segments.length === 1 && segments[0].path.toLowerCase() === 'clientes'
    ? { consumed: segments }
    : null;

export const routes: Routes = [
  { path: '', redirectTo: 'Representantes', pathMatch: 'full' },

  {
    path: 'Representantes',
    component: LoginComponent,
    data: { portal: 'representantes' },
    pathMatch: 'full',
  },
  {
    path: 'Representantes/forgot-password',
    component: ForgotPasswordComponent,
    data: { portal: 'representantes' },
  },
  {
    path: 'Representantes/change-password',
    component: ChangePasswordComponent,
    data: { portal: 'representantes' },
  },
  {
    path: 'Representantes',
    component: ClientPortalLayoutComponent,
    canActivate: [AuthGuard],
    data: { portal: 'representantes' },
    children: [
      { path: 'ordenes', component: FormularioComponent },
      { path: 'administracion', component: RepresentantesAdminComponent, canActivate: [representantesAdminGuard] },
      { path: 'ausencias', component: MiDisponibilidadComponent },
      { path: 'grupos', component: GruposRepresentantesComponent, canActivate: [representantesAdminGuard] },
      { path: 'gestion-representantes', component: GestionRepresentantesComponent, canActivate: [representantesAdminGuard] },
      { path: 'reglas-responsables', component: ReglasResponsablesComponent, canActivate: [representantesAdminGuard] },
      { path: 'ausencias/registro', redirectTo: '/Representantes/administracion?tab=ausencias', pathMatch: 'full' },
      {
        path: 'cuenta/contrasena',
        component: ChangePasswordComponent,
        data: { portal: 'representantes' },
      },
    ],
  },

  {
    matcher: clientLoginMatcher,
    component: LoginComponent,
    data: { portal: 'clientes' },
  },
  {
    path: 'Clientes/forgot-password',
    component: ForgotPasswordComponent,
    data: { portal: 'clientes' },
  },
  {
    path: 'Clientes/change-password',
    component: ChangePasswordComponent,
    data: { portal: 'clientes' },
  },
  {
    path: 'Clientes/propuestas/revision',
    component: ProposalReviewComponent,
  },
  {
    path: 'Clientes',
    component: ClientPortalLayoutComponent,
    canActivate: [AuthGuard],
    data: { portal: 'clientes' },
    children: [
      { path: 'ordenes', component: ClientOrdersComponent },
      { path: 'mis-clientes', loadComponent: () => import('./orders/pages/mis-clientes/mis-clientes').then(m => m.MisClientesComponent) },
      { path: 'ausencias', component: MiDisponibilidadComponent },
      { path: 'grupos', component: GruposRepresentantesComponent, canActivate: [representantesAdminGuard] },
      { path: 'gestion-representantes', component: GestionRepresentantesComponent, canActivate: [representantesAdminGuard] },
      { path: 'reglas-responsables', component: ReglasResponsablesComponent, canActivate: [representantesAdminGuard] },
      { path: 'ausencias/registro', redirectTo: '/Clientes/administracion?tab=ausencias', pathMatch: 'full' },
      { path: 'seguimiento', component: OrderTrackingComponent },
      { path: 'administracion', component: RepresentantesAdminComponent, canActivate: [representantesAdminGuard] },
      {
        path: 'cuenta/contrasena',
        component: ChangePasswordComponent,
        data: { portal: 'clientes' },
      },
    ],
  },

  { path: 'ordenes/representantes', redirectTo: 'Representantes/ordenes', pathMatch: 'full' },
  { path: 'ordenes/clientes', redirectTo: 'Clientes/ordenes', pathMatch: 'full' },
  { path: 'seguimiento', redirectTo: 'Clientes/seguimiento', pathMatch: 'full' },
  { path: 'formulario', redirectTo: 'Representantes/ordenes', pathMatch: 'full' },
  { path: 'forgot-password', redirectTo: 'Representantes/forgot-password', pathMatch: 'full' },
  { path: 'change-password', redirectTo: 'Representantes/change-password', pathMatch: 'full' },
  { path: '**', redirectTo: 'Representantes' },
];
