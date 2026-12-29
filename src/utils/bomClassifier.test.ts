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
} from './bomParser';

describe('bomParser & bomClassifier', () => {
  it('detects messy header rows past title blocks and maps columns accurately', () => {
    const headerIdx = detectHeaderRow(SAMPLE_BOM_ROWS);
    expect(headerIdx).toBe(3); // Row 4 ("Level", "Ref Des", "MPN", ...)

    const mapping = autoMapColumns(SAMPLE_BOM_ROWS[headerIdx]);
    expect(mapping.level).toBe(0);
    expect(mapping.refDes).toBe(1);
    expect(mapping.mpn).toBe(2);
    expect(mapping.manufacturer).toBe(3);
    expect(mapping.description).toBe(4);
    expect(mapping.packageFootprint).toBe(5);
    expect(mapping.qty).toBe(6);
    expect(mapping.dnp).toBe(7);
  });

  it('parses AR/A-R quantities and RefDes ranges cleanly', () => {
    expect(parseBomQty('AR', '')).toEqual({ qty: 0, isAsRequired: true, rawQty: 'AR' });
    expect(parseBomQty('A/R', '')).toEqual({ qty: 0, isAsRequired: true, rawQty: 'A/R' });
    expect(parseBomQty('As Required', '')).toEqual({ qty: 0, isAsRequired: true, rawQty: 'As Required' });
    expect(parseBomQty('', 'R1-R18')).toEqual({ qty: 18, isAsRequired: false, rawQty: '18' });
    expect(countRefDesignators('C1-C4, C8 C9')).toBe(6);
  });

  it('extracts pin counts for connectors and DIPs', () => {
    expect(extractPinCount('CONN HEADER VERT 20POS 2x10 2.54MM')).toBe(20);
    expect(extractPinCount('TERM BLOCK PLUG 6POS 5.08MM')).toBe(6);
    expect(extractPinCount('OPAMP GP DIP-8')).toBe(8);
  });

  it('classifies sample multi-level BOM into all 8 buckets accurately', () => {
    const headerIdx = detectHeaderRow(SAMPLE_BOM_ROWS);
    const mapping = autoMapColumns(SAMPLE_BOM_ROWS[headerIdx]);
    const rawItems = extractRawBomItems(SAMPLE_BOM_ROWS, headerIdx, mapping);
    const classified = rawItems.map((r) => classifyBomItem(r, {}));
    const summary = summarizeBomForQuote(classified, DEFAULT_STANDARDS);

    expect(summary.dnpCodes).toBe(2); // TP1-TP4, R99
    expect(summary.xrayParts).toBe(2); // 176-UFBGA + VQFN-56
    expect(summary.finePitchParts).toBe(6); // 0201 x6
    expect(summary.smdParts).toBe(44); // 18+6+12+2+1+1+1+2+1
    expect(summary.thParts).toBe(6); // J1(1)+J2(1)+C15-16(2)+R25(1)+U4(1)
    expect(summary.awCodes).toBe(1); // J2 post-wave terminal block
    expect(summary.bwCodes).toBe(4);
    expect(summary.mechCodes).toBe(3); // Box, standoffs, screws
    expect(summary.chemicalCodes).toBe(3); // Loctite, thermal compound, conformal coat
    expect(summary.chemicalArLines).toBe(3);
    expect(summary.cableCodes).toBe(1);
    expect(summary.pcbCodes).toBe(1);
    expect(summary.labelPackCodes).toBe(1);
    expect(summary.suggestedMechanicalItems.length).toBeGreaterThanOrEqual(8);
  });

  it('prioritizes local partCache entries over heuristic rules', () => {
    const cache: Record<string, PartCacheEntry> = {
      [normalizeMpn('CUSTOM-123')]: {
        normalizedMpn: normalizeMpn('CUSTOM-123'),
        mpn: 'CUSTOM-123',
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
      {
        id: 'x1',
        rowNumber: 1,
        level: '2',
        assemblyGroup: 'PCBA',
        refDes: 'Z1',
        mpn: 'CUSTOM-123',
        manufacturer: '',
        description: 'No clue',
        packageFootprint: '',
        rawQty: '2',
        qtyPerAssembly: 2,
        isAsRequired: false,
        dnpRaw: '',
      },
      cache
    );

    expect(item.source).toBe('cache');
    expect(item.category).toBe('TH');
    expect(item.thRouting).toBe('SS');
    expect(item.pinCount).toBe(12);
    expect(item.confidence).toBe('high');
  });
});
