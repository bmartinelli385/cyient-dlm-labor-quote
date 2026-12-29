import { describe, expect, it } from 'vitest';
import { DEFAULT_STANDARDS } from '../data/defaultStandards';
import { SAMPLE_BOM_ROWS } from '../data/sampleQuotes';
import type { PartCacheEntry } from '../types/quote';
import {
  classifyBomItem,
  extractPinCount,
  normalizeMpn,
  summarizeBomForQuote,
} from './bomClassifier';
import {
  autoMapColumns,
  countRefDesignators,
  detectHeaderRow,
  extractRawBomItems,
  parseBomQty,
  parseManufacturerAndMpns,
  type RawBomItem,
} from './bomParser';

function makeRaw(overrides: Partial<RawBomItem>): RawBomItem {
  return {
    id: 'x1',
    rowNumber: 1,
    level: '2',
    assemblyGroup: 'PCBA',
    findNumber: '10',
    customerPartNumber: 'PN-001',
    partType: '',
    uom: 'EA',
    refDes: '',
    refDesList: [],
    mpn: '',
    manufacturer: '',
    alternates: [],
    mergedRowCount: 1,
    description: '',
    packageFootprint: '',
    rawQty: '1',
    qtyPerAssembly: 1,
    isAsRequired: false,
    dnpRaw: '',
    ...overrides,
  };
}

describe('bomParser & bomClassifier', () => {
  it('detects messy header rows and maps FN, CPN, Mfr, MPN, Qty, SubQty, UOM, RefDes', () => {
    const headerIdx = detectHeaderRow(SAMPLE_BOM_ROWS);
    expect(headerIdx).toBe(3);

    const mapping = autoMapColumns(SAMPLE_BOM_ROWS[headerIdx]);
    expect(mapping.level).toBe(0);
    expect(mapping.findNumber).toBe(1);
    expect(mapping.customerPartNumber).toBe(2);
    expect(mapping.refDes).toBe(3);
    expect(mapping.manufacturer).toBe(4);
    expect(mapping.mpn).toBe(5);
    expect(mapping.description).toBe(6);
    expect(mapping.packageFootprint).toBe(7);
    expect(mapping.qty).toBe(8);
    expect(mapping.subQty).toBe(9);
    expect(mapping.uom).toBe(10);
    expect(mapping.dnp).toBe(11);
  });

  it('parses AR/A-R quantities and RefDes ranges cleanly', () => {
    expect(parseBomQty('AR', '')).toEqual({ qty: 0, isAsRequired: true, rawQty: 'AR' });
    expect(parseBomQty('A/R', '')).toEqual({ qty: 0, isAsRequired: true, rawQty: 'A/R' });
    expect(parseBomQty('As Required', '')).toEqual({
      qty: 0,
      isAsRequired: true,
      rawQty: 'As Required',
    });
    expect(parseBomQty('', 'R1-R18')).toEqual({ qty: 18, isAsRequired: false, rawQty: '18' });
    expect(countRefDesignators('C1-C4, C8 C9')).toBe(6);
  });

  it('parses multi-line "MFR - MPN" entries and prioritizes active over DISCONTINUED/TRANSFERRED', () => {
    const parsed = parseManufacturerAndMpns(
      '',
      'AVX CORP - 06032C471KAT2A (TRANSFERRED)\r\n\r\nTAIYO YUDEN - LMK325ABJ107 (DISCONTINUED)\r\n\r\nKYOCERA AVX - 06032C471KAT2A'
    );
    expect(parsed.length).toBe(3);
    expect(parsed[0].manufacturer).toBe('KYOCERA AVX');
    expect(parsed[0].mpn).toBe('06032C471KAT2A');
    expect(parsed[1].status).toBe('TRANSFERRED');
    expect(parsed[2].status).toBe('DISCONTINUED');
  });

  it('consolidates exploded sample BOM rows and classifies all 8 buckets accurately', () => {
    const headerIdx = detectHeaderRow(SAMPLE_BOM_ROWS);
    const mapping = autoMapColumns(SAMPLE_BOM_ROWS[headerIdx]);
    const rawItems = extractRawBomItems(SAMPLE_BOM_ROWS, headerIdx, mapping);
    const classified = rawItems.map((r) => classifyBomItem(r, {}));
    const summary = summarizeBomForQuote(classified, DEFAULT_STANDARDS);

    // Check exploded C100556-000 (3 raw rows -> 1 consolidated row, qty 3, all 3 refdes)
    const c100 = classified.find((it) => it.customerPartNumber === 'C100556-000')!;
    expect(c100).toBeDefined();
    expect(c100.findNumber).toBe('130');
    expect(c100.qtyPerAssembly).toBe(3);
    expect(c100.mergedRowCount).toBe(3);
    expect(c100.manufacturer).toBe('KEMET');
    expect(c100.mpn).toBe('C0603C222KCRACTU');
    expect(c100.refDesList).toEqual(['C1', 'C15', 'C156']);
    expect(c100.category).toBe('SMD');

    // Check multi-line alternates on C100375-000
    const c375 = classified.find((it) => it.customerPartNumber === 'C100375-000')!;
    expect(c375.alternates.length).toBe(2);
    expect(c375.mpn).toBe('C1206C106K4RACTU');
    expect(c375.alternates.some((a) => a.status === 'DISCONTINUED')).toBe(true);

    expect(summary.dnpCodes).toBe(2); // NOT INSTALLED TP1-TP4, R99
    expect(summary.xrayParts).toBe(2); // 176-UFBGA + VQFN-56
    expect(summary.finePitchParts).toBe(6); // 0201 x6
    expect(summary.smdParts).toBe(46); // 18+6+3+11+2+1+1+1+2+1
    expect(summary.thParts).toBe(6);
    expect(summary.awCodes).toBe(1);
    expect(summary.bwCodes).toBe(4);
    expect(summary.mechCodes).toBe(3);
    expect(summary.chemicalCodes).toBe(3);
    expect(summary.chemicalArLines).toBe(3);
    expect(summary.cableCodes).toBe(1);
    expect(summary.pcbCodes).toBe(1);
    expect(summary.labelPackCodes).toBe(1);
  });

  it('folds Agile PLM blank AML continuation rows and Qty=0 ALTERNATE FOR rows, excludes REF/DMR', () => {
    const agileRows: unknown[][] = [
      [
        'Level',
        'Number',
        'Part Type',
        'Description',
        'BOM.Find',
        'BOM.Qty',
        'BOM.UM',
        'BOM.Ref Des',
        'BOM.Notes',
        'Manufacturers.Mfr. Name',
        'Manufacturers.Mfr. Part Number',
        'Manufacturers.Preferred Status',
      ],
      ['1', 'RFL-08557', 'Reference List', 'RFL DOC', '0', '0', 'REF', '', '', '', '', ''],
      ['2', 'FAB-17808', 'Fabrication', 'FAB, ORYX MAC PCB', '1', '1', 'EA', '', '', 'ALTEK', 'FAB-17808', 'Preferred'],
      ['2', 'ICS-01517', 'IC', 'IC, SMT 16-BIT BUFFER TSSOP-48', '3', '1', 'EA', 'U5', '', 'Texas Instruments', 'SN74LVC16244ADGGR', 'Preferred'],
      ['', '', '', '', '', '', '', '', '', 'Texas Instruments', 'SN74LVC16244ADGG', 'Preferred'],
      ['', '', '', '', '', '', '', '', '', 'Nexperia', '74LVC16244ADGG', 'Alternate'],
      ['2', 'INT-10050', 'Inductor', 'INDUCTOR SMT 1UH', '50', '2', 'EA', 'L4,L8', '', 'Coilcraft', 'XAL4020-102ME', 'Preferred'],
      ['2', 'INT-10129', 'Inductor', 'INDUCTOR ALT 1UH', '122', '0', 'EA', '', 'ALTERNATE FOR L4, L8; PART NUMBER INT-10050', 'ABRACON', 'ASPI-0403S-1R0M-T', 'Preferred'],
    ];

    const mapping = autoMapColumns(agileRows[0]);
    const raw = extractRawBomItems(agileRows, 0, mapping, { consolidate: true });
    const classified = raw.map((r) => classifyBomItem(r, {}));

    expect(classified.length).toBe(4);
    expect(classified.find((c) => c.customerPartNumber === 'RFL-08557')?.category).toBe('DNP');
    expect(classified.find((c) => c.customerPartNumber === 'FAB-17808')?.category).toBe('PCB');

    const ics = classified.find((c) => c.customerPartNumber === 'ICS-01517')!;
    expect(ics.findNumber).toBe('3');
    expect(ics.mpn).toBe('SN74LVC16244ADGGR');
    expect(ics.alternates.length).toBe(2);
    expect(ics.mergedRowCount).toBe(3);

    const ind = classified.find((c) => c.customerPartNumber === 'INT-10050')!;
    expect(ind.alternates.length).toBe(1);
    expect(ind.alternates[0].customerPartNumber).toBe('INT-10129');
    expect(ind.alternates[0].mpn).toBe('ASPI-0403S-1R0M-T');
  });

  it('classifies real-world customer descriptions accurately', () => {
    expect(
      classifyBomItem(
        makeRaw({ description: 'CONNECTOR SPACER D38999 SHELL SIZE 13' }),
        {}
      ).category
    ).toBe('Mechanical');
    expect(
      classifyBomItem(
        makeRaw({ description: 'PRINTED WIRING BOARD AIRCRAFT INTERFACE' }),
        {}
      ).category
    ).toBe('PCB');
    expect(
      classifyBomItem(
        makeRaw({ description: 'CONN CIRC FLANGE 13-35 PC TAIL', refDes: 'J1' }),
        {}
      ).category
    ).toBe('TH');
    expect(
      classifyBomItem(
        makeRaw({ description: 'HEADER 150 POSN DROW SMD', refDes: 'J5' }),
        {}
      ).category
    ).toBe('SMD');
    expect(
      classifyBomItem(
        makeRaw({ customerPartNumber: 'NOT INSTALLED', description: 'REF PART IS NOT INSTALLED' }),
        {}
      ).category
    ).toBe('DNP');
    expect(
      classifyBomItem(
        makeRaw({ description: 'CONFORMAL COATING URETHANE HUMISEAL 1A20' }),
        {}
      ).category
    ).toBe('Chemical');
    expect(
      classifyBomItem(
        makeRaw({ description: 'DOW CORNING 3145 RTV ADHE CLEAR' }),
        {}
      ).category
    ).toBe('Chemical');
    expect(
      classifyBomItem(
        makeRaw({ description: 'WIRE TEFLON INSULATED 24 AWG WHITE' }),
        {}
      ).category
    ).toBe('Cable');
  });

  it('extracts pin counts for connectors and DIPs', () => {
    expect(extractPinCount('CONN HEADER VERT 20POS 2x10 2.54MM')).toBe(20);
    expect(extractPinCount('HEADER 150 POSN DROW SMD')).toBe(150);
    expect(extractPinCount('TERM BLOCK PLUG 6POS 5.08MM')).toBe(6);
    expect(extractPinCount('OPAMP GP DIP-8')).toBe(8);
  });

  it('prioritizes local partCache entries over heuristic rules (including alternate MPNs)', () => {
    const cache: Record<string, PartCacheEntry> = {
      [normalizeMpn('CUSTOM-ALT')]: {
        normalizedMpn: normalizeMpn('CUSTOM-ALT'),
        mpn: 'CUSTOM-ALT',
        manufacturer: 'Acme',
        description: 'Mystery Part',
        packageCase: 'TH-12',
        mountingType: 'Through Hole',
        category: 'TH',
        thRouting: 'SS',
        pinCount: 12,
        xrayFlag: false,
        finePitchFlag: false,
        suggestedMechOpId: null,
        source: 'manual',
        updatedAt: '2026-12-29T00:00:00Z',
      },
    };

    const item = classifyBomItem(
      makeRaw({
        refDes: 'Z1',
        mpn: 'UNKNOWN-PRIMARY',
        alternates: [{ manufacturer: 'Acme', mpn: 'CUSTOM-ALT' }],
        description: 'No clue',
      }),
      cache
    );

    expect(item.source).toBe('cache');
    expect(item.category).toBe('TH');
    expect(item.thRouting).toBe('SS');
    expect(item.pinCount).toBe(12);
    expect(item.confidence).toBe('high');
  });
});
