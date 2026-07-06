import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

const API_BASE = `http://${window.location.hostname}:8000/api`;

// ─── Existing Interfaces ───────────────────────────────────────────────────

export interface JobTag {
  id: number;
  name: string;
  description?: string;
}

export interface Worklog {
  id: number;
  hours: number;
  job_tag_id: number;
  job_tag_name?: string;
  description?: string;
  date: string;
  username: string;
  user_name?: string;
  user_id?: number;
}

export interface WorklogCreatePayload {
  hours: number;
  job_tag_id: number;
  description: string;
  date: string;
}

export interface Analytics {
  total_hours: number;
  total_entries: number;
  by_job_tag: Record<string, number>;
  by_user: Record<string, number>;
}

export interface AppUserLite {
  id: number;
  username: string;
  email: string;
  role: string;
}

// ─── Quotation Interfaces ──────────────────────────────────────────────────

export interface QuotationForm {
  company_name:        string;
  company_address:     string;
  company_email:       string;
  company_phone:       string;
  company_gst:         string;
  currency:            string;
  hourly_rate:         number;
  tax_pct:             number;
  discount_pct:        number;
  client_name:         string;
  client_email:        string;
  client_phone:        string;
  client_address:      string;
  project_name:        string;
  project_description: string;
  quotation_number:    string;
  quotation_date:      string;
  valid_until:         string;
  payment_terms:       string;
  date_from:           string;
  date_to:             string;
  notes:               string;
  terms:               string;
  bank_details:        string;
}

export interface QuotationItem {
  description: string;
  hours:       number;
  rate:        number;
  amount:      number;
}

export interface QuotationData {
  company_name:        string;
  company_address:     string;
  company_email:       string;
  company_phone:       string;
  company_gst:         string;
  currency:            string;
  hourly_rate:         number;
  tax_pct:             number;
  discount_pct:        number;
  discount_amount:     number;
  client_name:         string;
  client_email:        string;
  client_phone:        string;
  client_address:      string;
  project_name:        string;
  project_description: string;
  quotation_number:    string;
  quotation_date:      string;
  valid_until:         string;
  payment_terms:       string;
  subtotal:            number;
  tax_amount:          number;
  total:               number;
  items:               QuotationItem[];
  notes:               string;
  terms:               string;
  bank_details:        string;
}

// ─── NEW: Invoice Interface (for save/list/edit/delete) ───────────────────

export interface InvoiceItem {
  description: string;
  hsn_code?: string;
  quantity: number;
  uom?: string;
  unit_price: number;
  amount: number;
}

export interface Invoice {
  id?: number;

  // Meta
  invoice_number: string;
  invoice_date: string;
  due_date?: string;
  po_number?: string;
  po_date?: string;
  payment_terms?: string;

  // Money
  currency: string;
  tax_pct: number;
  discount_pct?: number;
  discount_amount?: number;
  amount_paid?: number;

  // Customer (Bill To)
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  customer_address?: string;
  customer_gst?: string;

  // Ship To
  ship_to_name?: string;
  ship_to_address?: string;
  ship_to_gst?: string;

  // Bank
  bank_name?: string;
  account_number?: string;
  ifsc_code?: string;

  // Text
  notes?: string;
  terms?: string;

  // Company info (saved with invoice)
  company_name?: string;
  company_address?: string;
  company_email?: string;
  company_phone?: string;
  company_gst?: string;
  company_logo?: string;

  // ✅ NEW: Authorised signatory name
  authorised_name?: string;

  // Line items + totals
  items: InvoiceItem[];
  subtotal: number;
  tax_amount: number;
  total: number;

  // Meta
  created_by?: number;
  created_at?: string;
  updated_at?: string;
}

export interface InvoiceSaveResponse {
  detail: string;
  invoice: Invoice;
}

export interface InvoiceListResponse {
  results: Invoice[];
}

// ─── NEW: Invoice OCR (PaddleOCR) Response ────────────────────────────────
export interface InvoiceOcrResponse {
  success: boolean;
  data: any;                       // same shape applyAIResponse() expects
  confidence: Record<string, number>;
  warnings: string[];
  raw_line_count: number;
  detail?: string;                 // present on error responses
}

// ─── NEW: Invoice Digital Signature Response ──────────────────────────────
export interface InvoiceSignatureResponse {
  signature: string;  // HMAC-SHA256 signature
  hash: string;       // SHA-256 hash of invoice data
}

// ─── Service ───────────────────────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}

  // ── Job Tags ──────────────────────────────────────────────
  getJobTags(): Observable<JobTag[]> {
    return this.http.get<JobTag[]>(`${API_BASE}/worklogs/tags/`);
  }

  // ── Worklogs ──────────────────────────────────────────────
  getWorklogs(): Observable<{ results: Worklog[] }> {
    return this.http.get<{ results: Worklog[] }>(`${API_BASE}/worklogs/`);
  }

  createWorklog(payload: WorklogCreatePayload): Observable<Worklog> {
    return this.http.post<Worklog>(`${API_BASE}/worklogs/`, payload);
  }

  updateWorklog(
    id: number,
    payload: Partial<WorklogCreatePayload>
  ): Observable<Worklog> {
    return this.http.put<Worklog>(`${API_BASE}/worklogs/${id}/`, payload);
  }

  deleteWorklog(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE}/worklogs/${id}/`);
  }

  // ── Analytics ─────────────────────────────────────────────
  getAnalytics(): Observable<Analytics> {
    return this.http.get<Analytics>(`${API_BASE}/worklogs/analytics/`);
  }

  // ── Users ─────────────────────────────────────────────────
  getUsers(): Observable<AppUserLite[]> {
    return this.http.get<AppUserLite[]>(`${API_BASE}/users/`);
  }

  // ── Export ────────────────────────────────────────────────
  exportWorklogs(): Observable<Blob> {
    return this.http.get(
      `${API_BASE}/worklogs/export/`,
      { responseType: 'blob' }
    );
  }

  // ── Quotation ─────────────────────────────────────────────
  generateQuotation(payload: QuotationForm): Observable<QuotationData> {
    const body: Partial<QuotationForm> = {
      company_name:  payload.company_name.trim(),
      client_name:   payload.client_name.trim(),
      project_name:  payload.project_name.trim(),
      currency:      payload.currency,
      hourly_rate:   payload.hourly_rate,
      tax_pct:       payload.tax_pct,
      discount_pct:  payload.discount_pct ?? 0,
      payment_terms: payload.payment_terms,
      quotation_date: payload.quotation_date || new Date().toISOString().split('T')[0],
    };

    const optionalStrings: (keyof QuotationForm)[] = [
      'company_address', 'company_email', 'company_phone', 'company_gst',
      'client_email', 'client_phone', 'client_address',
      'project_description', 'quotation_number', 'valid_until',
      'date_from', 'date_to', 'notes', 'terms', 'bank_details',
    ];

    for (const key of optionalStrings) {
      const val = payload[key];
      if (typeof val === 'string' && val.trim() !== '') {
        (body as any)[key] = val.trim();
      }
    }

    return this.http.post<QuotationData>(
      `${API_BASE}/quotation/generate/`,
      body
    );
  }

  // ──────────────────────────────────────────────────────────
  // ── INVOICE CRUD (NEW) ────────────────────────────────────
  // ──────────────────────────────────────────────────────────

  /**
   * Save (create or update) an invoice.
   * If an invoice with the same invoice_number exists,
   * the backend will UPDATE it. Otherwise it creates a new one.
   */
  saveInvoice(invoice: Invoice): Observable<InvoiceSaveResponse> {
    return this.http.post<InvoiceSaveResponse>(
      `${API_BASE}/invoices/save/`,
      invoice
    );
  }

  /**
   * List all invoices.
   * - Admin sees ALL invoices
   * - Worker sees only their own invoices
   * @param customerFilter Optional filter by customer name
   */
  listInvoices(customerFilter?: string): Observable<InvoiceListResponse> {
    let url = `${API_BASE}/invoices/`;
    if (customerFilter && customerFilter.trim() !== '') {
      url += `?customer=${encodeURIComponent(customerFilter.trim())}`;
    }
    return this.http.get<InvoiceListResponse>(url);
  }

  /**
   * Get a single invoice by ID.
   */
  getInvoice(id: number): Observable<Invoice> {
    return this.http.get<Invoice>(`${API_BASE}/invoices/${id}/`);
  }

  /**
   * Delete an invoice by ID.
   */
  deleteInvoice(id: number): Observable<{ detail: string }> {
    return this.http.delete<{ detail: string }>(
      `${API_BASE}/invoices/${id}/`
    );
  }

  /**
   * Get invoice by invoice_number (used to check if exists before saving)
   */
  getInvoiceByNumber(invoiceNumber: string): Observable<Invoice> {
    return this.http.get<Invoice>(`${API_BASE}/invoices/by-number/${invoiceNumber}/`);
  }

  /**
   * Extract invoice/PO data from an uploaded image or PDF using
   * server-side PaddleOCR. Returns data in the SAME shape the
   * invoice form already consumes (see applyAIResponse).
   *
   * NOTE: We send FormData (multipart). Do NOT set Content-Type
   * manually — Angular/HttpClient sets the correct multipart
   * boundary automatically. The JWT interceptor still applies.
   */
  extractInvoiceOcr(file: File): Observable<InvoiceOcrResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return this.http.post<InvoiceOcrResponse>(
      `${API_BASE}/invoices/ocr/`,
      formData
    );
  }

  /**
   * ✅ NEW: Sign invoice data using backend HMAC-SHA256
   * Sends critical invoice fields to /api/invoices/sign/
   * Returns { signature, hash }
   */
  signInvoice(data: any): Observable<InvoiceSignatureResponse> {
    return this.http.post<InvoiceSignatureResponse>(
      `${API_BASE}/invoices/sign/`,
      data
    );
  }

  /**
   * ✅ NEW: Get list of previously used authorised signatory names
   * Returns array of unique names from past invoices
   */
  getSignatories(): Observable<string[]> {
    return this.http.get<string[]>(`${API_BASE}/invoices/signatories/`);
  }
}