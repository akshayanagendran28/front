import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

export interface OcrItem {
  description: string;
  hsn_code: string;
  quantity: number;
  uom: string;
  unit_price: number;
  amount: number;
}

export interface OcrData {
  company_name:    string | null;
  company_address: string | null;
  company_email:   string | null;
  company_phone:   string | null;
  company_gst:     string | null;
  client_name:     string | null;
  client_address:  string | null;
  client_email:    string | null;
  client_phone:    string | null;
  client_gst:      string | null;
  ship_to_name:    string | null;
  ship_to_address: string | null;
  ship_to_gst:     string | null;
  po_number:       string | null;
  po_date:         string | null;
  invoice_number:  string | null;
  invoice_date:    string | null;
  due_date:        string | null;
  payment_terms:   string | null;
  currency:        string;
  tax_pct:         number;
  discount_pct:    number;
  amount_paid:     number;
  items:           OcrItem[];
  subtotal:        number;
  total:           number;
  notes:           string | null;
  bank_name:       string | null;
  account_number:  string | null;
  ifsc_code:       string | null;
}

export interface OcrResult {
  success:        boolean;
  data:           OcrData;
  confidence:     Record<string, number>;
  warnings:       string[];
  raw_line_count: number;
}

@Injectable({ providedIn: 'root' })
export class OcrService {

  private get baseUrl(): string {
    const stored = localStorage.getItem('api_base_url');
    return stored || 'http://localhost:8000';
  }

  constructor(private http: HttpClient) {}

  extractFromFile(file: File): Observable<OcrResult> {
    const token = localStorage.getItem('access_token');
    if (!token) {
      return throwError(() => new Error('Not logged in. Please login again.'));
    }

    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.http
      .post<OcrResult>(`${this.baseUrl}/api/invoices/ocr/`, formData, { headers })
      .pipe(
        catchError(err => {
          const msg =
            err?.error?.detail ||
            (err?.status === 401 ? 'Session expired — please login again.' :
             err?.status === 422 ? 'OCR could not read this document.' :
             'OCR failed. Please fill the form manually.');
          return throwError(() => new Error(msg));
        })
      );
  }
}