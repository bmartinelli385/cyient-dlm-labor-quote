import type {
  BomCategory,
  BomLineItem,
  BomSummary,
  ClassificationConfidence,
  ComplexityLevel,
  MechanicalCategory,
  PartCacheEntry,
  ProcessStandards,
  SuggestedMechanicalItem,
  ThRouting,
} from '../types/quote';
import type { RawBomItem } from './bomParser';

export function normalizeMpn(mpn: string): string {
  return mpn.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const DNP_RX =
  /\b(DNP|DNI|DNL|NS|NF|NO\s*LOAD|NO\s*FIT|DO\s*NOT\s*(POP|PLACE|INSTALL|STUFF)|NOT\s*INSTALLED|REF\s*PART\s*IS\s*NOT\s*INSTALLED|OMIT|EMPTY|SPARE\s*ONLY|REF\s*ONLY)\b/i;
const DOC_PART_TYPE_RX =
  /\b(DMR|Document|Drawing|Schematic|Artwork|Specification|Standard|Reference\s*List|Software|Tool|PC\s*Board\s*Assy)\b/i;
const CHEMICAL_RX =
  /\b(LOCTITE|THREADLOCKER|ADHESIVE|ADHE\b|EPOXY|RTV|SILICONE|GREASE|THERMAL\s*(PASTE|COMPOUND|GREASE)|POTTING|ENCAPSULANT|CONFORMAL\s*COAT|HUMISEAL|DOW\s*CORNING|DYMAX|KESTER|AIM\s*SOLDER|SN63|FLUX\s*CORE|ACRYLIC|URETHANE|PRIMER|FLUX|SOLDER\s*(PASTE|WIRE|BAR)|PAINT|INK|SOLVENT|IPA|ALCOHOL|CLEANER|SOLVENT|CYANOACRYLATE|SUPER\s*GLUE|STAKING|SYRINGE|419D|242\b|243\b|222\b|SIL-FREE)\b/i;
const LABEL_PACK_RX =
  /\b(LABEL|BARCODE|STICKER|DECAL|TAG|NAMEPLATE|OVERLAY|BAG|TRAY|FOAM|CARTON|BOX\s*PACK|SHIPPING\s*BOX|ESD\s*BAG|DESICCANT|MANUAL|INSERT\s*CARD|QUICK\s*START|POLYBAG)\b/i;
const PCB_RX =
  /\b(BARE\s*PCB|PRINTED\s*CIRCUIT\s*BOARD|PRINTED\s*WIRING\s*BOARD|BARE\s*BOARD|PWB\b|PCB\s*FAB|FAB[-_]|FR4\s*\d|GERBER|4-?LAYER\s*FR4|2-?LAYER\s*FR4|6-?LAYER\s*FR4)\b/i;
const CABLE_RX =
  /\b(CABLE(\s*ASSY)?|WIRE\s*HARNESS|WIRE\s*TEFLON|M16878|HARNESS|RIBBON\s*CABLE|COAX|HOOK-?UP\s*WIRE|24\s*AWG|22\s*AWG|20\s*AWG|18\s*AWG|16\s*AWG|26\s*AWG|28\s*AWG|TWISTED\s*PAIR|JUMPER\s*WIRE|FLAT\s*FLEX|FFC\b|FPC\s*CABLE|SHRINK\s*TUBE|HEAT[- ]?SHRINK|SLEEVING|BRAID|SPIRAL\s*WRAP|LACING\s*CORD|TIE[- ]?WRAP|CABLE\s*TIE|ZIP\s*TIE)\b/i;
const MECH_FORCE_RX =
  /\b(CONNECTOR\s*SPACER|BACKSHELL|SPACER|STANDOFF|SCREW|BOLT|NUT\b|WASHER|RIVET|PEM\b|GASKET|O-?RING|HEATSINK|HEAT\s*SINK|ENCLOSURE|CHASSIS|HOUSING|BRACKET|DIN\s*RAIL|WIRE\s*DUCT|MOUNTING\s*PLATE|SUB-?PANEL|FASTENER|INSERT\s*M\d|M[2-6]X\d)\b/i;
const MECH_RX =
  /\b(ENCLOSURE|CHASSIS|HOUSING|COVER|LID|BRACKET|STANDOFF|SPACER|SCREW|BOLT|NUT\b|WASHER|RIVET|PEM\b|GASKET|O-?RING|HEATSINK|HEAT\s*SINK|FAN\b|DIN\s*RAIL|WIRE\s*DUCT|MOUNTING\s*PLATE|SUB-?PANEL|CLIP|CLAMP|KNOB|HANDLE|HINGE|LATCH|BUSHING|GROMMET|FOOT|FEET|BUMPER|SHIELD\s*CAN|LIGHT\s*PIPE|KEYPAD|BEZEL|FASTENER|INSERT\s*M\d|M[2-6]X\d)\b/i;
const XRAY_RX =
  /\b(BGA|UFBGA|FBGA|LFBGA|TFBGA|VFBGA|CSP|WLCSP|QFN|VQFN|DFN|TDFN|UDFN|WSON|VSON|LGA|LCC|PLCC|BTC|SON-\d|WCSP)\b/i;
const FINE_PITCH_RX =
  /\b(0201|01005|008004|0\.35\s*MM|0\.4\s*MM|0\.5\s*MM\s*PITCH|TQFP|LQFP|LQFP-\d|TSSOP|MSOP|SSOP|SC-?70|SOT-?363|SOT-?563|SOT-?886|XSON)\b/i;
const SMD_PKG_RX =
  /\b(SMD|SMT|DROW\s*SMD|SURFACE\s*MOUNT|0201|0402|0603|0805|1206|1210|1812|2010|2512|2917|01005|SOT-?\d*|SOD-?\d*|SOIC|SOP|SSOP|TSSOP|MSOP|QSOP|TQFP|LQFP|QFP|QFN|DFN|BGA|LGA|CSP|SMA|SMB|SMC|SM[ABCD]J\d|DO-214|SC-?70|TO-252|TO-263|DPAK|D2PAK|MELF|TANT|CHIP)\b/i;
const TH_PKG_RX =
  /\b(T\/?H|THRU[- ]?HOLE|THROUGH[- ]?HOLE|PC\s*TAIL|D38999|CONN\s*CIRC|DIA\s*HOLE|COLOR\s*CODED\s*LOOP|DIP-?\d*|PDIP|CDIP|SIP-?\d*|RADIAL|AXIAL|TO-92|TO-220|TO-247|TO-3|DO-41|DO-35|DO-201|DO-15|SOCK\s*HDR|PLUG\s*HDR|HEADER\s*\d+|HDR\s*\d+X\d+|RIGHT\s*ANGLE.*HDR|TERM\s*BLOCK|TERMINAL\s*BLOCK|D-?SUB|DB-?9|DB-?15|DB-?25|RJ-?45|RJ-?11|BARREL\s*JACK|FUSE\s*HOLDER|RELAY|TRANSFORMER|TOROID|POTENTIOMETER|ROTARY\s*SW|TOGGLE\s*SW|DIP\s*SW|PUSHBUTTON\s*TH|POST\s*WAVE|HAND\s*SOLDER\s*TH|PIN\s*HEADER|BOX\s*HEADER|SOCKET\s*DIP)\b/i;
const ELECTRONIC_PART_TYPE_RX =
  /^(Resistor|Capacitor|Diode|Transistor|IC|Inductor|Oscillator|Indicator)$/i;

export function extractPinCount(text: string): number {
  const upper = text.toUpperCase();
  const mat = upper.match(/\b(\d{1,2})\s*X\s*(\d{1,2})\b/);
  if (mat) {
    const a = parseInt(mat[1], 10);
    const b = parseInt(mat[2], 10);
    if (a >= 1 && a <= 4 && b >= 1 && b <= 60) {
      return a * b;
    }
  }
  const pos = upper.match(/\b(\d{1,3})\s*(?:POSN?|PIN|WAY|CIRCUIT|CKT|PINS)\b/);
  if (pos) {
    const n = parseInt(pos[1], 10);
    if (n >= 1 && n <= 400) return n;
  }
  const dip = upper.match(/\b(?:P?DIP|SIP|DB|RJ|TB)[-_]?(\d{1,3})\b/);
  if (dip) {
    const n = parseInt(dip[1], 10);
    if (n >= 2 && n <= 128) return n;
  }
  return 0;
}

export function suggestMechanicalOperationId(
  category: BomCategory,
  combinedText: string
): string | null {
  if (category === 'Chemical') {
    if (/LOCTITE|THREADLOCKER|242|243|222/i.test(combinedText)) return 'chem-loctite';
    if (/THERMAL|TIM\s*PAD|BERGQUIST/i.test(combinedText)) return 'chem-thermal';
    if (/GREASE|LUBRICANT/i.test(combinedText)) return 'chem-grease';
    if (/RTV|SILICONE|DOW\s*CORNING|DYMAX|STAKING|ADHE/i.test(combinedText)) return 'chem-rtv';
    if (/POTTING|ENCAPSULANT/i.test(combinedText)) return 'chem-potting';
    if (/PAINT|INK|HUMISEAL|CONFORMAL/i.test(combinedText)) return 'chem-paint';
    return 'chem-rtv';
  }
  if (category === 'LabelPack') {
    if (/BAG|TAG|ESD/i.test(combinedText)) return 'pack-bag-tag';
    if (/BOX|CARTON|FOAM|SHIPPING/i.test(combinedText)) return 'pack-final';
    return 'pack-label';
  }
  if (category === 'Cable') {
    if (/RIBBON/i.test(combinedText)) return 'wire-ribbon';
    if (/HARNESS|CABLE\s*ASSY/i.test(combinedText)) return 'wire-routing';
    if (/HEAT[- ]?SHRINK|SHRINK\s*TUBE/i.test(combinedText)) return 'wire-heat-shrink';
    if (/SLEEVING/i.test(combinedText)) return 'wire-sleeving';
    if (/BRAID/i.test(combinedText)) return 'wire-braiding';
    if (/SPIRAL\s*WRAP/i.test(combinedText)) return 'wire-spiral-wrap';
    if (/TIE[- ]?WRAP|CABLE\s*TIE|ZIP\s*TIE/i.test(combinedText)) return 'tie-wrap';
    if (/LACING/i.test(combinedText)) return 'tie-lacing';
    return 'wire-csct';
  }
  if (category === 'Mechanical') {
    if (/STANDOFF|SPACER|PEM|BACKSHELL/i.test(combinedText)) return 'hw-standoffs';
    if (/RIVET/i.test(combinedText)) return 'hw-rivets';
    if (/DIN\s*RAIL/i.test(combinedText)) return 'rail-cut-rails';
    if (/WIRE\s*DUCT/i.test(combinedText)) return 'rail-cut-duct';
    if (/TERMINAL\s*BLOCK/i.test(combinedText)) return 'rail-asm-tb';
    if (/CIRCUIT\s*BREAKER/i.test(combinedText)) return 'rail-asm-cb';
    if (/POWER\s*SUPPLY/i.test(combinedText)) return 'rail-asm-ps';
    if (/GASKET|O-?RING|EMI\s*SHIELD/i.test(combinedText)) return 'mod-gasket';
    if (/HEATSINK|HEAT\s*SINK|FAN|BRACKET|ENCLOSURE|CHASSIS/i.test(combinedText)) return 'hw-large';
    if (/SWITCH|CONNECTOR|JACK/i.test(combinedText)) return 'hw-panel-mount';
    if (/SCREW|BOLT|NUT|WASHER|M[2-6]X\d/i.test(combinedText)) return 'hw-small';
    return 'hw-small';
  }
  return null;
}

function findCacheHit(
  raw: RawBomItem,
  partCache: Record<string, PartCacheEntry>
): PartCacheEntry | undefined {
  const normPrimary = normalizeMpn(raw.mpn);
  if (normPrimary && partCache[normPrimary]) return partCache[normPrimary];
  for (const alt of raw.alternates) {
    const normAlt = normalizeMpn(alt.mpn);
    if (normAlt && partCache[normAlt]) return partCache[normAlt];
  }
  return undefined;
}

export function classifyBomItem(
  raw: RawBomItem,
  partCache: Record<string, PartCacheEntry>
): BomLineItem {
  const { isParentAssembly, ...baseItem } = raw;
  const combined = `${raw.customerPartNumber} ${raw.mpn} ${raw.manufacturer} ${raw.partType} ${raw.description} ${raw.packageFootprint} ${raw.dnpRaw}`;
  const isDnpText =
    DNP_RX.test(raw.dnpRaw) ||
    DNP_RX.test(raw.customerPartNumber) ||
    /\b(DNP|DNI|DO\s*NOT\s*POPULATE|REF\s*PART\s*IS\s*NOT\s*INSTALLED)\b/i.test(raw.description);

  // 1. DNP / Non-placed / Reference Docs / Parent Assemblies
  if (isDnpText) {
    return {
      ...baseItem,
      category: 'DNP',
      thRouting: null,
      pinCount: 0,
      xrayFlag: false,
      finePitchFlag: false,
      handSolderSmtFlag: false,
      milSpecPrepFlag: false,
      suggestedMechOpId: null,
      confidence: 'high',
      source: 'heuristic',
      rememberMpn: false,
      apiNotes: 'Not installed / DNP',
    };
  }
  if (
    raw.uom.toUpperCase() === 'REF' ||
    isParentAssembly ||
    DOC_PART_TYPE_RX.test(raw.partType)
  ) {
    return {
      ...baseItem,
      category: 'DNP',
      thRouting: null,
      pinCount: 0,
      xrayFlag: false,
      finePitchFlag: false,
      handSolderSmtFlag: false,
      milSpecPrepFlag: false,
      suggestedMechOpId: null,
      confidence: 'high',
      source: 'heuristic',
      rememberMpn: false,
      apiNotes: isParentAssembly
        ? 'Parent assembly (excluded from part counts)'
        : raw.uom.toUpperCase() === 'REF'
          ? 'Reference item (UOM=REF)'
          : `Non-placed type: ${raw.partType}`,
    };
  }
  if (raw.qtyPerAssembly === 0 && !raw.isAsRequired) {
    return {
      ...baseItem,
      category: 'DNP',
      thRouting: null,
      pinCount: 0,
      xrayFlag: false,
      finePitchFlag: false,
      handSolderSmtFlag: false,
      milSpecPrepFlag: false,
      suggestedMechOpId: null,
      confidence: 'medium',
      source: 'heuristic',
      rememberMpn: false,
      apiNotes: /ALTERNATE/i.test(raw.dnpRaw) ? 'Alternate Ref (Qty 0)' : 'Zero quantity',
    };
  }

  // 2. Local learned cache lookup (primary MPN, then alternates)
  const cacheHit = findCacheHit(raw, partCache);
  if (cacheHit) {
    return {
      ...baseItem,
      category: cacheHit.category,
      thRouting: cacheHit.thRouting,
      pinCount: cacheHit.pinCount || extractPinCount(combined),
      xrayFlag: cacheHit.xrayFlag,
      finePitchFlag: cacheHit.finePitchFlag,
      handSolderSmtFlag: false,
      milSpecPrepFlag: /\bMIL[- ]/i.test(combined),
      suggestedMechOpId:
        cacheHit.suggestedMechOpId ?? suggestMechanicalOperationId(cacheHit.category, combined),
      confidence: 'high',
      source: 'cache',
      rememberMpn: true,
      datasheetUrl: cacheHit.datasheetUrl,
      productUrl: cacheHit.productUrl,
    };
  }

  // 3. Offline EMS Heuristic Rules
  let category: BomCategory = 'SMD';
  let confidence: ClassificationConfidence = 'low';
  let thRouting: ThRouting | null = null;
  let pinCount = extractPinCount(combined);
  let xrayFlag = XRAY_RX.test(combined);
  let finePitchFlag = FINE_PITCH_RX.test(combined);
  const milSpecPrepFlag = /\b(MIL[- ]?(PRF|STD|SPEC|DTL)|JANTX|MS\d{4,})\b/i.test(combined);

  const isExplicitSmt = /\b(SMT|SMD|DROW\s*SMD|SURFACE\s*MOUNT)\b/i.test(
    `${raw.description} ${raw.packageFootprint}`
  );
  const isBarePcb =
    PCB_RX.test(combined) ||
    /^PCB\d*$/i.test(raw.refDes) ||
    /^Fabrication$/i.test(raw.partType) ||
    /^FAB-/i.test(raw.customerPartNumber);

  if (raw.isAsRequired || CHEMICAL_RX.test(combined)) {
    category = 'Chemical';
    confidence = raw.isAsRequired && !CHEMICAL_RX.test(combined) ? 'medium' : 'high';
    xrayFlag = false;
    finePitchFlag = false;
    pinCount = 0;
  } else if (isBarePcb) {
    category = 'PCB';
    confidence = 'high';
    xrayFlag = false;
    finePitchFlag = false;
    pinCount = 0;
  } else if (LABEL_PACK_RX.test(combined) || /^LBL\d*/i.test(raw.refDes)) {
    category = 'LabelPack';
    confidence = 'high';
    xrayFlag = false;
    finePitchFlag = false;
    pinCount = 0;
  } else if (
    CABLE_RX.test(combined) ||
    (/^W\d+/i.test(raw.refDes) && !SMD_PKG_RX.test(combined))
  ) {
    category = 'Cable';
    confidence = 'high';
    xrayFlag = false;
    finePitchFlag = false;
    pinCount = 0;
  } else if (
    MECH_FORCE_RX.test(`${raw.description} ${raw.packageFootprint} ${raw.customerPartNumber}`) ||
    (MECH_RX.test(combined) &&
      !/\b(CONN|HEADER|HDR|TERM\s*BLOCK|TERMINAL\s*BLOCK)\b/i.test(combined)) ||
    /^(BOX|ENCL|HS|BRK|HW|SC|NUT|WAS)\d*/i.test(raw.refDes)
  ) {
    category = 'Mechanical';
    confidence = 'high';
    xrayFlag = false;
    finePitchFlag = false;
    pinCount = 0;
  } else if (isExplicitSmt) {
    category = 'SMD';
    confidence = 'high';
  } else if (TH_PKG_RX.test(combined)) {
    category = 'TH';
    confidence = 'high';
    xrayFlag = false;
    finePitchFlag = false;
    if (pinCount === 0) {
      if (/\b(TEST\s*POINT|COLOR\s*CODED\s*LOOP)\b/i.test(combined)) pinCount = 1;
      else if (/\b(CAP|RES|DIODE|LED|AXIAL|RADIAL)\b/i.test(combined)) pinCount = 2;
      else if (/\b(TO-92|TO-220|TO-247|TRANS|MOSFET)\b/i.test(combined)) pinCount = 3;
      else pinCount = 4;
    }
    if (
      /\b(POST\s*WAVE|AFTER\s*WAVE|HAND\s*SOLDER|TERM\s*BLOCK|TERMINAL\s*BLOCK|PUSHBUTTON|TOGGLE|SWITCH|BARREL|D38999|PC\s*TAIL)\b/i.test(
        combined
      )
    ) {
      thRouting = 'AW';
    } else if (/\b(SELECTIVE|SS)\b/i.test(combined)) {
      thRouting = 'SS';
    } else {
      thRouting = 'BW';
    }
  } else if (SMD_PKG_RX.test(combined)) {
    category = 'SMD';
    confidence = 'high';
  } else if (ELECTRONIC_PART_TYPE_RX.test(raw.partType)) {
    category = 'SMD';
    confidence = 'medium';
  } else if (/^(R|C|L|FB|D|CR|Q|U|Y|X|FL|VR|TVS|LED)\d/i.test(raw.refDes)) {
    category = 'SMD';
    confidence = 'medium';
  } else if (/^(J|P|K|SW|F|TB)\d/i.test(raw.refDes)) {
    category = 'TH';
    confidence = 'medium';
    thRouting = /\b(TB|SW|K)\d/i.test(raw.refDes) ? 'AW' : 'BW';
    if (pinCount === 0) pinCount = 4;
  } else if (/^H\d/i.test(raw.refDes)) {
    category = 'Mechanical';
    confidence = 'medium';
  } else {
    category = 'SMD';
    confidence = 'low';
  }

  return {
    ...baseItem,
    category,
    thRouting,
    pinCount,
    xrayFlag,
    finePitchFlag,
    handSolderSmtFlag: false,
    milSpecPrepFlag,
    suggestedMechOpId: suggestMechanicalOperationId(category, combined),
    confidence,
    source: 'heuristic',
    rememberMpn: false,
  };
}

export interface ApiLookupItemResult {
  mpn: string;
  found: boolean;
  source?: 'digikey' | 'mouser' | 'findchips' | 'cache';
  manufacturer?: string;
  description?: string;
  packageCase?: string;
  mountingType?: string;
  category?: BomCategory;
  pinCount?: number;
  xrayFlag?: boolean;
  finePitchFlag?: boolean;
  datasheetUrl?: string;
  productUrl?: string;
  error?: string;
}

export function mergeApiLookupResult(
  item: BomLineItem,
  hit: ApiLookupItemResult
): BomLineItem {
  if (!hit.found) {
    return {
      ...item,
      apiNotes: hit.error ?? 'Not found online',
    };
  }
  const combined = `${hit.mpn} ${hit.manufacturer ?? ''} ${hit.description ?? ''} ${hit.packageCase ?? ''} ${hit.mountingType ?? ''}`;
  const cat = hit.category ?? item.category;
  const thRouting =
    cat === 'TH'
      ? (item.thRouting ??
        (/\b(TERMINAL\s*BLOCK|SWITCH|PUSHBUTTON)\b/i.test(combined) ? 'AW' : 'BW'))
      : null;

  return {
    ...item,
    manufacturer: item.manufacturer || hit.manufacturer || '',
    description: item.description || hit.description || '',
    packageFootprint: item.packageFootprint || hit.packageCase || hit.mountingType || '',
    category: cat,
    thRouting,
    pinCount: hit.pinCount && hit.pinCount > 0 ? hit.pinCount : item.pinCount,
    xrayFlag: hit.xrayFlag ?? item.xrayFlag,
    finePitchFlag: hit.finePitchFlag ?? item.finePitchFlag,
    suggestedMechOpId: suggestMechanicalOperationId(cat, combined),
    confidence: hit.source === 'findchips' ? 'medium' : 'high',
    source: hit.source ?? 'digikey',
    rememberMpn: true,
    datasheetUrl: hit.datasheetUrl ?? item.datasheetUrl,
    productUrl: hit.productUrl ?? item.productUrl,
    apiNotes: hit.source ? `Matched via ${hit.source}` : undefined,
  };
}

export function summarizeBomForQuote(
  items: BomLineItem[],
  standards: ProcessStandards
): BomSummary {
  const opMap = new Map(standards.mechanicalCatalog.map((op) => [op.id, op]));

  let activeCodes = 0;
  let smdCodes = 0;
  let smdParts = 0;
  let xrayParts = 0;
  let finePitchParts = 0;
  let handSolderSmtParts = 0;
  let thCodes = 0;
  let thParts = 0;
  let bwCodes = 0;
  let bwParts = 0;
  let ssCodes = 0;
  let ssParts = 0;
  let ssPins = 0;
  let awCodes = 0;
  let awParts = 0;
  let milSpecPrepParts = 0;
  let mechCodes = 0;
  let mechParts = 0;
  let chemicalCodes = 0;
  let chemicalArLines = 0;
  let cableCodes = 0;
  let cableParts = 0;
  let pcbCodes = 0;
  let labelPackCodes = 0;
  let labelPackParts = 0;
  let dnpCodes = 0;
  let lowConfidenceCount = 0;

  const suggestedMechanicalItems: SuggestedMechanicalItem[] = [];

  for (const item of items) {
    if (item.confidence === 'low' && item.category !== 'DNP') {
      lowConfidenceCount++;
    }
    if (item.category === 'DNP') {
      dnpCodes++;
      continue;
    }

    const q = item.isAsRequired ? 0 : item.qtyPerAssembly;
    if (item.category !== 'PCB') {
      activeCodes++;
    }
    if (item.milSpecPrepFlag) {
      milSpecPrepParts += q;
    }

    switch (item.category) {
      case 'SMD':
        smdCodes++;
        smdParts += q;
        if (item.xrayFlag) xrayParts += q;
        if (item.finePitchFlag) finePitchParts += q;
        if (item.handSolderSmtFlag) handSolderSmtParts += q;
        break;
      case 'TH':
        thCodes++;
        thParts += q;
        if (item.thRouting === 'SS') {
          ssCodes++;
          ssParts += q;
          ssPins += q * (item.pinCount || 4);
        } else if (item.thRouting === 'AW') {
          awCodes++;
          awParts += q;
        } else {
          bwCodes++;
          bwParts += q;
        }
        break;
      case 'Mechanical':
        mechCodes++;
        mechParts += q;
        break;
      case 'Chemical':
        chemicalCodes++;
        if (item.isAsRequired) chemicalArLines++;
        break;
      case 'Cable':
        cableCodes++;
        cableParts += q;
        break;
      case 'PCB':
        pcbCodes++;
        break;
      case 'LabelPack':
        labelPackCodes++;
        labelPackParts += q;
        break;
    }

    if (
      item.category === 'Mechanical' ||
      item.category === 'Chemical' ||
      item.category === 'Cable' ||
      item.category === 'LabelPack'
    ) {
      const opId =
        item.suggestedMechOpId ?? suggestMechanicalOperationId(item.category, item.description);
      const op = opId ? opMap.get(opId) : undefined;
      const fallbackCat: MechanicalCategory =
        item.category === 'Chemical'
          ? 'Chemicals, Adhesives & Thermal'
          : item.category === 'Cable'
            ? 'Wires, Cables & Harnesses'
            : item.category === 'LabelPack'
              ? 'Label, Bag/Tag & Pack'
              : 'Hardware & Fasteners';

      suggestedMechanicalItems.push({
        bomItemId: item.id,
        assemblyGroup: item.assemblyGroup || 'Box / Enclosure',
        mpn: item.mpn || item.customerPartNumber,
        description: item.description,
        qty: item.isAsRequired ? 1 : Math.max(1, q),
        isAsRequired: item.isAsRequired,
        suggestedOperationId: op?.id ?? opId ?? 'hw-small',
        suggestedOperationName: op?.name ?? 'Small Hardware (Screws / Nuts / Washers)',
        suggestedCategory: op?.category ?? fallbackCat,
      });
    }
  }

  let suggestedComplexity: ComplexityLevel = 1;
  if (xrayParts >= 3 || finePitchParts >= 20 || smdParts >= 800) {
    suggestedComplexity = 4;
  } else if (xrayParts >= 1 || finePitchParts >= 5 || smdParts >= 300) {
    suggestedComplexity = 3;
  } else if (smdParts >= 100) {
    suggestedComplexity = 2;
  }

  return {
    totalLines: items.length,
    activeCodes,
    smdCodes,
    smdParts,
    xrayParts,
    finePitchParts,
    handSolderSmtParts,
    thCodes,
    thParts,
    bwCodes,
    bwParts,
    ssCodes,
    ssParts,
    ssPins,
    awCodes,
    awParts,
    milSpecPrepParts,
    mechCodes,
    mechParts,
    chemicalCodes,
    chemicalArLines,
    cableCodes,
    cableParts,
    pcbCodes,
    labelPackCodes,
    labelPackParts,
    dnpCodes,
    suggestedComplexity,
    suggestedMechanicalItems,
    lowConfidenceCount,
  };
}
