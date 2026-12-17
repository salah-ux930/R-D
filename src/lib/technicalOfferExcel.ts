import * as XLSX from 'xlsx';
import type { LineItem, TechBomRow, TechSpecRow, TechnicalOffer } from '../types/erp';

export interface TechnicalOfferParseStats {
  leftCount: number;
  rightCount: number;
  bomCount: number;
  truncated: boolean;
}

export interface TechnicalOfferParseResult {
  offer: TechnicalOffer;
  stats: TechnicalOfferParseStats;
}

const MAX_SPECS_PER_COL = 40;
const MAX_BOM_ROWS = 80;

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\r\n/g, ' ').replace(/\n/g, ' ').trim();
}

function normToken(value: string): string {
  return value.toLowerCase().replace(/[:：\s_\-./]+/g, '');
}

function isQtyHeader(val: string): boolean {
  const n = normToken(val);
  return n === 'qty' || n === 'quantity' || n === 'الكمية' || n === 'كمية' || n === 'العدد';
}

function isDescHeader(val: string): boolean {
  const n = normToken(val);
  return (
    n === 'description' ||
    n === 'desc' ||
    n === 'itemdescription' ||
    n === 'التوصيف' ||
    n === 'الوصف' ||
    n === 'البيان' ||
    n === 'المكون' ||
    n === 'المكونات'
  );
}

function isTypeHeader(val: string): boolean {
  const n = normToken(val);
  return (
    n === 'type' ||
    n === 'typemodel' ||
    n === 'model' ||
    n === 'partno' ||
    n === 'partnumber' ||
    n === 'النوع' ||
    n === 'الموديل' ||
    n === 'الطراز'
  );
}

function isBrandHeader(val: string): boolean {
  const n = normToken(val);
  return (
    n === 'brand' ||
    n === 'maker' ||
    n === 'manufacturer' ||
    n === 'make' ||
    n === 'الماركة' ||
    n === 'المصنع' ||
    n === 'الشركة'
  );
}

function isBannerOrMetaRow(cells: string[], itemDescHint?: string): boolean {
  const nonEmpty = cells.map((c, idx) => ({ text: c, idx })).filter((c) => c.text.length > 0);
  if (nonEmpty.length === 0) return true;

  const joinedNorm = normToken(nonEmpty.map((c) => c.text).join(' '));
  if (
    joinedNorm === 'technicaloffer' ||
    joinedNorm === 'العرضالفني' ||
    joinedNorm === 'العرضالفنى' ||
    joinedNorm.startsWith('technicalofferل')
  ) {
    return true;
  }

  // Matches the Item | <Description> | QTY | <Qty> header bar in ME-TS-301
  const hasItemWord = nonEmpty.some((c) => {
    const n = normToken(c.text);
    return n === 'item' || n === 'البند';
  });
  const hasQtyWord = nonEmpty.some((c) => isQtyHeader(c.text));
  if (hasItemWord && hasQtyWord) return true;

  // Single cell repeating the line item description
  if (
    nonEmpty.length === 1 &&
    itemDescHint &&
    normToken(nonEmpty[0].text) === normToken(itemDescHint)
  ) {
    return true;
  }

  return false;
}

function splitSpecCell(raw: string): TechSpecRow | null {
  const text = raw.trim();
  if (!text) return null;

  const colonIdx = text.search(/[:：]/);
  if (colonIdx > 0) {
    const label = text.slice(0, colonIdx).trim().slice(0, 120);
    const value = text.slice(colonIdx + 1).trim().slice(0, 120);
    if (!label && !value) return null;
    return { label, value };
  }

  return { label: text.slice(0, 120), value: '' };
}

interface BomHeaderMatch {
  rowIdx: number;
  qtyCol: number;
  descCol: number;
  typeCol: number;
  brandCol: number;
}

function findBomHeaderRow(rows: string[][]): BomHeaderMatch | null {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    let qtyCol = -1;
    let descCol = -1;
    let typeCol = -1;
    let brandCol = -1;

    for (let c = 0; c < row.length; c++) {
      const val = row[c];
      if (!val) continue;
      if (qtyCol === -1 && isQtyHeader(val)) qtyCol = c;
      else if (descCol === -1 && isDescHeader(val)) descCol = c;
      else if (typeCol === -1 && isTypeHeader(val)) typeCol = c;
      else if (brandCol === -1 && isBrandHeader(val)) brandCol = c;
    }

    // Must have at least Description plus one other BOM column (usually QTY / TYPE / BRAND)
    if (descCol !== -1 && (qtyCol !== -1 || typeCol !== -1 || brandCol !== -1)) {
      return {
        rowIdx: r,
        qtyCol: qtyCol !== -1 ? qtyCol : 0,
        descCol,
        typeCol: typeCol !== -1 ? typeCol : descCol + 1,
        brandCol: brandCol !== -1 ? brandCol : descCol + 2,
      };
    }
  }
  return null;
}

function looksLikeSpecSectionHeader(row: string[], nextRow: string[] | undefined): {
  leftCol: number;
  rightCol: number;
  leftTitle: string;
  rightTitle: string;
} | null {
  const filled = row
    .map((text, col) => ({ text, col }))
    .filter((cell) => cell.text.length > 0);

  if (filled.length < 2) return null;

  // Pattern A: [ "1", "ELECTRICAL CHARACTERISTICS", "ENCLOSURE" ] (ME-TS-301 template)
  if (filled.length === 3 && /^\d+$/.test(filled[0].text)) {
    return {
      leftCol: filled[1].col,
      rightCol: filled[2].col,
      leftTitle: filled[1].text.slice(0, 80),
      rightTitle: filled[2].text.slice(0, 80),
    };
  }

  // Pattern B: Two header cells (no colon in either, or known keywords like ELECTRICAL / ENCLOSURE / المواصفات)
  if (filled.length === 2) {
    const first = filled[0];
    const second = filled[1];
    const knownHeader =
      /electrical|enclosure|characteristic|mechanical|general|spec|مواصفات|كهرب|هيكل|لوحة/i.test(
        `${first.text} ${second.text}`
      );
    const neitherHasColon = !first.text.includes(':') && !second.text.includes(':');
    const nextHasColon =
      nextRow?.some((c) => c.includes(':') || c.includes('：')) ?? false;

    if (knownHeader || (neitherHasColon && nextHasColon)) {
      return {
        leftCol: first.col,
        rightCol: second.col,
        leftTitle: first.text.slice(0, 80),
        rightTitle: second.text.slice(0, 80),
      };
    }
  }

  return null;
}

export function readExcelWorkbook(buffer: ArrayBuffer): XLSX.WorkBook {
  return XLSX.read(buffer, { type: 'array' });
}

export function pickDefaultSheetName(sheetNames: string[], itemDescription?: string): string {
  if (sheetNames.length === 0) return '';
  if (itemDescription) {
    const hint = normToken(itemDescription);
    if (hint.length >= 3) {
      const matched = sheetNames.find((name) => {
        const n = normToken(name);
        return n.length >= 2 && (hint.includes(n) || n.includes(hint));
      });
      if (matched) return matched;
    }
  }
  return sheetNames[0];
}

export function parseTechnicalOfferSheet(
  workbook: XLSX.WorkBook,
  sheetName: string,
  itemDescriptionHint?: string
): TechnicalOfferParseResult {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error('تعذر قراءة ورقة العمل المحددة من ملف الإكسيل.');
  }

  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  const rows: string[][] = rawRows
    .map((r) => (Array.isArray(r) ? r.map(cellText) : []))
    .filter((r) => r.some((c) => c.length > 0));

  if (rows.length === 0) {
    throw new Error('ورقة الإكسيل فارغة ولا تحتوي على بيانات.');
  }

  const bomMatch = findBomHeaderRow(rows);
  const specLimitIdx = bomMatch ? bomMatch.rowIdx : rows.length;

  let leftTitle = 'ELECTRICAL CHARACTERISTICS';
  let rightTitle = 'ENCLOSURE';
  let leftCol = -1;
  let rightCol = -1;
  let specStartIdx = 0;

  // Locate optional spec section title row before the BOM table
  for (let r = 0; r < specLimitIdx; r++) {
    if (isBannerOrMetaRow(rows[r], itemDescriptionHint)) continue;
    const headerInfo = looksLikeSpecSectionHeader(rows[r], rows[r + 1]);
    if (headerInfo) {
      leftTitle = headerInfo.leftTitle;
      rightTitle = headerInfo.rightTitle;
      leftCol = headerInfo.leftCol;
      rightCol = headerInfo.rightCol;
      specStartIdx = r + 1;
      break;
    }
  }

  const leftSpecs: TechSpecRow[] = [];
  const rightSpecs: TechSpecRow[] = [];
  let truncated = false;

  for (let r = specStartIdx; r < specLimitIdx; r++) {
    const row = rows[r];
    if (isBannerOrMetaRow(row, itemDescriptionHint)) continue;

    // Optional BOM title line right above BOM header (single non-colon text cell)
    const filled = row
      .map((text, col) => ({ text, col }))
      .filter((c) => c.text.length > 0);
    if (filled.length === 0) continue;

    // Support 4-column separate Label | Value | Label | Value format
    if (
      filled.length === 4 &&
      filled.every((c) => !c.text.includes(':') && !c.text.includes('：'))
    ) {
      if (leftSpecs.length < MAX_SPECS_PER_COL) {
        leftSpecs.push({
          label: filled[0].text.slice(0, 120),
          value: filled[1].text.slice(0, 120),
        });
      } else {
        truncated = true;
      }
      if (rightSpecs.length < MAX_SPECS_PER_COL) {
        rightSpecs.push({
          label: filled[2].text.slice(0, 120),
          value: filled[3].text.slice(0, 120),
        });
      } else {
        truncated = true;
      }
      continue;
    }

    if (leftCol !== -1 && rightCol !== -1) {
      // Column 0 might carry a vertical item description on first spec row; skip it if it's outside leftCol/rightCol
      const leftText = row[leftCol] || '';
      const rightText = row[rightCol] || '';
      const parsedLeft = splitSpecCell(leftText);
      const parsedRight = splitSpecCell(rightText);

      if (parsedLeft) {
        if (leftSpecs.length < MAX_SPECS_PER_COL) leftSpecs.push(parsedLeft);
        else truncated = true;
      }
      if (parsedRight) {
        if (rightSpecs.length < MAX_SPECS_PER_COL) rightSpecs.push(parsedRight);
        else truncated = true;
      }
      continue;
    }

    // Fallback when no spec header row was present: filter out vertical item description repeat in col 0
    const candidateCells = filled.filter(
      (c) =>
        !(
          c.col === 0 &&
          filled.length >= 2 &&
          !c.text.includes(':') &&
          !c.text.includes('：') &&
          (Boolean(itemDescriptionHint && normToken(c.text) === normToken(itemDescriptionHint)) ||
            /^\d+$/.test(c.text))
        )
    );

    if (candidateCells[0]) {
      const parsed = splitSpecCell(candidateCells[0].text);
      if (parsed) {
        if (leftSpecs.length < MAX_SPECS_PER_COL) leftSpecs.push(parsed);
        else truncated = true;
      }
    }
    if (candidateCells[1]) {
      const parsed = splitSpecCell(candidateCells[1].text);
      if (parsed) {
        if (rightSpecs.length < MAX_SPECS_PER_COL) rightSpecs.push(parsed);
        else truncated = true;
      }
    }
  }

  const bomRows: TechBomRow[] = [];
  if (bomMatch) {
    for (let r = bomMatch.rowIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      const qty = (row[bomMatch.qtyCol] || '').slice(0, 30);
      const description = (row[bomMatch.descCol] || '').slice(0, 180);
      const type = (row[bomMatch.typeCol] || '').slice(0, 100);
      const brand = (row[bomMatch.brandCol] || '').slice(0, 80);

      if (!qty && !description && !type && !brand) continue;

      // Detect sub-section header row (e.g., "INCOMING :" or "OUTGOING :" with empty QTY/TYPE/BRAND)
      const isSectionHeader =
        !qty && !type && !brand && description.length > 0;

      if (bomRows.length >= MAX_BOM_ROWS) {
        truncated = true;
        break;
      }

      bomRows.push({
        qty: isSectionHeader ? '' : qty,
        description: description || (isSectionHeader ? '' : type || brand),
        type: isSectionHeader ? '' : type,
        brand: isSectionHeader ? '' : brand,
        isHeader: isSectionHeader,
      });
    }
  }

  if (leftSpecs.length === 0 && rightSpecs.length === 0 && bomRows.length === 0) {
    throw new Error(
      'لم يتم العثور على بيانات مواصفات أو جدول مكونات (QTY / DESCRIPTION) بالورقة المختارة. جرّب تحميل قالب الإكسيل الجاهز لمعرفة التنسيق القياسي.'
    );
  }

  const bomTitle = itemDescriptionHint
    ? `مكونات ${itemDescriptionHint}`.slice(0, 80)
    : 'COMPONENTS LIST';

  return {
    offer: {
      leftTitle,
      rightTitle,
      leftSpecs,
      rightSpecs,
      bomTitle,
      bomRows,
    },
    stats: {
      leftCount: leftSpecs.length,
      rightCount: rightSpecs.length,
      bomCount: bomRows.length,
      truncated,
    },
  };
}

export function downloadTechnicalOfferTemplate(
  lineItem: LineItem,
  currentOffer?: TechnicalOffer
): void {
  const hasCurrentContent =
    Boolean(currentOffer) &&
    ((currentOffer?.leftSpecs.some((r) => r.label.trim() || r.value.trim()) ?? false) ||
      (currentOffer?.rightSpecs.some((r) => r.label.trim() || r.value.trim()) ?? false) ||
      (currentOffer?.bomRows.some((r) => r.description.trim() || r.type.trim() || r.brand.trim()) ??
        false));

  const offer: TechnicalOffer = hasCurrentContent && currentOffer
    ? currentOffer
    : {
        leftTitle: 'ELECTRICAL CHARACTERISTICS',
        rightTitle: 'ENCLOSURE',
        leftSpecs: [
          { label: 'MAIN B.B', value: '630A, 50HZ' },
          { label: 'NEUTRAL BAR', value: '60% OF MAIN BUSBAR' },
          { label: 'P.E BAR', value: '25% OF MAIN BUSBAR' },
          { label: 'VOLTAGE SYSTEM', value: '400VAC - 3.PH' },
          { label: 'INCOMING', value: 'BOTTOM' },
          { label: 'OUTGOING', value: 'BOTTOM' },
          { label: 'Current density', value: '1.5 A/mm2' },
        ],
        rightSpecs: [
          { label: 'MAKER', value: 'local-mereco' },
          { label: 'MOUNTING', value: 'Floor Standing' },
          { label: 'DEGREE', value: 'IP42' },
          { label: 'LOCATION', value: 'INDOOR' },
          { label: 'Thickness', value: '2mm' },
          { label: 'COLOR', value: 'RAL 7035' },
        ],
        bomTitle: 'COMPONENTS LIST',
        bomRows: [
          { qty: '', description: 'INCOMING :', type: '', brand: '', isHeader: true },
          { qty: '1', description: 'MCCB 3pole, In:630A, Icu: 50KA', type: 'HDM3S630M63033XXT', brand: 'Himel', isHeader: false },
          { qty: '3', description: 'Digital Ameter ( A )', type: '', brand: 'ETAL or equivalent', isHeader: false },
          { qty: '3', description: 'CT 600/5 A , CLASS 0.5', type: '', brand: 'ETAL or equivalent', isHeader: false },
          { qty: '1', description: 'Digital Voltmeter ( V )', type: '', brand: 'ETAL or equivalent', isHeader: false },
          { qty: '1', description: 'Selector Switch 7 Position', type: '', brand: 'ETAL or equivalent', isHeader: false },
          { qty: '3', description: 'Indication lamp 230-240 VAC.', type: '', brand: 'ETAL or equivalent', isHeader: false },
        ],
      };

  const aoa: (string | number)[][] = [];
  const merges: XLSX.Range[] = [];

  // Row 0: Title Banner (merged across 4 columns)
  aoa.push(['Technical offer', '', '', '']);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } });

  // Row 1: Item & Quantity Header
  aoa.push([
    'Item',
    lineItem.description || 'لوحة جهد منخفض',
    'QTY',
    Number(lineItem.quantity) || 1,
  ]);

  // Row 2: 2-Column Spec Section Headers
  aoa.push([1, offer.leftTitle || 'ELECTRICAL CHARACTERISTICS', offer.rightTitle || 'ENCLOSURE', '']);
  merges.push({ s: { r: 2, c: 2 }, e: { r: 2, c: 3 } });

  // Spec Rows (Cols C:D merged for Right Specs to match ME-TS-301 layout)
  const maxSpecs = Math.max(offer.leftSpecs.length, offer.rightSpecs.length, 1);
  const specStartRow = aoa.length;
  for (let i = 0; i < maxSpecs; i++) {
    const l = offer.leftSpecs[i];
    const r = offer.rightSpecs[i];
    const leftVal = l
      ? `${l.label}${l.label && l.value ? ' : ' : ''}${l.value}`
      : '';
    const rightVal = r
      ? `${r.label}${r.label && r.value ? ' : ' : ''}${r.value}`
      : '';

    const rowIdx = aoa.length;
    aoa.push([
      i === 0 ? lineItem.description || '1' : '',
      leftVal,
      rightVal,
      '',
    ]);
    merges.push({ s: { r: rowIdx, c: 2 }, e: { r: rowIdx, c: 3 } });
  }
  if (maxSpecs > 1) {
    merges.push({ s: { r: specStartRow, c: 0 }, e: { r: specStartRow + maxSpecs - 1, c: 0 } });
  }

  // BOM Header
  aoa.push(['QTY', 'DESCRIPTION', 'TYPE', 'BRAND']);

  // BOM Rows
  for (const b of offer.bomRows) {
    if (b.isHeader) {
      aoa.push(['', b.description, '', '']);
    } else {
      aoa.push([b.qty, b.description, b.type, b.brand]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;
  ws['!cols'] = [{ wch: 16 }, { wch: 46 }, { wch: 28 }, { wch: 24 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Technical Offer');

  const safeSlug = (lineItem.itemCode || lineItem.description || 'item')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim()
    .slice(0, 32);
  XLSX.writeFile(wb, `Technical_Offer_${safeSlug || 'Template'}.xlsx`);
}
