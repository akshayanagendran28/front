import { Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';
import { AdminDashboardComponent } from './pages/admin-dashboard/admin-dashboard.component';
import { QuotationComponent } from './pages/quotation/quotation.component';
import { InvoiceComponent } from './pages/invoice/invoice.component';   // ✅ ADDED
import { authGuard } from './guards/auth.guard';
import { adminGuard } from './guards/admin.guard';
import { workerGuard } from './guards/worker.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard, workerGuard] },
  { path: 'admin', component: AdminDashboardComponent, canActivate: [authGuard, adminGuard] },
  { path: 'quotation', component: QuotationComponent, canActivate: [authGuard] },
  { path: 'invoice', component: InvoiceComponent, canActivate: [authGuard] },  // ✅ ADDED GUARD
  { path: '**', redirectTo: 'dashboard' },
];