/**
 * Generates the synthetic Acme engagement in demo/acme and records each file's hash in src/demo/manifest.json.
 * Every name, company and amount is fictional. Run with: npm run demo:build
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const out = path.join(process.cwd(), "demo", "acme");
const SYNTHETIC = "Synthetic demonstration document. All parties and amounts are fictional.";
type Block = { h?: string; p?: string };

async function pdf(title: string, pages: Block[][]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  const date = new Date("2026-01-20T00:00:00Z");
  doc.setCreationDate(date);
  doc.setModificationDate(date);
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const [index, blocks] of pages.entries()) {
    const page = doc.addPage([612, 792]);
    let y = 730;
    const write = (text: string, font: typeof body, size: number, gap: number) => {
      let line = "";
      for (const word of [...text.split(" "), null]) {
        const next = word === null ? line : line ? `${line} ${word}` : word;
        if (word === null || font.widthOfTextAtSize(next, size) > 480) {
          page.drawText(line, { x: 66, y, size, font, color: rgb(0.1, 0.12, 0.18) });
          y -= size * 1.45;
          line = word ?? "";
        } else line = next;
      }
      y -= gap;
    };
    if (index === 0) write(title, bold, 17, 8);
    for (const block of blocks) {
      if (block.h) write(block.h, bold, 11.5, 2);
      if (block.p) write(block.p, body, 10, 7);
    }
    page.drawText(SYNTHETIC, { x: 66, y: 40, size: 8, font: body, color: rgb(0.45, 0.45, 0.5) });
  }
  return doc.save();
}

async function docx(title: string, blocks: Block[]): Promise<Uint8Array> {
  const doc = new Document({
    title, creator: "Synthetic fixture",
    sections: [{
      children: [
        new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }),
        new Paragraph({ children: [new TextRun({ text: SYNTHETIC, italics: true })] }),
        ...blocks.flatMap((b) => [
          ...(b.h ? [new Paragraph({ text: b.h, heading: HeadingLevel.HEADING_2 })] : []),
          ...(b.p ? [new Paragraph({ text: b.p })] : []),
        ]),
      ],
    }],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

const sow = () => pdf("Statement of Work SOW-2026-014", [
  [
    { p: "Acme Customer Portal Redevelopment" },
    { p: "This Statement of Work is between Acme Corporation (the Customer) and Larkfield Software Ltd (the Supplier). It takes effect on 2 February 2026." },
    { h: "1. Purpose", p: "The Supplier will replace the Customer's existing self-service portal with a new web application covering account management, orders, invoices and support requests." },
    { h: "2. Scope", p: "The scope is limited to the deliverables described in the milestones in section 4. Work that is not described there is out of scope and requires a written change order signed by both parties before it starts." },
    { h: "3. Fees", p: "The total fixed fee under this Statement of Work is $100,000.00, payable in US dollars by milestone as set out in section 4. Fees exclude applicable taxes." },
    { p: "The Supplier may invoice a milestone in instalments, provided that the instalments do not exceed the milestone fee. Invoices are payable within 30 days." },
  ],
  [
    { h: "4. Milestones and billing" },
    { p: "4.1 Milestone M1, Discovery and Solution Design. Fee: $15,000.00. Billable on the Customer's written acceptance of the solution design document. Target date: 27 February 2026." },
    { p: "4.2 Milestone M2, UX and Interface Design. Fee: $20,000.00. Billable on the Customer's written acceptance of the design system and clickable prototype. Target date: 27 March 2026." },
    { p: "4.3 Milestone M3, Core Portal Build. Fee: $30,000.00. Billable on the Customer's written acceptance of the account, order and invoice modules. Target date: 12 June 2026." },
    { p: "4.4 Milestone M4, ERP and Billing Integrations. Fee: $15,000.00. Billable on the Customer's written acceptance of the order and invoice integrations. Target date: 17 July 2026." },
    { p: "4.5 Milestone M5, User Acceptance Testing and Go-Live. Fee: $15,000.00. Billable on the Customer's written acceptance of the production release. Target date: 21 August 2026." },
    { p: "4.6 Milestone M6, Hypercare Completion. Fee: $5,000.00. Billable on the Customer's written acceptance of the hypercare closing report. Target date: 15 December 2026." },
  ],
  [
    { h: "5. Acceptance", p: "The Customer will accept or reject each milestone in writing within ten business days of delivery. Acceptance must identify the milestone and must not be conditional on further approval." },
    { h: "6. Changes", p: "A change order takes effect only when signed by an authorised representative of both parties. Each change order states whether it adds a new deliverable or changes an existing fee." },
    { h: "7. Signatures", p: "Signed for Acme Corporation: Dana Whitlock, Director of Digital Services, 30 January 2026." },
    { p: "Signed for Larkfield Software Ltd: Priya Raman, Chief Operating Officer, 30 January 2026." },
  ],
]);

const changeOrder = (n: number, subject: string, terms: Block[], signatures: string[]) =>
  docx(`Change Order CO-${n}`, [
    { p: `Statement of Work SOW-2026-014. ${subject}` },
    ...terms,
    { h: "Signatures" },
    ...signatures.map((p) => ({ p })),
  ]);

const delivery = `LARKFIELD SOFTWARE LTD
Project delivery log: Acme Customer Portal Redevelopment
Synthetic demonstration document. All parties and amounts are fictional.

2026-02-20  M1 completed. Solution design document v1.2 delivered to Acme.

2026-03-23  M2 completed. Design system and clickable prototype delivered to Acme.

2026-06-05  M3 completed. Account, order and invoice modules deployed to staging, including the multi-entity account switching added by CO-1.

2026-06-12  CO-3 completed. Migration of 41,000 legacy customer records finished and reconciled.

2026-07-10  M4 completed. ERP order sync and billing integration deployed to staging and handed over for review.

2026-07-24  CO-2 completed. Single sign-on through Acme's identity provider deployed to staging.

2026-08-07  Built a custom sales analytics export for Acme's regional sales managers after a verbal request in the weekly stand-up. About 42 hours. No change order was raised.

2026-08-17  M5 completed. User acceptance testing closed and the production release is live.

2026-09-04  CO-4 preparation under way. Accessibility audit checklist drafted while we wait for Acme to approve the change order.

2026-09-25  M6 under way. Hypercare support in progress. The closing report is planned for December.
`;

const acceptance = `ACCEPTANCE CORRESPONDENCE
Acme Customer Portal Redevelopment
Synthetic demonstration document. All parties and amounts are fictional.

From: Dana Whitlock, Acme Corporation
Date: 27 February 2026
Subject: M1 acceptance
We accept Milestone M1, Discovery and Solution Design, as complete. Please proceed to design.

From: Dana Whitlock, Acme Corporation
Date: 27 March 2026
Subject: M2 acceptance
Milestone M2, UX and Interface Design, is accepted. The prototype tested well with our service team.

From: Dana Whitlock, Acme Corporation
Date: 12 June 2026
Subject: M3 acceptance
We accept Milestone M3, Core Portal Build, including the account switching covered by CO-1.

From: Dana Whitlock, Acme Corporation
Date: 19 June 2026
Subject: CO-3 acceptance
The data migration under change order CO-3 is accepted. Record counts match our legacy system.

From: Dana Whitlock, Acme Corporation
Date: 17 July 2026
Subject: M4 acceptance
Confirming our acceptance of Milestone M4, ERP and Billing Integrations. Orders and invoices are syncing correctly.

From: Dana Whitlock, Acme Corporation
Date: 31 July 2026
Subject: CO-2 acceptance
We accept the single sign-on work delivered under change order CO-2.

From: Dana Whitlock, Acme Corporation
Date: 21 August 2026
Subject: M5 acceptance
Milestone M5, User Acceptance Testing and Go-Live, is accepted. Thank you to the team for a smooth launch.

From: Marcus Oyelaran, Acme Corporation
Date: 3 September 2026
Subject: CO-4 accessibility audit
The accessibility proposal looks good in principle. I still need to check the budget with procurement before we go ahead.
`;

const header = "invoice_number,invoice_date,type,line_number,line_description,amount,currency,status\r\n";
const invoices = header + [
  'INV-2041,2026-03-02,Invoice,1,"Milestone M1: Discovery and Solution Design","15,000.00",USD,Paid',
  'INV-2048,2026-04-01,Invoice,1,"Milestone M2: UX and Interface Design","18,000.00",USD,Paid',
  'INV-2055,2026-05-04,Invoice,1,"Milestone M3: Core Portal Build, first instalment","20,000.00",USD,Paid',
  'INV-2063,2026-06-15,Invoice,1,"Milestone M3: Core Portal Build, final instalment including CO-1","18,500.00",USD,Paid',
  'CN-0007,2026-06-22,Credit note,1,"Credit against INV-2063, Milestone M3: duplicated environment charge","-1,500.00",USD,Applied',
  'INV-2066,2026-06-22,Invoice,1,"Change order CO-3: Legacy data migration","5,000.00",USD,Paid',
].join("\r\n") + "\r\n";
const refresh = header + [
  'INV-2066,2026-06-22,Invoice,1,"Change order CO-3: Legacy data migration","5,000.00",USD,Paid',
  'INV-2079,2026-08-24,Invoice,1,"Milestone M5: User Acceptance Testing and Go-Live","15,000.00",USD,Sent',
].join("\r\n") + "\r\n";

async function main() {
  const files: Record<string, Uint8Array> = {
    "01-statement-of-work.pdf": await sow(),
    "02-change-order-1.docx": await changeOrder(1, "Multi-entity account switching.", [
      { h: "Change", p: "This change order modifies Milestone M3, Core Portal Build. The Milestone M3 fee increases by $7,000.00, from $30,000.00 to $37,000.00, to include multi-entity account switching." },
      { h: "Billing", p: "The increase is billable together with Milestone M3, on the Customer's written acceptance of that milestone. All other terms are unchanged." },
    ], ["Signed for Acme Corporation: Dana Whitlock, 17 April 2026.", "Signed for Larkfield Software Ltd: Priya Raman, 17 April 2026."]),
    "03-change-order-2.docx": await changeOrder(2, "Single sign-on.", [
      { h: "Change", p: "This change order adds a new deliverable: single sign-on through the Customer's identity provider. The fixed fee is $6,000.00, billable on the Customer's written acceptance of the single sign-on work." },
      { h: "Effect", p: "This fee is in addition to the fees in the Statement of Work and does not change any existing milestone." },
    ], ["Signed for Acme Corporation: Dana Whitlock, 5 June 2026.", "Signed for Larkfield Software Ltd: Priya Raman, 8 June 2026."]),
    "04-change-order-3.docx": await changeOrder(3, "Legacy data migration.", [
      { h: "Change", p: "This change order adds a new deliverable: migration of legacy customer records. The fixed fee is $5,000.00, billable on the Customer's written acceptance of the migrated data." },
      { h: "Effect", p: "This fee is in addition to the fees in the Statement of Work and does not change any existing milestone." },
    ], ["Signed for Acme Corporation: Dana Whitlock, 8 May 2026.", "Signed for Larkfield Software Ltd: Priya Raman, 8 May 2026."]),
    "05-change-order-4.docx": await changeOrder(4, "Accessibility audit.", [
      { h: "Change", p: "This change order adds a new deliverable: an accessibility audit of the customer portal. The fixed fee is $4,500.00, billable on the Customer's written acceptance of the audit report." },
    ], ["Signed for Acme Corporation: ______________________  Date: ____________", "Signed for Larkfield Software Ltd: ______________________  Date: ____________"]),
    "06-delivery-log.txt": new TextEncoder().encode(delivery),
    "07-acceptance-correspondence.txt": new TextEncoder().encode(acceptance),
    "08-invoice-export.csv": new TextEncoder().encode(invoices),
    "09-invoice-export-refresh.csv": new TextEncoder().encode(refresh),
  };
  fs.mkdirSync(out, { recursive: true });
  const manifest: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(files)) {
    fs.writeFileSync(path.join(out, name), bytes);
    manifest[name] = createHash("sha256").update(bytes).digest("hex");
  }
  fs.writeFileSync(path.join(process.cwd(), "src", "demo", "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${Object.keys(files).length} files to ${out}`);
}
void main();
