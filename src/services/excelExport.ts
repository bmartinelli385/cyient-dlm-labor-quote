import * as XLSX from 'xlsx';
import type {
  ProcessFlowCalculationResult,
  ProcessStandards,
  QuoteCalculationResult,
  QuoteRecord,
} from '../types/quote';

function safeFileSegment(s: string): string {
  return (s || 'NA').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'NA';
}

export function exportQuoteToExcel(
  quote: QuoteRecord,
  calc: QuoteCalculationResult,
  flowCalc: ProcessFlowCalculationResult,
  standards: ProcessStandards
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Quote Summary
  const summaryRows: unknown[][] = [
    [standards.branding.companyName, `${standards.branding.appSubtitle} — Process Flow Report`],
    ['Quote Number', quote.quoteNumber, 'Status', quote.status],
    ['Customer', quote.customer, 'Product Name', quote.productName || ''],
    ['Part Number', quote.partNumber, 'Assembly Rev / BOM Rev', `Rev ${quote.assemblyRev} / BOM ${quote.bomRev}`],
    ['Quote Needed By', quote.quoteNeededBy, 'AS9102 FAI', quote.as9102FaiRequired ? 'Yes' : 'No'],
    ['IPC Class', `Class ${quote.ipcClass}`, 'Traceability Level', quote.traceabilityLevel],
    ['Process Steps', `${flowCalc.activeStepCount} total / ${flowCalc.laborStepCount} labor ON`, 'VA / NVA Steps', `${flowCalc.vaStepCount} VA / ${flowCalc.nvaStepCount} NVA`],
    ['Board Area (mm²)', Number(flowCalc.boardAreaMm2.toFixed(1)), 'Panel Area (mm²)', Number(flowCalc.panelAreaMm2.toFixed(1))],
    ['Panel Qty', quote.panelQty, 'Wash Basket Max Boards', flowCalc.maxBoardsPerWashBasket],
    ['Global Difficulty Factor', quote.overrides.globalDifficultyFactor, 'Active Overrides', flowCalc.overrideCount],
    [''],
    ['ORDER & KIT TIER SUMMARY (WITH VA / NVA BREAKOUT)'],
    [
      'Tier',
      'Order Qty',
      'Kit Qty',
      '# of Kits',
      'Panel Divisible?',
      'VA Hrs/Unit',
      'NVA Hrs/Unit',
      'VA %',
      'Std Direct $/U',
      'Test/Prog $/U',
      'Mfg OH $/U',
      'Burdened Labor/Unit ($)',
      'Burdened Order Total ($)',
    ],
    ...flowCalc.tiers.map((t) => [
      t.label,
      t.quoteQty,
      t.effectiveKitQty,
      Number(t.kitCount.toFixed(2)),
      t.panelDivisibleWarning ? 'WARNING' : 'OK',
      Number(t.vaHrsPerUnit.toFixed(4)),
      Number(t.nvaHrsPerUnit.toFixed(4)),
      Number(t.vaPct.toFixed(1)),
      Number(t.stdLaborCostPerUnit.toFixed(2)),
      Number(t.testProgCostPerUnit.toFixed(2)),
      Number(t.mfgOhCostPerUnit.toFixed(2)),
      Number(t.totalBurdenedLaborPerUnit.toFixed(2)),
      Number(t.burdenedOrderTotal.toFixed(2)),
    ]),
    [''],
    ['NRE SUMMARY'],
    ['Total Support Hours', Number(calc.nre.totalSupportHours.toFixed(2)), 'Support + OH ($)', Number(calc.nre.totalSupportAndOh.toFixed(2))],
    ['Total Tooling & Fixtures ($)', Number(calc.nre.totalToolingCost.toFixed(2)), 'Markup (%)', Number((calc.nre.markupPct * 100).toFixed(1))],
    ['NRE Total Price ($)', Number(calc.nre.nrePrice.toFixed(2))],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 16 }, { wch: 14 },
    { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 22 }, { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Quote Summary');

  // Sheet 2: Process Flow & Labor
  const allTiers = [flowCalc.controlTier, ...flowCalc.tiers];
  const flowHeader: unknown[] = [
    'Op #', 'Process Step', 'Stage', 'Apply Labor', 'VA / NVA', 'Calc Mode',
    'Setup (min/kit)', 'Run (sec/u)', 'Rate ($/hr)', 'LC %', 'IPC', 'Trace',
  ];
  for (const t of allTiers) {
    flowHeader.push(`${t.label} (Sec/Unit)`, `${t.label} (Direct $/U)`);
  }
  flowHeader.push('Notes');

  const flowRows: unknown[][] = [flowHeader];
  for (let i = 0; i < quote.processFlow.length; i++) {
    const inst = quote.processFlow[i];
    const ctrlRes = flowCalc.controlTier.steps[i];
    const row: unknown[] = [
      `OP-${inst.opNumber}`,
      inst.label,
      inst.stage,
      inst.applyLabor ? 'Yes' : 'No',
      inst.valueClass,
      inst.calcMode,
      inst.setupMinPerLot,
      inst.runSecPerUnit,
      ctrlRes?.hourlyRate ?? inst.hourlyRateOverride ?? 60,
      ctrlRes?.applyLearningCurve ? Number((ctrlRes.learningCurve * 100).toFixed(1)) : 'Fixed',
      ctrlRes?.ipcFactor ?? 1,
      ctrlRes?.traceFactor ?? 1,
    ];
    for (const t of allTiers) {
      const sRes = t.steps[i];
      row.push(
        Number((sRes?.secPerUnit ?? 0).toFixed(2)),
        Number((sRes?.directCostPerUnit ?? 0).toFixed(4))
      );
    }
    row.push(inst.notes);
    flowRows.push(row);
  }

  const pad = ['', '', '', '', '', '', '', '', '', '', ''];
  const vaRow: unknown[] = ['VALUE-ADDED (VA) SUBTOTAL', ...pad];
  const nvaRow: unknown[] = ['NON-VALUE-ADDED (NVA) SUBTOTAL', ...pad];
  const directRow: unknown[] = ['TOTAL DIRECT LABOR (STD + TEST)', ...pad];
  const ohRow: unknown[] = [`MFG OVERHEAD (${flowCalc.controlTier.mfgOhRate}x)`, ...pad];
  const totalRow: unknown[] = ['TOTAL BURDENED LABOR / UNIT', ...pad];

  for (const t of allTiers) {
    vaRow.push(Number(t.vaSecPerUnit.toFixed(2)), Number(t.vaDirectCostPerUnit.toFixed(4)));
    nvaRow.push(Number(t.nvaSecPerUnit.toFixed(2)), Number(t.nvaDirectCostPerUnit.toFixed(4)));
    directRow.push(
      Number((t.stdLaborSecPerUnit + t.testProgSecPerUnit).toFixed(2)),
      Number((t.stdLaborCostPerUnit + t.testProgCostPerUnit).toFixed(4))
    );
    ohRow.push('', Number(t.mfgOhCostPerUnit.toFixed(4)));
    totalRow.push(
      Number((t.stdLaborSecPerUnit + t.testProgSecPerUnit).toFixed(2)),
      Number(t.totalBurdenedLaborPerUnit.toFixed(2))
    );
  }
  flowRows.push([], vaRow, nvaRow, directRow, ohRow, totalRow);

  const wsFlow = XLSX.utils.aoa_to_sheet(flowRows);
  wsFlow['!cols'] = [
    { wch: 10 }, { wch: 28 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 10 },
    { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 8 }, { wch: 6 }, { wch: 7 },
    ...allTiers.flatMap(() => [{ wch: 16 }, { wch: 16 }]),
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFlow, 'Process Flow & Labor');

  // Sheet 3: Mechanical Breakdown
  const mechRows: unknown[][] = [
    [
      'Sub-Assembly Level',
      'Qty / Top Unit',
      'Station',
      'Description',
      'Category',
      'Operation',
      'Setup (Min)',
      'Run Min/Op',
      'Qty',
      'Complexity',
      'Factor',
      'Total Run Min/Level',
    ],
  ];
  const compTable = standards.complexityTables.mechanical;
  const opMap = new Map(standards.mechanicalCatalog.map((op) => [op.id, op]));
  for (const lvl of quote.mechanical.levels) {
    for (const item of lvl.items) {
      const op = item.operationId ? opMap.get(item.operationId) : undefined;
      const setup = item.setupMinutesOverride ?? op?.setupMinutes ?? 0;
      const run = item.runMinutesOverride ?? op?.runMinutesPerUnit ?? 0;
      const fac = compTable[item.complexity] ?? 1;
      mechRows.push([
        lvl.name,
        lvl.qtyPerTopAssembly,
        item.station,
        item.description,
        item.category,
        item.operationName,
        setup,
        run,
        item.quantity,
        item.complexity,
        fac,
        Number((run * item.quantity * fac).toFixed(3)),
      ]);
    }
  }
  mechRows.push([]);
  mechRows.push(['TOTAL RUN MIN / TOP UNIT', Number(calc.mechanicalTotalRunMinPerTopUnit.toFixed(3))]);
  mechRows.push(['TOTAL SETUP MIN / LOT', Number(calc.mechanicalTotalSetupMinPerTopLot.toFixed(3))]);
  const wsMech = XLSX.utils.aoa_to_sheet(mechRows);
  wsMech['!cols'] = [
    { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 30 }, { wch: 26 },
    { wch: 32 }, { wch: 12 }, { wch: 12 }, { wch: 8 }, { wch: 11 }, { wch: 8 }, { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMech, 'Mechanical Breakdown');

  // Sheet 4: NRE Summary
  const nreRows: unknown[][] = [
    ['Section', 'Description', 'Qty / Hours', 'Rate / Cost Per ($)', 'Extended ($)'],
    ...quote.nre.pcbSupportItems.map((s) => [
      'PCB Product Support',
      s.description,
      s.hours + s.additionalHours,
      quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate,
      Number(((s.hours + s.additionalHours) * (quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate)).toFixed(2)),
    ]),
    ['Mechanical NRE', 'Documentation Tier', calc.nre.mechDocHours, quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate, Number((calc.nre.mechDocHours * (quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate)).toFixed(2))],
    ['Mechanical NRE', `Customer Eng Adder (${quote.nre.mechNre.customerEngNotes || 'N/A'})`, quote.nre.mechNre.customerEngAdderHours, quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate, Number((quote.nre.mechNre.customerEngAdderHours * (quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate)).toFixed(2))],
    ['Mechanical NRE', 'AS9102 FAI Documentation', quote.nre.mechNre.as9102FaiHours, quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate, Number((quote.nre.mechNre.as9102FaiHours * (quote.overrides.nreBlendedRate ?? standards.rates.nreBlendedRate)).toFixed(2))],
    ['Overhead', `Support OH (${calc.nre.nreOhRate}x)`, '', '', Number(calc.nre.supportOhCost.toFixed(2))],
    ...quote.nre.toolingItems.map((t) => {
      const unit = t.isStencil && t.stencilType ? standards.rates.stencilCosts[t.stencilType] : t.costPer;
      return ['PCB Tooling', t.description, t.qty, unit, Number((t.qty * unit).toFixed(2))];
    }),
    ...quote.nre.mechNre.fixtures.map((f) => [
      'Mechanical Fixture',
      f.description,
      f.qty,
      f.costPer,
      Number((f.qty * f.costPer).toFixed(2)),
    ]),
    ['Test NRE', 'Flying Probe CAD Generation', 1, Number(calc.nre.fpCadGenCost.toFixed(2)), Number(calc.nre.fpCadGenCost.toFixed(2))],
    ['Test NRE', 'Flying Probe Debug / Setup', 1, Number(calc.nre.fpDebugCost.toFixed(2)), Number(calc.nre.fpDebugCost.toFixed(2))],
    ['Test NRE', 'Flying Probe Fixture', 1, Number(calc.nre.fpFixtureCost.toFixed(2)), Number(calc.nre.fpFixtureCost.toFixed(2))],
    [],
    ['SUBTOTAL', 'Total NRE Before Markup', '', '', Number(calc.nre.totalNreBeforeMarkup.toFixed(2))],
    ['MARKUP', `${(calc.nre.markupPct * 100).toFixed(1)}%`, '', '', Number(calc.nre.markupAmount.toFixed(2))],
    ['TOTAL', 'Final NRE Price', '', '', Number(calc.nre.nrePrice.toFixed(2))],
  ];
  const wsNre = XLSX.utils.aoa_to_sheet(nreRows);
  wsNre['!cols'] = [{ wch: 20 }, { wch: 44 }, { wch: 14 }, { wch: 18 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsNre, 'NRE Summary');

  // Sheet 5: Classified BOM
  const bomRows: unknown[][] = [
    [
      'FN', 'Level', 'Assembly Group', 'Customer P/N', 'Description', 'Qty',
      'As Req', 'UOM', 'Ref Des', 'Manufacturer', 'MPN', 'Alternates',
      'Merged Rows', 'Package', 'Category', 'TH Routing', 'Pins', 'X-Ray',
      'Fine Pitch', 'Hand Solder SMT', 'Confidence', 'Source',
    ],
    ...quote.bomItems.map((b) => [
      b.findNumber ?? '',
      b.level,
      b.assemblyGroup,
      b.customerPartNumber ?? '',
      b.description,
      b.qtyPerAssembly,
      b.isAsRequired ? 'AR' : '',
      b.uom ?? '',
      b.refDes,
      b.manufacturer,
      b.mpn,
      (b.alternates ?? [])
        .map((a) => {
          const base = [a.manufacturer, a.mpn].filter(Boolean).join(' - ');
          const extra = [a.customerPartNumber ? `CPN:${a.customerPartNumber}` : '', a.status ?? '']
            .filter(Boolean)
            .join(', ');
          return extra ? `${base} (${extra})` : base;
        })
        .join('; '),
      b.mergedRowCount ?? 1,
      b.packageFootprint,
      b.category,
      b.thRouting ?? '',
      b.pinCount || '',
      b.xrayFlag ? 'Yes' : '',
      b.finePitchFlag ? 'Yes' : '',
      b.handSolderSmtFlag ? 'Yes' : '',
      b.confidence,
      b.source,
    ]),
  ];
  const wsBom = XLSX.utils.aoa_to_sheet(bomRows);
  wsBom['!cols'] = [
    { wch: 8 }, { wch: 7 }, { wch: 16 }, { wch: 18 }, { wch: 36 }, { wch: 8 },
    { wch: 8 }, { wch: 6 }, { wch: 28 }, { wch: 18 }, { wch: 22 }, { wch: 40 },
    { wch: 11 }, { wch: 16 }, { wch: 12 }, { wch: 10 }, { wch: 6 }, { wch: 7 },
    { wch: 10 }, { wch: 14 }, { wch: 11 }, { wch: 11 },
  ];
  XLSX.utils.book_append_sheet(wb, wsBom, 'Classified BOM');

  const filename = `Quote_${safeFileSegment(quote.customer)}_${safeFileSegment(quote.partNumber)}_Rev${safeFileSegment(quote.assemblyRev)}.xlsx`;
  XLSX.writeFile(wb, filename);
}
