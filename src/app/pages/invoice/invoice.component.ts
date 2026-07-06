import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, Invoice, InvoiceItem } from '../../services/api.service';
import { GeminiService } from '../../services/gemini.service';

interface LocalInvoiceItem {
  description: string;
  hsn_code: string;
  quantity: number;
  uom: string;
  unit_price: number;
  amount: number;
}

@Component({
  selector: 'app-invoice',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './invoice.component.html',
  styleUrl: './invoice.component.css',
})
export class InvoiceComponent implements OnInit {
  showForm = true;
  showPreview = false;
  activeTemplate = 'classic';

  templates = [
    { id: 'classic', name: 'Classic', desc: 'Professional' },
    { id: 'corporate', name: 'Corporate', desc: 'Dark & bold' },
    { id: 'compact', name: 'Compact', desc: 'Minimal clean' },
    { id: 'elegant', name: 'Elegant', desc: 'Luxury gold' }
  ];

  // ✅ FULL MANUAL FORM (original fields + signature_image)
  form = {
    company_name: 'HEMM Enterprises',
    company_tagline: '',
    company_address: '11/8, Swarnambikai street, EKKATTUTHANGAL, GUINDY, Chennai – 600032, Tamil Nadu, India',
    company_email: 'sales@hemmenterprises.com',
    phone: '+91 9994041306',
    company_gst: '33ARG PV5209F1ZT',
    company_logo: '',
    signature_image: '',
    client_name: '',
    client_email: '',
    client_phone: '',
    client_address: '',
    client_gst: '',
    ship_to_name: '',
    ship_to_address: '',
    ship_to_gst: '',
    po_number: '',
    po_date: '',
    invoice_number: '',
    invoice_date: new Date().toISOString().slice(0, 10),
    due_date: '',
    currency: '₹',
    tax_pct: 18,
    discount_pct: 0,
    amount_paid: 0,
    payment_terms: 'Payment must be done immediately',
    bank_name: 'UNION BANK OF INDIA',
    account_number: '510101005524950',
    ifsc_code: 'UBIN0905780',
    customer_name: '',
    authorised_name: 'AUTHORISED SIGNATORY',
    notes: '',
    terms: ''
  };

  items: LocalInvoiceItem[] = [
    { description: '', hsn_code: '', quantity: 1, uom: 'EA', unit_price: 0, amount: 0 }
  ];

  saving = false;
  errorMessage = '';
  saveSuccess = false;
  editingExistingInvoiceNumber: string | null = null;
  currentInvoiceId: number | null = null;

  // ✅ AI state
  uploadedFile: File | null = null;
  uploadedFileName: string = '';
  uploadedFileSize: number = 0;
  aiLoading = false;
  aiProgressMessage: string = '';

  // ✅ LOCAL OCR (PaddleOCR) STATE
  ocrLoading = false;
  ocrProgressMessage = '';
  ocrWarnings: string[] = [];
  ocrConfidence: Record<string, number> = {};

  // ✅ NEW: Digital Signature State
  invoiceSignature = '';
  invoiceHash = '';
  invoiceSignedAt = '';
  useDigitalSignature = false;

  // ✅ NEW: Authorised Signatory Dropdown State
  authorisedName = '';
  savedSignatories: string[] = [];
  showNameDropdown = false;

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private apiService: ApiService,
    private geminiService: GeminiService
  ) {}

  ngOnInit(): void {
    this.loadSignatories();
    
    this.route.queryParams.subscribe(params => {
      if (params['edit']) {
        this.loadInvoiceForEdit(+params['edit']);
      } else if (params['view']) {
        this.loadInvoiceForEdit(+params['view']);
      }
    });
  }

  goToDashboard() { this.router.navigate(['/dashboard']); }

  addItem() {
    this.items.push({ description: '', hsn_code: '-', quantity: 1, uom: 'EA', unit_price: 0, amount: 0 });
  }

  removeItem(index: number) {
    if (this.items.length > 1) this.items.splice(index, 1);
  }

  updateItemAmount(index: number) {
    const item = this.items[index];
    item.amount = parseFloat((item.quantity * item.unit_price).toFixed(2));
  }

  // ✅ NEW: Load saved signatories
  loadSignatories() {
    this.apiService.getSignatories().subscribe({
      next: (names) => { this.savedSignatories = names; },
      error: () => {}
    });
  }

  // ✅ UPDATED: generate() — now respects the digital signature toggle
  generate() {
    this.errorMessage = '';
    this.saveSuccess = false;

    if (!this.form.company_name || !this.form.client_name) {
      this.errorMessage = 'Please fill Company Name and Client Name';
      return;
    }
    if (this.items.length === 0 || !this.items[0].description) {
      this.errorMessage = 'Please add at least one line item';
      return;
    }

    this.items.forEach((_, i) => this.updateItemAmount(i));

    // ✅ Skip signing if user doesn't want it
    if (!this.useDigitalSignature) {
      this.invoiceSignature = '';
      this.invoiceHash      = '';
      this.invoiceSignedAt  = '';
      this.showForm    = false;
      this.showPreview = true;
      this.saveToBackend();
      return;
    }

    const criticalData = {
      invoice_number: this.invoiceNumber,
      invoice_date:   this.form.invoice_date,
      client_name:    this.form.client_name,
      total:          this.total,
      items:          this.items,
      company_gst:    this.form.company_gst,
      client_gst:     this.form.client_gst,
    };

    this.apiService.signInvoice(criticalData).subscribe({
      next: (res) => {
        this.invoiceSignature = res.signature;
        this.invoiceHash      = res.hash;
        this.invoiceSignedAt  = new Date().toLocaleString('en-IN', {
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit',
          timeZoneName: 'short'
        });
        // authorisedName already set by user
        this.showForm    = false;
        this.showPreview = true;
        this.saveToBackend();
      },
      error: () => {
        this.invoiceSignature = '';
        this.invoiceHash      = '';
        this.invoiceSignedAt  = '';
        this.showForm    = false;
        this.showPreview = true;
        this.saveToBackend();
      }
    });
  }

  saveToBackend() {
    this.saving = true;

    let invoiceNumberToUse: string;
    if (this.editingExistingInvoiceNumber) {
      invoiceNumberToUse = this.editingExistingInvoiceNumber;
    } else {
      invoiceNumberToUse = this.generateStableInvoiceNumber();
    }

    const invoiceData: Invoice = {
      invoice_number: invoiceNumberToUse,
      invoice_date: this.form.invoice_date || new Date().toISOString().slice(0, 10),
      due_date: this.form.due_date,
      po_number: this.form.po_number,
      po_date: this.form.po_date,
      payment_terms: this.form.payment_terms,
      currency: this.form.currency,
      tax_pct: this.form.tax_pct,
      discount_pct: this.form.discount_pct || 0,
      discount_amount: this.discountAmount,
      amount_paid: this.form.amount_paid || 0,
      customer_name: this.form.client_name,
      customer_email: this.form.client_email,
      customer_phone: this.form.client_phone,
      customer_address: this.form.client_address,
      customer_gst: this.form.client_gst,
      ship_to_name: this.form.ship_to_name || this.form.client_name,
      ship_to_address: this.form.ship_to_address || this.form.client_address,
      ship_to_gst: this.form.ship_to_gst,
      bank_name: this.form.bank_name,
      account_number: this.form.account_number,
      ifsc_code: this.form.ifsc_code,
      notes: this.form.notes,
      terms: this.form.terms,
      company_name: this.form.company_name,
      company_address: this.form.company_address,
      company_email: this.form.company_email,
      company_phone: this.form.phone,
      company_gst: this.form.company_gst,
      company_logo: this.form.company_logo,
      authorised_name: this.authorisedName,
      items: this.items.map(item => ({
        description: item.description,
        hsn_code: item.hsn_code,
        quantity: item.quantity,
        uom: item.uom,
        unit_price: item.unit_price,
        amount: item.amount
      })),
      subtotal: this.subtotal,
      tax_amount: this.taxAmount,
      total: this.total
    };

    this.apiService.saveInvoice(invoiceData).subscribe({
      next: (res) => {
        this.saving = false;
        this.saveSuccess = true;
        this.errorMessage = '';
        this.editingExistingInvoiceNumber = res.invoice.invoice_number;
        this.currentInvoiceId = res.invoice.id ?? null;
      },
      error: (err) => {
        this.saving = false;
        this.saveSuccess = false;
        this.errorMessage = 'Failed to save to server. You can still download the PDF.';
      }
    });
  }

  generateStableInvoiceNumber(): string {
    const d = new Date();
    const customerSlug = (this.form.client_name || 'INV')
      .replace(/[^A-Za-z0-9]/g, '')
      .substring(0, 6)
      .toUpperCase();
    return `INV-${customerSlug}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }

  get invoiceNumber(): string {
    if (this.editingExistingInvoiceNumber) return this.editingExistingInvoiceNumber;
    if (this.form.invoice_number) return this.form.invoice_number;
    return this.generateStableInvoiceNumber();
  }

  loadInvoiceForEdit(invoiceId: number) {
    this.apiService.getInvoice(invoiceId).subscribe({
      next: (inv) => {
        this.editingExistingInvoiceNumber = inv.invoice_number;
        this.currentInvoiceId = inv.id ?? null;
        this.form.company_name = inv.company_name || '';
        this.form.company_address = inv.company_address || '';
        this.form.company_email = inv.company_email || '';
        this.form.phone = inv.company_phone || '';
        this.form.company_gst = inv.company_gst || '';
        this.form.company_logo = inv.company_logo || '';
        this.form.client_name = inv.customer_name || '';
        this.form.client_email = inv.customer_email || '';
        this.form.client_phone = inv.customer_phone || '';
        this.form.client_address = inv.customer_address || '';
        this.form.client_gst = inv.customer_gst || '';
        this.form.ship_to_name = inv.ship_to_name || '';
        this.form.ship_to_address = inv.ship_to_address || '';
        this.form.ship_to_gst = inv.ship_to_gst || '';
        this.form.po_number = inv.po_number || '';
        this.form.po_date = inv.po_date || '';
        this.form.invoice_number = inv.invoice_number || '';
        this.form.invoice_date = inv.invoice_date || '';
        this.form.due_date = inv.due_date || '';
        this.form.currency = inv.currency || '₹';
        this.form.tax_pct = inv.tax_pct || 18;
        this.form.discount_pct = inv.discount_pct || 0;
        this.form.amount_paid = inv.amount_paid || 0;
        this.form.payment_terms = inv.payment_terms || '';
        this.form.bank_name = inv.bank_name || '';
        this.form.account_number = inv.account_number || '';
        this.form.ifsc_code = inv.ifsc_code || '';
        this.form.notes = inv.notes || '';
        this.form.terms = inv.terms || '';
        this.authorisedName = inv.authorised_name || '';
        this.items = (inv.items || []).map((i: InvoiceItem) => ({
          description: i.description,
          hsn_code: i.hsn_code || '-',
          quantity: i.quantity,
          uom: i.uom || 'EA',
          unit_price: i.unit_price,
          amount: i.amount
        }));
        this.showForm = true;
        this.showPreview = false;
        this.errorMessage = '';
      },
      error: (err) => {
        this.errorMessage = 'Failed to load invoice for editing';
      }
    });
  }

  goBack() {
    this.showForm = true;
    this.showPreview = false;
    this.saveSuccess = false;
    this.errorMessage = '';
  }

  startNewInvoice() {
    this.editingExistingInvoiceNumber = null;
    this.currentInvoiceId = null;
    this.form.invoice_number = '';
    this.authorisedName = '';
    this.errorMessage = '';
    this.saveSuccess = false;
  }

  setTemplate(t: string) { this.activeTemplate = t; }

  format(n: number): string {
    return parseFloat(n.toString()).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  get subtotal(): number {
    return parseFloat(this.items.reduce((sum, i) => sum + (parseFloat(i.amount.toString()) || 0), 0).toFixed(2));
  }
  get discountAmount(): number { return parseFloat(((this.subtotal * (this.form.discount_pct || 0)) / 100).toFixed(2)); }
  get afterDiscount(): number { return parseFloat((this.subtotal - this.discountAmount).toFixed(2)); }
  get taxAmount(): number { return parseFloat(((this.afterDiscount * (this.form.tax_pct || 0)) / 100).toFixed(2)); }
  get total(): number { return parseFloat((this.afterDiscount + this.taxAmount).toFixed(2)); }
  get balanceDue(): number { return parseFloat((this.total - (this.form.amount_paid || 0)).toFixed(2)); }

  get status(): string {
    if (this.balanceDue <= 0) return 'PAID';
    if (this.form.due_date && new Date(this.form.due_date) < new Date()) return 'OVERDUE';
    return 'PENDING';
  }

  numberToWords(num: number): string {
    if (num === 0) return 'Zero Only';
    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
      'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const inWords = (n: number): string => {
      if (n < 20) return a[n];
      if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : '');
      if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' and ' + inWords(n % 100) : '');
      if (n < 100000) return inWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + inWords(n % 1000) : '');
      if (n < 10000000) return inWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + inWords(n % 100000) : '');
      return inWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + inWords(n % 10000000) : '');
    };
    const rupees = Math.floor(num);
    const paise = Math.round((num - rupees) * 100);
    let result = 'Rupees ' + inWords(rupees);
    if (paise > 0) result += ' and ' + inWords(paise) + ' Paise';
    return result + ' Only';
  }

  print() { window.print(); }

  downloadPDF() {
    const originalTitle = document.title;
    document.title = this.invoiceNumber;
    setTimeout(() => {
      window.print();
      setTimeout(() => { document.title = originalTitle; }, 500);
    }, 100);
  }

  onLogoUpload(event: any) {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => { this.form.company_logo = e.target.result; };
      reader.readAsDataURL(file);
    }
  }

  onSignatureUpload(event: any) {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => { this.form.signature_image = e.target.result; };
      reader.readAsDataURL(file);
    }
  }

  // ✅ NEW: Helper methods for signatory dropdown
  selectSignatory(name: string) {
    this.authorisedName   = name;
    this.showNameDropdown = false;
  }

  hideDropdown() {
    setTimeout(() => { this.showNameDropdown = false; }, 150);
  }

  // ============== AI ASSISTANT (OPTIONAL HELPER) ==============

  onPurchaseFileUpload(event: any) {
    const file: File = event.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('❌ File too large. Maximum 10MB.');
      return;
    }
    this.uploadedFile = file;
    this.uploadedFileName = file.name;
    this.uploadedFileSize = file.size;
  }

  removeUploadedFile() {
    this.uploadedFile = null;
    this.uploadedFileName = '';
    this.uploadedFileSize = 0;
    const input = document.getElementById('purchaseFile') as HTMLInputElement;
    if (input) input.value = '';
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  async askAI() {
    if (this.aiLoading) return;

    if (this.uploadedFile) {
      await this.askAIWithFile();
      return;
    }

    const description = prompt('📝 Describe the invoice:\n\nExample: "Invoice for 50 ADC holders at ₹7000 each for Ather Energy"');
    if (!description || !description.trim()) {
      return;
    }

    this.aiLoading = true;
    this.aiProgressMessage = '⏳ AI generating...';

    try {
      const data = await this.geminiService.extractInvoiceDataFromText(description);
      this.applyAIResponse(data);
    } catch (err: any) {
      console.error('AI error:', err);
      alert('❌ AI Error: ' + (err?.message || 'Failed. Fill manually.'));
    } finally {
      this.aiLoading = false;
      this.aiProgressMessage = '';
    }
  }

  private async askAIWithFile() {
    if (!this.uploadedFile) return;

    this.aiLoading = true;
    this.aiProgressMessage = '📄 Sending to AI...';

    try {
      this.aiProgressMessage = '🔍 AI reading document...';
      await this.delay(800);

      this.aiProgressMessage = '🤖 AI extracting data...';
      const data = await this.geminiService.extractInvoiceDataFromDocument(this.uploadedFile);

      this.aiProgressMessage = '✅ Filling form...';
      await this.delay(500);

      this.applyAIResponse(data);
    } catch (err: any) {
      console.error('AI error:', err);
      alert('❌ AI Error: ' + (err?.message || 'Failed. Please fill manually.'));
    } finally {
      this.aiLoading = false;
      this.aiProgressMessage = '';
    }
  }

  private applyAIResponse(data: any) {
    console.log('📝 Applying AI response:', data);

    const setIfPresent = (field: string, value: any) => {
      if (value !== null && value !== undefined && value !== '') {
        (this.form as any)[field] = value;
      }
    };

    setIfPresent('client_name', data.client_name);
    setIfPresent('client_address', data.client_address);
    setIfPresent('client_email', data.client_email);
    setIfPresent('client_phone', data.client_phone);
    setIfPresent('client_gst', data.client_gst);
    setIfPresent('ship_to_name', data.ship_to_name);
    setIfPresent('ship_to_address', data.ship_to_address);
    setIfPresent('ship_to_gst', data.ship_to_gst);
    setIfPresent('po_number', data.po_number);
    setIfPresent('po_date', data.po_date);
    setIfPresent('invoice_number', data.invoice_number);
    setIfPresent('invoice_date', data.invoice_date);
    setIfPresent('due_date', data.due_date);
    setIfPresent('payment_terms', data.payment_terms);
    setIfPresent('currency', data.currency);
    setIfPresent('notes', data.notes);
    setIfPresent('terms', data.terms);
    setIfPresent('bank_name', data.bank_name);
    setIfPresent('account_number', data.account_number);
    setIfPresent('ifsc_code', data.ifsc_code);

    if (typeof data.tax_pct === 'number') this.form.tax_pct = data.tax_pct;
    if (typeof data.discount_pct === 'number') this.form.discount_pct = data.discount_pct;
    if (typeof data.amount_paid === 'number') this.form.amount_paid = data.amount_paid;

    if (Array.isArray(data.items) && data.items.length > 0) {
      this.items = data.items.map((item: any) => ({
        description: item.description || '',
        hsn_code: item.hsn_code || '-',
        quantity: item.quantity || 1,
        uom: item.uom || 'EA',
        unit_price: item.unit_price || 0,
        amount: (item.quantity || 1) * (item.unit_price || 0)
      }));
      this.items.forEach((_, i) => this.updateItemAmount(i));
    }

    console.log('✅ Form filled!');
    this.aiProgressMessage = '✅ Done! Review the form and click Generate Invoice.';
    setTimeout(() => { this.aiProgressMessage = ''; }, 3000);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ============== LOCAL OCR (PaddleOCR) — OFFLINE, SERVER-SIDE ==============

  extractWithLocalOcr(): void {
    if (this.ocrLoading) return;

    if (!this.uploadedFile) {
      alert('📎 Please upload an invoice image or PDF first.');
      return;
    }

    this.ocrLoading = true;
    this.ocrWarnings = [];
    this.ocrConfidence = {};
    this.ocrProgressMessage = '🔍 Reading document with EasyOCR...';

    this.apiService.extractInvoiceOcr(this.uploadedFile).subscribe({
      next: (res) => {
        this.ocrLoading = false;

        if (!res || !res.success || !res.data) {
          this.ocrProgressMessage = '';
          alert('❌ OCR could not extract data. Please fill the form manually.');
          return;
        }

        this.applyAIResponse(res.data);
        this.ocrConfidence = res.confidence || {};
        this.ocrWarnings = res.warnings || [];

        this.ocrProgressMessage = this.ocrWarnings.length
          ? '⚠️ Extracted with warnings — please review highlighted fields.'
          : '✅ Extracted successfully — please review and click Generate Invoice.';

        setTimeout(() => { this.ocrProgressMessage = ''; }, 4000);
      },
      error: (err) => {
        this.ocrLoading = false;
        this.ocrProgressMessage = '';
        const msg = err?.error?.detail
          || 'OCR processing failed. Please enter the invoice manually.';
        alert('❌ ' + msg);
      }
    });
  }

  dismissOcrWarnings(): void {
    this.ocrWarnings = [];
  }
}