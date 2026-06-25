import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService, Worklog, JobTag, Invoice } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.css',
})
export class AdminDashboardComponent implements OnInit {
  // ✅ THESE ARE THE SIGNALS THE HTML NEEDS
  errorMessage = signal<string | null>(null);
  successMessage = signal<string | null>(null);
  jobTagsError = signal<string | null>(null);
  formError = signal<string | null>(null);
  loading = signal(false);
  loadingInvoices = signal(false);

  jobTags = signal<JobTag[]>([]);
  worklogs = signal<Worklog[]>([]);
  invoices = signal<Invoice[]>([]);

  editingId = signal<number | null>(null);
  editForm: any = { hours: 0, job_tag_id: null, description: '' };

  form = {
    date: new Date().toISOString().slice(0, 10),
    hours: '',
    job_tag_id: '',
    description: '',
  };

  filterUser = '';
  filterJob = '';
  invoiceSearchTerm = '';

  // Computed signals
  filteredWorklogs = computed(() => {
    let logs = this.worklogs();
    if (this.filterUser) logs = logs.filter(l => (l.user_name || l.username) === this.filterUser);
    if (this.filterJob) logs = logs.filter(l => String(l.job_tag_id) === String(this.filterJob));
    return logs;
  });

  totalHours = computed(() => this.worklogs().reduce((sum, w) => sum + w.hours, 0).toFixed(1));
  weekHours = computed(() => {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    return this.worklogs().filter(log => new Date(log.date) >= weekAgo).reduce((sum, log) => sum + log.hours, 0).toFixed(1);
  });
  activeUsers = computed(() => {
    const users = new Set<string>();
    this.worklogs().forEach(l => { if (l.user_name || l.username) users.add(l.user_name || l.username || ''); });
    return users.size;
  });
  userHours = computed(() => {
    const map = new Map<string, number>();
    this.worklogs().forEach(l => {
      const name = l.user_name || l.username || 'Unknown';
      map.set(name, (map.get(name) || 0) + l.hours);
    });
    const arr = Array.from(map.entries()).map(([name, hours]) => ({ name, hours, percent: 0 }));
    const max = Math.max(...arr.map(a => a.hours), 1);
    return arr.map(a => ({ ...a, percent: (a.hours / max) * 100 })).sort((a, b) => b.hours - a.hours);
  });
  jobDistribution = computed(() => {
    const map = new Map<string, number>();
    let total = 0;
    this.worklogs().forEach(l => {
      const name = l.job_tag_name || `Job #${l.job_tag_id}`;
      map.set(name, (map.get(name) || 0) + l.hours);
      total += l.hours;
    });
    if (total === 0) return [];
    const colors = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16'];
    let idx = 0;
    return Array.from(map.entries())
      .map(([name, hours]) => ({ name, hours, percent: Math.round((hours / total) * 100), color: colors[idx++ % colors.length] }))
      .sort((a, b) => b.hours - a.hours);
  });
  uniqueUsers = computed(() => Array.from(new Set(this.worklogs().map(l => l.user_name || l.username).filter((n): n is string => !!n))));
  allJobTags = computed(() => this.jobTags());
  filteredInvoices = computed(() => {
    const term = this.invoiceSearchTerm.toLowerCase().trim();
    if (!term) return this.invoices();
    return this.invoices().filter(i => i.invoice_number.toLowerCase().includes(term) || i.customer_name.toLowerCase().includes(term));
  });
  totalInvoiceValue = computed(() => {
    const total = this.invoices().reduce((sum, inv) => sum + (inv.total || 0), 0);
    return `${this.invoices()[0]?.currency || '₹'} ${total.toFixed(2)}`;
  });
  uniqueCustomers = computed(() => {
    const customers = new Set<string>();
    this.invoices().forEach(inv => customers.add(inv.customer_name));
    return customers.size;
  });

  constructor(
    public auth: AuthService,
    private api: ApiService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadJobTags();
    this.loadWorklogs();
    this.loadInvoices();
  }

  loadJobTags() {
    this.api.getJobTags().subscribe({
      next: (tags) => this.jobTags.set(tags),
      error: () => this.jobTagsError.set('Failed to load job tags'),
    });
  }

  loadWorklogs() {
    this.api.getWorklogs().subscribe({
      next: (res) => this.worklogs.set(res.results || []),
      error: () => {},
    });
  }

  onSubmit() {
    this.formError.set(null);
    this.successMessage.set(null);
    this.loading.set(true);
    this.api.createWorklog({
      hours: parseFloat(this.form.hours),
      job_tag_id: parseInt(this.form.job_tag_id, 10),
      description: this.form.description,
      date: this.form.date,
    }).subscribe({
      next: () => {
        this.loading.set(false);
        this.successMessage.set('Work hours logged successfully!');
        this.form.hours = '';
        this.form.job_tag_id = '';
        this.form.description = '';
        this.form.date = new Date().toISOString().slice(0, 10);
        this.loadWorklogs();
        setTimeout(() => this.successMessage.set(null), 3000);
      },
      error: (err) => {
        this.loading.set(false);
        this.formError.set(err.error?.detail || 'Failed to save worklog');
      },
    });
  }

  startEdit(log: Worklog) {
    this.editingId.set(log.id);
    this.editForm = { hours: log.hours, job_tag_id: log.job_tag_id, description: log.description || '' };
  }

  cancelEdit() { this.editingId.set(null); }

  saveEdit(log: Worklog) {
    this.api.updateWorklog(log.id, {
      hours: parseFloat(this.editForm.hours),
      job_tag_id: parseInt(this.editForm.job_tag_id, 10),
      description: this.editForm.description
    }).subscribe({
      next: () => {
        this.successMessage.set('Worklog updated!');
        this.editingId.set(null);
        this.loadWorklogs();
        setTimeout(() => this.successMessage.set(null), 3000);
      },
      error: (err) => {
        this.formError.set(err.error?.detail || 'Failed to update');
        setTimeout(() => this.formError.set(null), 3000);
      }
    });
  }

  deleteLog(log: Worklog) {
    if (!confirm('Delete this worklog?')) return;
    this.api.deleteWorklog(log.id).subscribe({
      next: () => {
        this.successMessage.set('Worklog deleted');
        this.loadWorklogs();
        setTimeout(() => this.successMessage.set(null), 3000);
      },
      error: (err) => {
        this.formError.set(err.error?.detail || 'Failed to delete');
        setTimeout(() => this.formError.set(null), 3000);
      }
    });
  }

  applyFilter() {}

  loadInvoices() {
    this.loadingInvoices.set(true);
    this.api.listInvoices().subscribe({
      next: (res) => {
        this.invoices.set(res.results || []);
        this.loadingInvoices.set(false);
      },
      error: (err) => {
        console.error('Failed to load invoices:', err);
        this.loadingInvoices.set(false);
      }
    });
  }

  filterInvoices() {}

  viewInvoice(inv: Invoice) {
    this.router.navigate(['/invoice'], { queryParams: { view: inv.id } });
  }

  editInvoice(inv: Invoice) {
    this.router.navigate(['/invoice'], { queryParams: { edit: inv.id } });
  }

  deleteInvoice(inv: Invoice) {
    if (!confirm(`Delete invoice ${inv.invoice_number}?`)) return;
    this.api.deleteInvoice(inv.id!).subscribe({
      next: () => {
        this.successMessage.set(`Invoice ${inv.invoice_number} deleted`);
        this.loadInvoices();
        setTimeout(() => this.successMessage.set(null), 3000);
      },
      error: (err) => {
        this.formError.set(err.error?.detail || 'Failed to delete invoice');
        setTimeout(() => this.formError.set(null), 3000);
      }
    });
  }

  openQuotation() { this.router.navigate(['/quotation']); }
  openInvoice() { this.router.navigate(['/invoice']); }

  exportCSV() {
    this.api.exportWorklogs().subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `worklogs_${new Date().toISOString().slice(0, 10)}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err) => console.error('Export failed:', err)
    });
  }

  logout() { this.auth.logout(); }
}