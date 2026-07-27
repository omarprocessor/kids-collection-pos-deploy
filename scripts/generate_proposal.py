#!/usr/bin/env python3
"""Generate POS system proposal PDF for OMAR PROCESSOR DIGITAL SOLUTIONS."""

from datetime import date
from pathlib import Path

from fpdf import FPDF

COMPANY = "OMAR PROCESSOR DIGITAL SOLUTIONS"
EMAIL = "wadaniinarais1@gmail.com"
PHONE = "+254 722 206 743"
CLIENT_BUSINESS = "A&A KIDS COLLECTION"
CLIENT_PHONE = "0713876061"
DEPOSIT_PCT = 60
DEV_FEE = 50_000
DEPOSIT_AMOUNT = int(DEV_FEE * DEPOSIT_PCT / 100)
BALANCE_AMOUNT = DEV_FEE - DEPOSIT_AMOUNT
PRINTER_MIN, PRINTER_MAX = 5_500, 6_000
SCANNER_MIN, SCANNER_MAX = 2_500, 3_000
HOSTING_FEE = 2_500  # cPanel hosting per year
DOMAIN_FROM = 1_000  # domain registration (excl. VAT)
TOTAL_MIN = DEV_FEE + PRINTER_MIN + SCANNER_MIN + HOSTING_FEE + DOMAIN_FROM
TOTAL_MAX = DEV_FEE + PRINTER_MAX + SCANNER_MAX + HOSTING_FEE + DOMAIN_FROM
OUTPUT = Path(__file__).resolve().parent.parent / "OMAR_PROCESSOR_POS_Proposal.pdf"


def ascii_safe(text: str) -> str:
    return (
        text.replace("\u2014", " - ")
        .replace("\u2013", " - ")
        .replace("\u2019", "'")
    )


class ProposalPDF(FPDF):
    PRIMARY = (15, 76, 129)
    ACCENT = (0, 150, 136)
    DARK = (33, 37, 41)
    MUTED = (108, 117, 125)
    LIGHT_BG = (248, 249, 250)

    def header(self):
        if self.page_no() == 1:
            return
        self.set_font("Helvetica", "I", 8)
        self.set_text_color(*self.MUTED)
        self.cell(0, 8, COMPANY, align="L")
        self.cell(0, 8, "Point of Sale System Proposal", align="R", new_x="LMARGIN", new_y="NEXT")

    def footer(self):
        self.set_y(-15)
        self.set_font("Helvetica", "I", 8)
        self.set_text_color(*self.MUTED)
        self.cell(0, 10, f"Page {self.page_no()}", align="C")

    def section_title(self, title):
        self.ln(4)
        self.set_font("Helvetica", "B", 13)
        self.set_text_color(*self.PRIMARY)
        self.cell(0, 9, title, new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(*self.ACCENT)
        self.set_line_width(0.6)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(5)

    def body_text(self, text):
        self.set_font("Helvetica", "", 10)
        self.set_text_color(*self.DARK)
        self.multi_cell(0, 5.5, ascii_safe(text))
        self.ln(2)

    def bullet(self, text):
        self.set_font("Helvetica", "", 10)
        self.set_text_color(*self.DARK)
        x = self.get_x()
        self.cell(6, 5.5, "-")
        self.multi_cell(0, 5.5, ascii_safe(text))
        self.set_x(x)

    def cover_page(self):
        self.add_page()
        self.set_fill_color(*self.PRIMARY)
        self.rect(0, 0, self.w, 70, style="F")

        self.set_y(22)
        self.set_font("Helvetica", "B", 26)
        self.set_text_color(255, 255, 255)
        self.cell(0, 12, "BUSINESS PROPOSAL", align="C", new_x="LMARGIN", new_y="NEXT")

        self.set_font("Helvetica", "", 14)
        self.cell(0, 10, "Point of Sale (POS) System", align="C", new_x="LMARGIN", new_y="NEXT")

        self.ln(18)
        self.set_font("Helvetica", "B", 16)
        self.set_text_color(*self.PRIMARY)
        self.cell(0, 10, COMPANY, align="C", new_x="LMARGIN", new_y="NEXT")

        self.set_font("Helvetica", "", 11)
        self.set_text_color(*self.MUTED)
        self.cell(0, 7, EMAIL, align="C", new_x="LMARGIN", new_y="NEXT")
        self.cell(0, 7, PHONE, align="C", new_x="LMARGIN", new_y="NEXT")

        self.ln(20)
        self.set_font("Helvetica", "B", 11)
        self.set_text_color(*self.DARK)
        self.cell(0, 8, f"Date: {date.today().strftime('%d %B %Y')}", align="C", new_x="LMARGIN", new_y="NEXT")
        self.cell(0, 8, "Valid for: 30 days from date of issue", align="C", new_x="LMARGIN", new_y="NEXT")

        self.ln(25)
        self.set_fill_color(*self.LIGHT_BG)
        self.set_font("Helvetica", "", 10)
        self.set_text_color(*self.DARK)
        prepared = (
            f"Prepared for: {CLIENT_BUSINESS}\n\n"
            f"Business Name: {CLIENT_BUSINESS}\n\n"
            "Contact Person: _____________________________________________\n\n"
            f"Phone: {CLIENT_PHONE}"
        )
        self.multi_cell(0, 7, prepared, border=0, fill=True)

    def pricing_table(self):
        rows = [
            ("Item", "Description", "Amount (KES)"),
            ("Software Development", "Custom POS system - design, development, deployment & training", f"{DEV_FEE:,}"),
            ("Receipt Printer", "Thermal receipt printer (USB/Network compatible)", f"{PRINTER_MIN:,} - {PRINTER_MAX:,}"),
            ("Barcode Scanner", "Handheld USB barcode reader for fast checkout", f"{SCANNER_MIN:,} - {SCANNER_MAX:,}"),
            ("cPanel Hosting", "Cloud hosting with cPanel (1 year)", f"{HOSTING_FEE:,} / year"),
            ("Domain Name", "Annual domain registration (price varies by extension)", f"From {DOMAIN_FROM:,}"),
            ("TOTAL ESTIMATE", "All-inclusive first-year project cost (excl. VAT)", f"{TOTAL_MIN:,} - {TOTAL_MAX:,}"),
        ]

        col_w = [38, 92, 50]
        self.set_font("Helvetica", "B", 9)
        self.set_fill_color(*self.PRIMARY)
        self.set_text_color(255, 255, 255)
        for i, cell in enumerate(rows[0]):
            self.cell(col_w[i], 9, cell, border=1, fill=True, align="C" if i == 2 else "L")
        self.ln()

        self.set_font("Helvetica", "", 9)
        for row_idx, row in enumerate(rows[1:], start=1):
            is_total = row_idx == len(rows) - 1
            if is_total:
                self.set_font("Helvetica", "B", 10)
                self.set_fill_color(230, 245, 243)
            else:
                self.set_font("Helvetica", "", 9)
                self.set_fill_color(255, 255, 255) if row_idx % 2 else self.set_fill_color(*self.LIGHT_BG)

            self.set_text_color(*self.DARK)
            for i, cell in enumerate(row):
                align = "R" if i == 2 else "L"
                self.cell(col_w[i], 10 if is_total else 9, cell, border=1, fill=True, align=align)
            self.ln()

        self.ln(4)
        self.set_font("Helvetica", "I", 9)
        self.set_text_color(*self.MUTED)
        self.multi_cell(
            0,
            5,
            "Note: Hardware prices are estimates and may vary slightly based on availability and supplier. "
            "Hosting (KES 2,500/year) and domain (from KES 1,000/year) prices exclude VAT. "
            "Domain cost depends on the extension chosen (e.g. .co.ke, .com). Hosting renews annually.",
        )


def build():
    pdf = ProposalPDF()
    pdf.set_auto_page_break(auto=True, margin=20)
    pdf.set_margins(20, 20, 20)
    pdf.cover_page()

    pdf.add_page()
    pdf.section_title("1. Executive Summary")
    pdf.body_text(
        f"{COMPANY} is pleased to submit this proposal for the supply, customisation, and deployment of a "
        f"modern Point of Sale (POS) system for {CLIENT_BUSINESS}. Our solution streamlines daily "
        "sales operations, inventory tracking, customer management, and receipt printing - helping your "
        "business sell faster, reduce errors, and gain real-time visibility into performance."
    )

    pdf.section_title("2. About the Solution")
    pdf.body_text(
        "We offer a full-featured, web-based POS platform that works on desktop computers, tablets, and "
        "mobile phones. The system is designed for speed at the checkout counter, with barcode scanning, "
        "thermal receipt printing, and an intuitive interface that staff can learn quickly. Data is stored "
        "securely and can be accessed from any device with an internet connection."
    )
    pdf.body_text("The platform includes:")
    features = [
        "Dashboard & Analytics - real-time sales summaries, revenue trends, and business insights",
        "Point of Sale - fast checkout with product search, barcode scan, cart management, and discounts",
        "Mobile POS - sell from a phone or tablet anywhere in the store",
        "Inventory Management - track stock levels, low-stock alerts, and product categories",
        "Customer Management - store customer details and purchase history",
        "Receipt Printing - professional thermal receipts via USB or network printers",
        "Barcode Scanning - instant product lookup with a handheld scanner",
        "Staff & Role Management - control who can access sales, inventory, and settings",
        "User Authentication - secure login with password recovery",
        "Settings & Configuration - customise business name, tax, currency, and printer setup",
        "Progressive Web App (PWA) - install on devices like a native app, works offline-capable",
        "Local Device Service - bridge for USB printers and hardware on Windows/Linux",
    ]
    for f in features:
        pdf.bullet(f)
    pdf.ln(3)

    pdf.section_title("3. Scope of Work")
    scope = [
        "Requirements gathering and business configuration",
        "Custom branding setup (business name, logo, receipt header)",
        "Product catalogue setup assistance (up to initial batch)",
        "Server deployment and hosting configuration",
        "Integration with receipt printer and barcode scanner",
        "Staff account creation and role assignment",
        "On-site or remote training session for staff (1 session)",
        "30 days post-launch technical support",
    ]
    for s in scope:
        pdf.bullet(s)
    pdf.ln(3)

    pdf.section_title("4. Hardware Requirements")
    pdf.body_text("The following hardware is recommended for optimal operation:")
    pdf.bullet(f"Thermal Receipt Printer - KES {PRINTER_MIN:,} to {PRINTER_MAX:,}")
    pdf.bullet(f"USB Barcode Scanner - KES {SCANNER_MIN:,} to {SCANNER_MAX:,}")
    pdf.bullet(f"cPanel Hosting - KES {HOSTING_FEE:,} per year (cloud server for the POS application)")
    pdf.bullet(f"Domain Name - from KES {DOMAIN_FROM:,} per year (excluding VAT; price varies by extension)")
    pdf.bullet("Computer, laptop, or tablet with modern web browser (Chrome, Edge, or Firefox)")
    pdf.bullet("Stable internet connection for cloud-hosted deployment")
    pdf.ln(2)
    pdf.body_text(
        "We can source and deliver compatible hardware on your behalf, or you may purchase equipment "
        "independently. We will assist with setup and configuration regardless."
    )

    pdf.section_title("5. Investment Summary")
    pdf.pricing_table()

    pdf.section_title("6. Payment Terms")
    payments = [
        f"{DEPOSIT_PCT}% deposit (KES {DEPOSIT_AMOUNT:,}) upon acceptance of this proposal",
        f"{100 - DEPOSIT_PCT}% balance (KES {BALANCE_AMOUNT:,}) upon completion and go-live",
        f"Hosting (KES {HOSTING_FEE:,}/year) and domain (from KES {DOMAIN_FROM:,}) payable at setup - prices exclude VAT",
        "Hardware costs payable before delivery or sourced at client's request",
        "Payments accepted via M-Pesa, bank transfer, or cash",
    ]
    for p in payments:
        pdf.bullet(p)
    pdf.ln(3)

    pdf.section_title("7. Implementation Timeline")
    timeline = [
        ("Week 1", "Kick-off, requirements confirmation, server setup, system configuration & product import"),
        ("Week 2", "Hardware integration, staff training, UAT testing, go-live & handover"),
    ]
    pdf.body_text("Estimated delivery: 2 weeks from deposit receipt and hardware availability.")
    pdf.ln(2)
    for phase, desc in timeline:
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(*ProposalPDF.PRIMARY)
        pdf.cell(25, 6, phase)
        pdf.set_font("Helvetica", "", 10)
        pdf.set_text_color(*ProposalPDF.DARK)
        pdf.cell(0, 6, desc, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    pdf.section_title("8. Support & Maintenance")
    pdf.body_text(
        "Your investment includes 30 days of free post-launch support covering bug fixes, configuration "
        "adjustments, and usage guidance. Extended support and maintenance plans are available on request."
    )

    pdf.section_title("9. Terms & Conditions")
    terms = [
        "This proposal is valid for 30 days from the date of issue.",
        "Prices are quoted in Kenyan Shillings (KES) and exclude VAT unless stated otherwise.",
        "Scope changes beyond the agreed deliverables may incur additional charges.",
        "Client is responsible for internet connectivity and electricity at the business premises.",
        "Source code and intellectual property remain with OMAR PROCESSOR DIGITAL SOLUTIONS unless otherwise agreed in writing.",
        "Either party may terminate with 7 days written notice; work completed to date will be invoiced.",
    ]
    for t in terms:
        pdf.bullet(t)
    pdf.ln(3)

    pdf.section_title("10. Acceptance")
    pdf.body_text(
        "To proceed, please sign below and return a copy via email or WhatsApp. We look forward to "
        "partnering with you to modernise your retail operations."
    )
    pdf.ln(8)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(*ProposalPDF.DARK)
    pdf.cell(90, 6, f"Client / Business: {CLIENT_BUSINESS}")
    pdf.cell(0, 6, "Date: _________________", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(10)
    pdf.cell(90, 6, "Signature: ___________________________________")
    pdf.cell(0, 6, "Stamp: _________________", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(14)
    pdf.set_draw_color(*ProposalPDF.MUTED)
    pdf.line(20, pdf.get_y(), 100, pdf.get_y())
    pdf.ln(2)
    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(0, 6, COMPANY)
    pdf.ln()
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 5, f"Email: {EMAIL}")
    pdf.ln()
    pdf.cell(0, 5, f"Phone: {PHONE}")

    pdf.output(str(OUTPUT))
    return OUTPUT


if __name__ == "__main__":
    path = build()
    print(f"Proposal saved to: {path}")
