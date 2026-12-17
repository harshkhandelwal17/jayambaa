"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateOrderPdfBuffer = generateOrderPdfBuffer;
const pdfkit_1 = __importDefault(require("pdfkit"));
const Settings_1 = require("../models/Settings");
const sanitize_1 = require("../utils/sanitize");
async function generateOrderPdfBuffer(input) {
    const settings = await Settings_1.Settings.findOne({ key: 'GLOBAL' }).lean();
    const companyName = settings?.companyName || 'Amba Plastolite';
    const admOffice = settings?.admOffice || '71 Anand Nagar, Behind Sapna Sangeeta, Indore, 452001, M.P. - India';
    const works = settings?.worksAddress || '128 Bardana Mandi, Patthar Mudla Road, Palda, Indore, 452001, M.P. - India';
    const phone = settings?.phone || '+91 98260 68066';
    const items = input.revision?.snapshot?.items || input.order.items;
    const revNumber = input.revision?.revisionNumber ?? input.order.currentRevision;
    const isSuperseded = Boolean(input.revision?.superseded || input.productionJob?.superseded);
    const isProduction = input.kind === 'PRODUCTION_JOB_SHEET';
    const showPrice = isProduction
        ? Boolean(settings?.showPricingOnProductionPdf) && input.order.pricingModeSnapshot !== 'HIDDEN'
        : input.order.pricingModeSnapshot !== 'HIDDEN';
    return new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({ size: 'A4', margin: 36, bufferPages: true });
        const chunks = [];
        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
        const drawHeader = () => {
            doc.fillColor('#185A2A').fontSize(16).font('Helvetica-Bold').text(companyName.toUpperCase(), 36, 36);
            doc
                .fillColor('#333333')
                .fontSize(8)
                .font('Helvetica')
                .text(`Adm. Office: ${admOffice}`, 36, 56)
                .text(`Works: ${works}`, 36, 67)
                .text(`Phone / WhatsApp: ${phone}`, 36, 78);
            const docTitle = input.kind === 'PRODUCTION_JOB_SHEET'
                ? 'PRODUCTION JOB SHEET'
                : input.kind === 'CONFIRMED_ORDER'
                    ? 'CONFIRMED ORDER'
                    : 'CUSTOMER ORDER RECEIPT';
            doc.fillColor('#111111').fontSize(13).font('Helvetica-Bold').text(docTitle, 350, 36, { align: 'right', width: 209 });
            doc
                .fontSize(9)
                .font('Helvetica')
                .text(`Order No: ${input.order.orderNumber}`, 350, 56, { align: 'right', width: 209 })
                .text(`Revision: R${revNumber}${isSuperseded ? ' (SUPERSEDED)' : ''}`, 350, 68, { align: 'right', width: 209 })
                .text(`Date: ${new Date(input.order.createdAt).toLocaleDateString('en-IN')}`, 350, 80, {
                align: 'right',
                width: 209,
            });
            doc.moveTo(36, 94).lineTo(559, 94).strokeColor('#287A38').lineWidth(1.5).stroke();
        };
        const drawTableHeader = (y) => {
            doc.rect(36, y, 523, 22).fill('#EDF5EF');
            doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8.5);
            doc.text('#', 42, y + 7, { width: 20 });
            doc.text('Product & SKU', 62, y + 7, { width: 145 });
            doc.text('Capacity / Body', 210, y + 7, { width: 80 });
            doc.text('Cap & Accessories', 292, y + 7, { width: 135 });
            doc.text('Qty (Pcs / Packs)', 430, y + 7, { width: 65, align: 'right' });
            if (showPrice) {
                doc.text('Amount', 498, y + 7, { width: 57, align: 'right' });
            }
            return y + 26;
        };
        drawHeader();
        if (isSuperseded) {
            doc.rect(36, 100, 523, 20).fill('#FEE2E2');
            doc
                .fillColor('#991B1B')
                .font('Helvetica-Bold')
                .fontSize(9.5)
                .text('SUPERSEDED DOCUMENT — REFER TO LATEST REVISION BEFORE MANUFACTURING', 42, 106, {
                align: 'center',
                width: 511,
            });
        }
        let cursorY = isSuperseded ? 128 : 104;
        // Customer / Reference Block
        doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9.5);
        if (isProduction) {
            doc.text(`Customer Ref: ${input.order.customerSnapshot.companyName} (${input.order.customerSnapshot.customerCode})`, 36, cursorY);
            doc.font('Helvetica').fontSize(8.5);
            cursorY += 14;
            doc.text(`Priority: ${input.order.priority}   |   Status: ${input.order.status}`, 36, cursorY);
            if (input.order.confirmedAt) {
                doc.text(`Approved: ${new Date(input.order.confirmedAt).toLocaleString('en-IN')}`, 320, cursorY);
            }
            if (input.productionJob?.approvedByName) {
                cursorY += 13;
                doc.text(`Authorized By: ${input.productionJob.approvedByName}`, 36, cursorY);
            }
        }
        else {
            const c = input.order.customerSnapshot;
            doc.text(`Customer: ${c.companyName} (${c.customerCode})`, 36, cursorY);
            doc.font('Helvetica').fontSize(8.5);
            cursorY += 13;
            doc.text(`Contact: ${c.contactName}  |  Mobile: ${c.mobile}  |  GST: ${c.gstNumber || 'N/A'}`, 36, cursorY);
            cursorY += 12;
            doc.text(`Delivery: ${c.deliveryAddress}, ${c.city}, ${c.state}`, 36, cursorY, { width: 523 });
        }
        cursorY += 20;
        cursorY = drawTableHeader(cursorY);
        items.forEach((item, index) => {
            const accessoriesText = item.accessories && item.accessories.length > 0
                ? item.accessories.map((a) => `${a.label} (${a.quantity})`).join(', ')
                : 'None';
            const capText = item.capRequired
                ? `Cap: ${item.capColourName || 'Std'}${item.secondaryCapColourName ? ` / 2nd: ${item.secondaryCapColourName}` : ''}`
                : 'Without Cap';
            const fullCapAndAcc = `${capText}\nIncl: ${(item.includedComponents || []).join(', ') || '-'}\nAcc: ${accessoriesText}`;
            const rowHeight = Math.max(42, doc.heightOfString(fullCapAndAcc, { width: 135 }) + 12);
            if (cursorY + rowHeight > 760) {
                doc.addPage();
                drawHeader();
                cursorY = drawTableHeader(104);
            }
            doc.fillColor('#111111').font('Helvetica').fontSize(8.5);
            doc.text(String(index + 1), 42, cursorY, { width: 20 });
            doc.font('Helvetica-Bold').text(item.productName, 62, cursorY, { width: 145 });
            doc.font('Helvetica').fontSize(7.5).fillColor('#4B5563').text(`SKU: ${item.sku}`, 62, cursorY + 12, { width: 145 });
            doc.fillColor('#111111').fontSize(8.5);
            doc.text(`${item.capacityLabel}\nBody: ${item.bodyColour}`, 210, cursorY, { width: 80 });
            doc.fontSize(7.8).text(fullCapAndAcc, 292, cursorY, { width: 135 });
            doc.font('Helvetica-Bold').fontSize(8.5).text(`${item.quantityPieces} pcs`, 430, cursorY, {
                width: 65,
                align: 'right',
            });
            doc
                .font('Helvetica')
                .fontSize(7.5)
                .text(`(${item.packCount} x ${item.piecesPerPack})`, 430, cursorY + 12, { width: 65, align: 'right' });
            if (showPrice) {
                doc
                    .font('Helvetica-Bold')
                    .fontSize(8.5)
                    .text((0, sanitize_1.formatPaiseToINR)(item.lineTotalPaise), 498, cursorY, { width: 57, align: 'right' });
            }
            cursorY += rowHeight;
            doc.moveTo(36, cursorY - 4).lineTo(559, cursorY - 4).strokeColor('#E4E7EC').lineWidth(0.5).stroke();
        });
        cursorY += 10;
        if (cursorY > 730) {
            doc.addPage();
            drawHeader();
            cursorY = 110;
        }
        // Totals & Notes
        doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10);
        doc.text(`Total Lines: ${items.length}   |   Total Quantity: ${items.reduce((s, i) => s + i.quantityPieces, 0)} pieces`, 36, cursorY);
        if (showPrice) {
            const totalPaise = items.reduce((s, i) => s + (i.lineTotalPaise || 0), 0);
            doc.text(`Total Amount: ${(0, sanitize_1.formatPaiseToINR)(totalPaise)}`, 360, cursorY, { align: 'right', width: 199 });
        }
        cursorY += 20;
        if (!isProduction && input.order.customerNote) {
            doc.font('Helvetica-Bold').fontSize(8.5).text('Customer Note:', 36, cursorY);
            doc.font('Helvetica').text(input.order.customerNote, 115, cursorY, { width: 440 });
            cursorY += 18;
        }
        if (input.order.productionInstructions) {
            doc.font('Helvetica-Bold').fontSize(8.5).text('Production Instructions:', 36, cursorY);
            doc.font('Helvetica').text(input.order.productionInstructions, 145, cursorY, { width: 410 });
        }
        // Page footers
        const range = doc.bufferedPageRange();
        for (let i = range.start; i < range.start + range.count; i++) {
            doc.switchToPage(i);
            doc
                .fillColor('#6B7280')
                .fontSize(7.5)
                .text(`${companyName} — B2B Order & Production Document   |   Page ${i + 1} of ${range.count}`, 36, 805, { align: 'center', width: 523 });
        }
        doc.end();
    });
}
//# sourceMappingURL=pdfService.js.map