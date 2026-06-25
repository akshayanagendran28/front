import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class GeminiService {
  private readonly API_KEY = environment.geminiApiKey;;

  constructor() {}

  private fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = error => reject(error);
    });
  }

  private getMimeType(file: File): string {
    if (file.type) return file.type;
    const ext = file.name.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'pdf': return 'application/pdf';
      case 'png': return 'image/png';
      case 'jpg':
      case 'jpeg': return 'image/jpeg';
      case 'webp': return 'image/webp';
      case 'txt': return 'text/plain';
      default: return 'application/octet-stream';
    }
  }

  async listAvailableModels(): Promise<any> {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${this.API_KEY}`);
      const data = await response.json();
      console.log('📋 Available models for your key:');
      if (data.models) {
        data.models.forEach((m: any) => {
          console.log(`  ✅ ${m.name}`);
        });
      }
      return data;
    } catch (err) {
      console.error('❌ Failed to list models:', err);
      throw err;
    }
  }

  async extractInvoiceDataFromDocument(file: File): Promise<any> {
    console.log('🤖 Starting AI extraction...');
    console.log('📄 File:', file.name);

    const base64Data = await this.fileToBase64(file);
    const mimeType = this.getMimeType(file);

    const prompt = `This is a PURCHASE ORDER document. Read it carefully and extract data as described below.

CRITICAL MAPPING RULES for a Purchase Order:
- A Purchase Order is sent BY the BUYER (FROM party) TO the VENDOR/SELLER (TO party).
- "To" section = VENDOR = the company RECEIVING the order = THIS IS OUR COMPANY (seller). Map "To" details to company_name, company_address, company_email, company_phone, company_gst.
- "From" section = BUYER = the company PLACING the order = THIS IS THE CLIENT. Map "From" details to client_name, client_address, client_email, client_phone, client_gst.
- ship_to_name and ship_to_address = where goods are to be DELIVERED (usually the buyer/FROM address unless separately specified).
- items = the list of goods/products/services ordered (description, quantity, rate/unit_price, UOM, HSN code if present).
- po_number = the Purchase Order number from the document.
- po_date = the Purchase Order date.
- payment_terms = payment terms mentioned.

Return ONLY this JSON (no markdown, no explanation):

{
  "company_name": "string — TO party name (vendor/seller)",
  "company_address": "string — TO party address",
  "company_email": "string — TO party email",
  "company_phone": "string — TO party phone",
  "company_gst": "string — TO party GSTIN",
  "client_name": "string — FROM party name (buyer/client)",
  "client_address": "string — FROM party address",
  "client_email": "string — FROM party email",
  "client_phone": "string — FROM party phone",
  "client_gst": "string — FROM party GSTIN",
  "ship_to_name": "string — delivery recipient name",
  "ship_to_address": "string — delivery address",
  "ship_to_gst": "string — delivery GSTIN",
  "po_number": "string",
  "po_date": "YYYY-MM-DD",
  "invoice_number": null,
  "invoice_date": null,
  "due_date": null,
  "payment_terms": "string",
  "currency": "₹",
  "tax_pct": 18,
  "items": [{"description": "string", "hsn_code": "-", "quantity": 1, "uom": "EA", "unit_price": 0}],
  "notes": "string",
  "bank_name": null,
  "account_number": null,
  "ifsc_code": null
}

Use null for any field not found in the document. Return ONLY the JSON object.`;

    const modelsToTry = [
      'gemini-flash-latest',
      'gemini-3.5-flash',
      'gemini-3.1-flash-lite-preview',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.5-pro',
    ];

    const errors: string[] = [];

    for (const modelName of modelsToTry) {
      try {
        console.log(`🔄 Trying model: ${modelName}`);

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${this.API_KEY}`;

        const requestBody = {
          contents: [{
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64Data
                }
              }
            ]
          }],
          generationConfig: {
            temperature: 0.1,
            topK: 1,
            topP: 1,
            maxOutputTokens: 4096
          }
        };

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
          const errorText = await response.text();
          const shortError = errorText.substring(0, 150);
          errors.push(`${modelName}: ${response.status}`);
          console.warn(`❌ ${modelName}: ${response.status} - ${shortError}`);
          continue;
        }

        const data = await response.json();
        console.log(`✅ ${modelName} succeeded!`);

        const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!textResponse) {
          errors.push(`${modelName}: empty response`);
          continue;
        }

        let cleanedJson = textResponse.trim();
        cleanedJson = cleanedJson.replace(/^```json\s*/i, '');
        cleanedJson = cleanedJson.replace(/^```\s*/, '');
        cleanedJson = cleanedJson.replace(/\s*```$/, '');

        try {
          const extractedData = JSON.parse(cleanedJson);
          console.log('✅ Extracted data:', extractedData);
          return extractedData;
        } catch (parseErr) {
          errors.push(`${modelName}: JSON parse failed`);
          console.warn(`❌ ${modelName} returned invalid JSON`);
          continue;
        }

      } catch (err: any) {
        errors.push(`${modelName}: ${err?.message || 'unknown'}`);
        console.warn(`❌ ${modelName} error:`, err?.message);
        continue;
      }
    }

    const cleanError = new Error(
      '❌ AI is not available. All Gemini models failed. ' +
      'You can fill the form manually. ' +
      `(Tried: ${modelsToTry.length} models. Last error: ${errors[errors.length - 1]})`
    );
    console.error('All models failed. Errors:', errors);
    throw cleanError;
  }

  async extractInvoiceDataFromText(prompt: string): Promise<any> {
    const fullPrompt = `Generate invoice data in JSON based on: "${prompt}". Return ONLY JSON with fields: company_name, company_address, client_name, client_address, po_number, invoice_date, due_date, tax_pct, items. Use sensible defaults.`;

    const modelsToTry = [
      'gemini-flash-latest',
      'gemini-3.5-flash',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
    ];

    const errors: string[] = [];

    for (const modelName of modelsToTry) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${this.API_KEY}`;

        const requestBody = {
          contents: [{ parts: [{ text: fullPrompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 2048 }
        };

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
          errors.push(`${modelName}: ${response.status}`);
          continue;
        }

        const data = await response.json();
        const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;

        let cleanedJson = textResponse.trim();
        cleanedJson = cleanedJson.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/\s*```$/, '');

        return JSON.parse(cleanedJson);
      } catch (err) {
        errors.push(`${modelName}: ${(err as any)?.message}`);
        continue;
      }
    }

    throw new Error(`❌ AI text generation failed. (Tried: ${modelsToTry.length} models)`);
  }
}