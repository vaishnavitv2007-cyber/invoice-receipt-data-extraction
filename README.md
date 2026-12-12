# Invoice & Receipt Data Extraction using OCR, Google Gemini and Rule-Based Validation

## Overview

This project is an AI-powered Invoice and Receipt Data Extraction System that automatically extracts structured information from PDF and image invoices using Optical Character Recognition (OCR) and Google Gemini AI. The extracted information is validated using rule-based logic to improve accuracy and reliability.

The application provides an intuitive interface for uploading invoices, reviewing extracted data, validating invoice calculations, and exporting the results.

---

## Features

- Upload PDF invoices
- Upload JPG, JPEG and PNG images
- Paste invoice text manually
- OCR-based text extraction
- AI-powered structured data extraction using Google Gemini
- Rule-based invoice validation
- Editable review interface
- Confidence score generation
- Invoice history management
- Dashboard with statistics
- JSON export
- CSV export
- Responsive user interface
- Error handling and validation

---

## Technologies Used

### Frontend

- React
- Vite
- Tailwind CSS
- React Router
- Axios
- Chart.js

### Backend

- FastAPI
- Python 3.11
- SQLite
- Pydantic
- Pandas

### AI & OCR

- Google Gemini API
- pdfplumber
- Tesseract OCR

---

## Project Structure

```text
invoice-receipt-data-extraction/
│
├── frontend/
│   ├── src/
│   ├── components/
│   ├── pages/
│   └── assets/
│
├── backend/
│   ├── routes/
│   ├── services/
│   ├── models/
│   ├── database/
│   ├── utils/
│   └── main.py
│
├── sample_invoices/
├── tests/
├── requirements.txt
├── package.json
└── README.md
```

---

## Workflow

1. Upload a PDF or image invoice, or paste invoice text.
2. OCR extracts text from the uploaded document.
3. Google Gemini converts the extracted text into structured JSON.
4. Rule-based validation checks:
   - Required fields
   - Invoice date
   - Due date
   - Item calculations
   - Subtotal
   - Tax calculation
   - Grand total
5. Confidence score is calculated.
6. User can edit extracted fields.
7. Invoice can be saved.
8. Data can be exported as JSON or CSV.

---

## Validation Rules

- Required fields validation
- Invoice number validation
- Vendor information validation
- GST validation
- Future date detection
- Due date validation
- Quantity × Unit Price = Amount
- Item total =
