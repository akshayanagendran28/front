import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpClientModule } from '@angular/common/http';

interface LineItem {
  description: string;
  hours: number;
  rate: number;
  amount: number;
}

interface Quotation {
  company_name: string;
  client_name: string;
  client_email: string;
  project_name: string;
  currency: string;
  quotation_date: string;
  valid_until: string;
  tax_pct: number;
  items: LineItem[];
  subtotal: string;
  tax_amount: string;
  total: string;
  notes: string;
  terms: string;
  bank_details: string;
}

@Component({
  selector: 'app-quotation',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule],
  templateUrl: './quotation.component.html',
  styleUrls: ['./quotation.component.css']
})
export class QuotationComponent implements OnInit {
  Q: Quotation | null = null;
  activeTemplate: string = 'classic';
  showForm: boolean = true;
  showPreview: boolean = false;
  errorMessage: string = '';
  isLoading: boolean = false;

  form = {
    company_name: '',
    client_name: '',
    client_email: '',
    project_name: '',
    currency: '₹',
    hourly_rate: null as number | null,
    tax_pct: 18,
    valid_until: '',
    notes: '',
    terms: '',
    bank_details: '',
    // ✅ ADDED — these were missing
    date_from: '',
    date_to: ''
  };

  constructor(private http: HttpClient) {}

  ngOnInit(): void {}

  format(n: number): string {
    return parseFloat(n.toString()).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  getFormData() {
    return {
      ...this.form,
      company_name: this.form.company_name.trim(),
      client_name: this.form.client_name.trim(),
      client_email: this.form.client_email.trim(),
      project_name: this.form.project_name.trim(),
      notes: this.form.notes.trim()
    };
  }

  buildQuotation(f: any, items: any[]): Quotation {
    const processedItems: LineItem[] = items.map(i => ({
      description: i.description,
      hours: parseFloat(i.hours),
      rate: f.hourly_rate,
      amount: parseFloat((parseFloat(i.hours) * f.hourly_rate).toFixed(2))
    }));

    const subtotal = parseFloat(processedItems.reduce((s, i) => s + i.amount, 0).toFixed(2));
    const taxAmt = parseFloat((subtotal * f.tax_pct / 100).toFixed(2));
    const total = parseFloat((subtotal + taxAmt).toFixed(2));
    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const validStr = f.valid_until
      ? new Date(f.valid_until).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '';

    return {
      company_name: f.company_name || 'Your Company',
      client_name: f.client_name || 'Client',
      client_email: f.client_email,
      project_name: f.project_name || 'Project',
      currency: f.currency,
      quotation_date: today,
      valid_until: validStr,
      tax_pct: f.tax_pct,
      items: processedItems,
      subtotal: this.format(subtotal),
      tax_amount: this.format(taxAmt),
      total: this.format(total),
      notes: f.notes || '',
      terms: f.terms || '',
      bank_details: f.bank_details || ''
    };
  }

  async generate() {
    this.errorMessage = '';
    const f = this.getFormData();

    if (!f.company_name || !f.client_name || !f.project_name || !f.hourly_rate) {
      this.errorMessage = 'Please fill Company Name, Client Name, Project Name, and Hourly Rate.';
      return;
    }

    this.isLoading = true;

    const mockItems = [
      { description: 'Discovery & Planning', hours: 16 },
      { description: 'UI/UX Design', hours: 32 },
      { description: 'Frontend Development', hours: 48 },
      { description: 'Backend Development', hours: 40 },
      { description: 'Testing & QA', hours: 24 },
      { description: 'Deployment & Documentation', hours: 12 }
    ];

    try {
      await new Promise(resolve => setTimeout(resolve, 1200));
      this.Q = this.buildQuotation(f, mockItems);
      this.showForm = false;
      this.showPreview = true;
    } catch (e) {
      this.errorMessage = 'Failed to generate quotation.';
    }
    this.isLoading = false;
  }

  goBack() {
    this.showPreview = false;
    this.showForm = true;
  }

  setTemplate(t: string) {
    this.activeTemplate = t;
  }

  print() {
    window.print();
  }

  downloadPDF() {
    const originalTitle = document.title;
    const q = this.Q;
    const fileName = q?.company_name
      ? `${q.company_name.replace(/\s+/g, '_')}_Quotation`
      : 'Quotation';
    document.title = fileName;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 500);
  }
}