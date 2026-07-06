import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ApiService, JobTag, Worklog, Invoice } from '../../services/api.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  // Worklog signals
  jobTags = signal<JobTag[]>([]);
  worklogs = signal<Worklog[]>([]);
  jobTagsError = signal<string | null>(null);
  formError = signal<string | null>(null);
  successMessage = signal<string | null>(null);
  loading = signal(false);

  // ✅ Invoice signals
  invoices = signal<Invoice[]>([]);
  invoicesLoading = signal(false);
  invoiceSearchTerm = '';

  form = {
    date: new Date().toISOString().slice(0, 10),
    hours: '',
    job_tag_id: '',
    description: '',
  };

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

  // ✅ Load invoices from backend
  loadInvoices() {
    this.invoicesLoading.set(true);
    this.api.listInvoices(this.invoiceSearchTerm).subscribe({
      next: (res) => {
        this.invoices.set(res.results || []);
        this.invoicesLoading.set(false);
      },
      error: () => {
        this.invoices.set([]);
        this.invoicesLoading.set(false);
      },
    });
  }

  // ✅ Search invoices
  searchInvoices() {
    this.loadInvoices();
  }

  // ✅ Edit invoice
  editInvoice(id: number) {
    this.router.navigate(['/invoice'], { queryParams: { edit: id } });
  }

  // ✅ Delete invoice
  deleteInvoice(id: number, invoiceNumber: string) {
    if (!confirm(`Delete invoice ${invoiceNumber}? This cannot be undone.`)) return;
    this.api.deleteInvoice(id).subscribe({
      next: () => {
        this.invoices.update(list => list.filter(inv => inv.id !== id));
      },
      error: () => alert('Failed to delete invoice'),
    });
  }

  onSubmit() {
    this.formError.set(null);
    this.successMessage.set(null);
    this.loading.set(true);

    this.api
      .createWorklog({
        hours: parseFloat(this.form.hours),
        job_tag_id: parseInt(this.form.job_tag_id, 10),
        description: this.form.description,
        date: this.form.date,
      })
      .subscribe({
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

  openQuotation() {
    this.router.navigate(['/quotation']);
  }

  openInvoice() {
    this.router.navigate(['/invoice']);
  }

  logout() {
    this.auth.logout();
  }

  // ✅ Format currency
  formatAmount(amount: number, currency: string = '₹'): string {
    return currency + parseFloat(amount?.toString() || '0')
      .toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // ✅ Invoice status
  getInvoiceStatus(inv: Invoice): string {
    const balance = (inv.total || 0) - (inv.amount_paid || 0);
    if (balance <= 0) return 'PAID';
    if (inv.due_date && new Date(inv.due_date) < new Date()) return 'OVERDUE';
    return 'PENDING';
  }
}