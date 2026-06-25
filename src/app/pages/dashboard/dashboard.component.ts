import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ApiService, JobTag, Worklog } from '../../services/api.service';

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

  // ✅ Navigate to Quotation generator
  openQuotation() {
    this.router.navigate(['/quotation']);
  }

  // ✅ Navigate to Invoice generator (NEW)
  openInvoice() {
    this.router.navigate(['/invoice']);
  }

  logout() {
    this.auth.logout();
  }
}