"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateOrderPdfBuffer = generateOrderPdfBuffer;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pdfkit_1 = __importDefault(require("pdfkit"));
const Settings_1 = require("../models/Settings");
const sanitize_1 = require("../utils/sanitize");
const CAP_HEX_MAP = {
    'dark blue': '#153E7E',
    'light blue': '#3B9AD9',
    'dark green': '#185A2A',
    'light green': '#49B649',
    purple: '#6D3B8E',
    black: '#1F2429',
    red: '#D92D20',
    orange: '#F58220',
    'golden yellow': '#EAAA08',
    white: '#F4F6F8',
};
const BODY_HEX_MAP = {
    white: '#F5F7FA',
    black: '#23272D',
    natural: '#ECE8DF',
    pearl: '#EAECEF',
    gold: '#D4AF37',
};
function resolveCapHex(name, hex) {
    if (hex && /^#[0-9a-f]{6}$/i.test(hex))
        return hex;
    if (!name)
        return '#287A38';
    return CAP_HEX_MAP[name.trim().toLowerCase()] || '#287A38';
}
function resolveBodyHex(name) {
    if (!name)
        return '#F5F7FA';
    return BODY_HEX_MAP[name.trim().toLowerCase()] || '#F5F7FA';
}
function toPdfFriendlyImageUrl(url) {
    if (url.includes('res.cloudinary.com') && url.includes('/image/upload/') && !url.includes('/f_png')) {
        return url.replace('/image/upload/', '/image/upload/f_png,w_160,h_160,c_fit/');
    }
    return url;
}
function isSupportedPdfImage(buf) {
    if (buf.length < 4)
        return false;
    // PNG: 89 50 4E 47
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    // JPEG: FF D8 FF
    const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    return isPng || isJpg;
}
async function fetchImageBuffer(url) {
    if (!url || !/^https?:\/\//i.test(url))
        return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
        const res = await fetch(toPdfFriendlyImageUrl(url), { signal: controller.signal });
        if (!res.ok)
            return null;
        const ab = await res.arrayBuffer();
        const buf = Buffer.from(ab);
        return isSupportedPdfImage(buf) ? buf : null;
    }
    catch {
        return null;
    }
    finally {
        clearTimeout(timer);
    }
}
function drawFallbackBottleGraphic(doc, x, y, size, bodyColour, capRequired, capHex) {
    doc.save();
    doc.roundedRect(x, y, size, size, 4).fillAndStroke('#F7F8FA', '#D0D5DD');
    const cx = x + size / 2;
    const bodyColor = resolveBodyHex(bodyColour);
    // Bottle body
    doc.roundedRect(cx - 8, y + 13, 16, size - 17, 3).fillAndStroke(bodyColor, '#475467');
    // Bottle neck
    doc.rect(cx - 4, y + 9, 8, 5).fillAndStroke(bodyColor, '#475467');
    // Cap if required
    if (capRequired !== false) {
        doc.roundedRect(cx - 5, y + 4, 10, 6, 1.5).fillAndStroke(capHex || '#287A38', '#1F2429');
    }
    doc.restore();
}
let cachedLogoBuffer;
function getCompanyLogoBuffer() {
    if (cachedLogoBuffer !== undefined)
        return cachedLogoBuffer;
    try {
        const logoPath = path_1.default.resolve(process.cwd(), 'public/logo.png');
        cachedLogoBuffer = fs_1.default.existsSync(logoPath) ? fs_1.default.readFileSync(logoPath) : null;
    }
    catch {
        cachedLogoBuffer = null;
    }
    return cachedLogoBuffer;
}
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
        : input.forceHidePrice
            ? false
            : input.forceShowPrice
                ? true
                : input.order.pricingModeSnapshot !== 'HIDDEN' && settings?.pricingVisibility !== 'HIDDEN';
    // Fetch all unique product images in parallel (2.5s timeout each)
    const uniqueUrls = Array.from(new Set(items.map((i) => i.productImage).filter((u) => Boolean(u))));
    const imageEntries = await Promise.all(uniqueUrls.map(async (url) => [url, await fetchImageBuffer(url)]));
    const imageMap = new Map(imageEntries);
    return new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({ size: 'A4', margin: 36, bufferPages: true });
        const chunks = [];
        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
        const logoBuf = getCompanyLogoBuffer();
        const drawHeader = () => {
            if (logoBuf) {
                try {
                    doc.image(logoBuf, 36, 30, { height: 28 });
                }
                catch {
                    doc.fillColor('#185A2A').fontSize(16).font('Helvetica-Bold').text(companyName.toUpperCase(), 36, 36);
                }
            }
            else {
                doc.fillColor('#185A2A').fontSize(16).font('Helvetica-Bold').text(companyName.toUpperCase(), 36, 36);
            }
            doc
                .fillColor('#333333')
                .fontSize(8)
                .font('Helvetica')
                .text(`Adm. Office: ${admOffice}`, 36, 60)
                .text(`Works: ${works}`, 36, 70)
                .text(`Phone / WhatsApp: ${phone}`, 36, 80);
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
            doc.text('#', 40, y + 7, { width: 16 });
            doc.text('Image & Product', 58, y + 7, { width: 162 });
            doc.text('Size & Body', 224, y + 7, { width: 72 });
            doc.text('Cap Colour & Accessories', 300, y + 7, { width: 132 });
            doc.text('Qty (Pcs / Packs)', 434, y + 7, { width: 64, align: 'right' });
            if (showPrice) {
                doc.text('Amount', 500, y + 7, { width: 55, align: 'right' });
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
            const capHex = resolveCapHex(item.capColourName, item.capColourHex);
            const hasSplit = Array.isArray(item.capSplit) && item.capSplit.length > 1;
            const capText = item.capRequired
                ? hasSplit
                    ? item.capSplit.map((s) => `${s.capColourName}: ${s.quantity}`).join(', ')
                    : `${item.capColourName || 'Standard'}${item.capTypeName ? ` (${item.capTypeName})` : ''}${item.secondaryCapColourName ? ` / 2nd: ${item.secondaryCapColourName}` : ''}`
                : 'Without Cap';
            const qtyBreakdown = isProduction
                ? `Bottle: ${item.quantityPieces} | Cap: ${item.capRequired ? item.quantityPieces : 0}`
                : `Incl: ${(item.includedComponents || []).join(', ') || '-'}`;
            const detailsText = `${qtyBreakdown}\nAcc: ${accessoriesText}`;
            const capTitleHeight = doc.heightOfString(capText, { width: 118 });
            const textHeight = doc.heightOfString(detailsText, { width: 132 });
            const rowHeight = Math.max(52, capTitleHeight + textHeight + 18);
            if (cursorY + rowHeight > 745) {
                doc.addPage();
                drawHeader();
                cursorY = drawTableHeader(104);
            }
            // Row index
            doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8.5);
            doc.text(String(index + 1), 40, cursorY + 4, { width: 16 });
            // Product image or fallback vector bottle
            const imgBuf = item.productImage ? imageMap.get(item.productImage) : null;
            const imgX = 58;
            const imgY = cursorY;
            if (imgBuf) {
                try {
                    doc.save();
                    doc.roundedRect(imgX, imgY, 38, 38, 4).stroke('#E4E7EC');
                    doc.image(imgBuf, imgX + 1, imgY + 1, { fit: [36, 36], align: 'center', valign: 'center' });
                    doc.restore();
                }
                catch {
                    drawFallbackBottleGraphic(doc, imgX, imgY, 38, item.bodyColour, item.capRequired, capHex);
                }
            }
            else {
                drawFallbackBottleGraphic(doc, imgX, imgY, 38, item.bodyColour, item.capRequired, capHex);
            }
            // Product name & SKU next to image
            doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8.5).text(item.productName, 102, cursorY + 2, { width: 118 });
            doc.font('Helvetica').fontSize(7.5).fillColor('#4B5563').text(`SKU: ${item.sku}`, 102, cursorY + 15, { width: 118 });
            // Capacity + Body colour swatch
            doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8.5).text(item.capacityLabel, 224, cursorY + 2, { width: 72 });
            doc.save();
            doc.circle(229, cursorY + 20, 4.5).fillAndStroke(resolveBodyHex(item.bodyColour), '#475467');
            doc.restore();
            doc.fillColor('#111111').font('Helvetica').fontSize(8).text(item.bodyColour, 237, cursorY + 16, { width: 59 });
            // Cap colour swatch(es) + Cap & Accessories details
            if (item.capRequired) {
                if (hasSplit) {
                    let swatchX = 304;
                    item.capSplit.slice(0, 4).forEach((s) => {
                        doc.save();
                        doc.circle(swatchX, cursorY + 6, 4).fillAndStroke(resolveCapHex(s.capColourName, s.capColourHex), '#1F2429');
                        doc.restore();
                        swatchX += 9;
                    });
                    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8).text(capText, swatchX + 2, cursorY + 2, { width: Math.max(85, 432 - swatchX) });
                }
                else {
                    doc.save();
                    doc.circle(305, cursorY + 6, 5).fillAndStroke(capHex, '#1F2429');
                    doc.restore();
                    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8.2).text(capText, 314, cursorY + 2, { width: 118 });
                }
            }
            else {
                doc.fillColor('#991B1B').font('Helvetica-Bold').fontSize(8.2).text('WITHOUT CAP', 300, cursorY + 2, { width: 132 });
            }
            doc.fillColor('#333333').font('Helvetica').fontSize(7.6).text(detailsText, 300, cursorY + Math.max(16, capTitleHeight + 5), { width: 132 });
            // Quantity (pieces & packs)
            doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9).text(`${item.quantityPieces} pcs`, 434, cursorY + 2, {
                width: 64,
                align: 'right',
            });
            doc
                .font('Helvetica')
                .fontSize(7.6)
                .fillColor('#4B5563')
                .text(`${item.packCount} x ${item.piecesPerPack}`, 434, cursorY + 15, { width: 64, align: 'right' });
            if (showPrice) {
                doc
                    .fillColor('#111111')
                    .font('Helvetica-Bold')
                    .fontSize(8.5)
                    .text((0, sanitize_1.formatPaiseToINR)(item.lineTotalPaise), 500, cursorY + 2, { width: 55, align: 'right' });
            }
            cursorY += rowHeight;
            doc.moveTo(36, cursorY - 4).lineTo(559, cursorY - 4).strokeColor('#E4E7EC').lineWidth(0.5).stroke();
        });
        cursorY += 10;
        if (cursorY > 710) {
            doc.addPage();
            drawHeader();
            cursorY = 110;
        }
        // Totals & Notes
        doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10);
        doc.text(`Total Lines: ${items.length}   |   Total Quantity: ${items.reduce((s, i) => s + i.quantityPieces, 0).toLocaleString('en-IN')} pieces`, 36, cursorY);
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
            doc.rect(36, cursorY - 3, 523, 24).fillAndStroke('#FFFBEB', '#F59E0B');
            doc.fillColor('#92400E').font('Helvetica-Bold').fontSize(8.5).text('Production Note:', 42, cursorY + 4);
            doc.font('Helvetica').text(input.order.productionInstructions, 128, cursorY + 4, { width: 424 });
            cursorY += 32;
        }
        if (isProduction) {
            cursorY += 10;
            doc
                .fillColor('#333333')
                .font('Helvetica-Bold')
                .fontSize(8.5)
                .text('Operator: ______________________     Checked Qty: _____________     Date: ____________', 36, cursorY);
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