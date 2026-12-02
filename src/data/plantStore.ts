import type {
  ActionPriority,
  ActionType,
  GroundedCitation,
  InventoryItem,
  KnowledgeDocument,
  OperationsTicket,
  PendingConfirmation,
} from '../types/plant';

export const INITIAL_KNOWLEDGE_BASE: KnowledgeDocument[] = [
  {
    id: 'SOP-CNC-04',
    title: 'CNC Spindle Overheat & Coolant Flow Fault (Code E-402)',
    category: 'SOP',
    equipment: 'CNC-Line-2',
    language: 'English',
    keywords: [
      'cnc', 'cnc-line-2', 'spindle', 'overheat', 'e-402', 'e402', 'coolant',
      'pressure', 'bearing', '78', '2.4', 'strainer', 'solenoid', 'sv-12',
      'vlv-24v-nc', 'valve', 'work order', 'restart'
    ],
    content:
      'Triggered when spindle bearing temperature exceeds 78°C or coolant line pressure drops below 2.4 bar on CNC-Line-2 (Fault Code E-402). Step 1: Halt cycle via controlled feed-hold. Step 2: Inspect and clean primary coolant suction strainer. Step 3: Test 24V coolant bypass solenoid valve SV-12 for coil continuity and mechanical sticking. Step 4: Replace valve with spare SKU VLV-24V-NC (Bay B-02) if stuck closed. Step 5: Log a maintenance work order and confirm coolant pressure stabilizes above 2.6 bar before restarting spindle.',
    updatedAt: '2026-10-14',
    author: 'Reliability Eng. Team',
  },
  {
    id: 'WIKI-CS-19',
    title: 'Cold Storage Compressor Trip & Door Seal Protocol',
    category: 'Engineering Wiki',
    equipment: 'Cold Room B',
    language: 'English',
    keywords: [
      'cold', 'storage', 'cold room b', 'compressor', 'trip', 'alarm', '4.5',
      'door', 'seal', 'condenser', 'coil', 'strip', 'curtain', '15mm', 'suction',
      'pressure', '38', '45', 'psi', '1.5', 'temperature', 'priority ticket'
    ],
    content:
      'Cold Room B high-temperature alarm triggers above 4.5°C. Immediate checks: (1) Verify condenser coil fan airflow and clear frost buildup; (2) Inspect PVC strip curtain and door gasket gap (must be <15mm); (3) Check compressor suction pressure gauge (nominal 38–45 PSI). Escalation rule: Raise a HIGH priority incident ticket immediately if chamber temperature rises more than 1.5°C within 20 minutes.',
    updatedAt: '2026-11-02',
    author: 'HVAC & Utilities Lead',
  },
  {
    id: 'TKT-8821',
    title: 'Past Shift Ticket #8821 — Packaging Line 3 Conveyor Jam',
    category: 'Incident Ticket',
    equipment: 'Packaging Line 3',
    language: 'English',
    keywords: [
      '8821', 'packaging', 'line 3', 'conveyor', 'jam', 'photo-eye', 'sensor',
      'pe-09', 'sen-pe-09', 'belt', 'blt-pu-18', 'bay a-04', 'worn', 'misaligned'
    ],
    content:
      'Root cause of Packaging Line 3 carton accumulation jam: misaligned retro-reflective photo-eye sensor PE-09 (replacement SKU SEN-PE-09, Bay A-07) combined with frayed polyurethane drive belt SKU BLT-PU-18 (stored at Bay A-04). Resolution: Re-aligned PE-09 bracket to 90° reflector axis, replaced worn belt from Bay A-04, and verified 40 cartons/min steady throughput.',
    updatedAt: '2026-11-21',
    author: 'Shift B Maintenance',
  },
  {
    id: 'CHAT-SHIFT-12',
    title: 'Night Shift Handover — Boiler Feed Pump #1 Gland Weepage',
    category: 'Shift Handover',
    equipment: 'Boiler Feed Pump #1',
    language: 'English',
    keywords: [
      'shift', 'handover', 'night', 'boiler', 'feed', 'pump', 'gland', 'weepage',
      'leak', 'seal', 'seal-bf-02', 'drops', '10', 'preventive', 'work order'
    ],
    content:
      'Night shift observation on Boiler Feed Pump #1: Minor mechanical gland weepage noticed at ~6 drops/min during peak steam demand. Keep spare mechanical seal SKU SEAL-BF-02 (Bay C-01) staged on standby. Escalation threshold: Create a preventive maintenance work order immediately if leakage exceeds 10 drops/min.',
    updatedAt: '2026-11-28',
    author: 'Night Shift Supervisor',
  },
];

export const INITIAL_INVENTORY: InventoryItem[] = [
  {
    sku: 'VLV-24V-NC',
    name: '24V DC Normally-Closed Coolant Solenoid Valve (SV-12)',
    bay: 'Bay B-02',
    quantity: 6,
    reorderThreshold: 2,
    unit: 'pcs',
    system: 'CNC-Line-2 Coolant',
    lastUpdated: '2026-11-27 18:40',
  },
  {
    sku: 'BLT-PU-18',
    name: '18mm Polyurethane High-Grip Conveyor Belt',
    bay: 'Bay A-04',
    quantity: 11,
    reorderThreshold: 3,
    unit: 'belts',
    system: 'Packaging Line 3',
    lastUpdated: '2026-11-26 14:15',
  },
  {
    sku: 'SEAL-BF-02',
    name: 'High-Temp Mechanical Shaft Seal (Boiler Feed)',
    bay: 'Bay C-01',
    quantity: 3,
    reorderThreshold: 2,
    unit: 'kits',
    system: 'Boiler Feed Pump #1',
    lastUpdated: '2026-11-28 02:10',
  },
  {
    sku: 'SEN-PE-09',
    name: 'Retro-Reflective Photo-Eye Sensor (PE-09)',
    bay: 'Bay A-07',
    quantity: 8,
    reorderThreshold: 2,
    unit: 'units',
    system: 'Packaging Line 3',
    lastUpdated: '2026-11-25 09:30',
  },
];

export const INITIAL_TICKETS: OperationsTicket[] = [
  {
    id: 'TKT-8821',
    type: 'Incident Ticket',
    title: 'Packaging Line 3 conveyor jam — PE-09 & belt replacement',
    details: 'Re-aligned photo-eye sensor PE-09 and replaced worn drive belt SKU BLT-PU-18 from Bay A-04.',
    priority: 'HIGH',
    status: 'RESOLVED',
    relatedSku: 'BLT-PU-18',
    quantityDelta: -1,
    createdAt: '2026-11-21 16:22',
    confirmedVia: 'Voice Read-Back',
  },
  {
    id: 'WO-9014',
    type: 'Maintenance Work Order',
    title: 'Boiler Feed Pump #1 gland weepage monitoring',
    details: 'Check mechanical gland drop rate every 2 hours; keep SKU SEAL-BF-02 ready if >10 drops/min.',
    priority: 'MEDIUM',
    status: 'IN_PROGRESS',
    relatedSku: 'SEAL-BF-02',
    createdAt: '2026-11-28 04:45',
    confirmedVia: 'Manual Control',
  },
];

/**
 * Vernacular / Hinglish / Code-Switched keyword expansion map
 * Maps regional shop-floor terms to canonical English technical tokens.
 */
const VERNACULAR_EXPANSIONS: Record<string, string[]> = {
  garam: ['overheat', 'temperature', 'hot', '78', 'bearing', 'e-402', 'spindle', 'coolant'],
  garmi: ['overheat', 'temperature', 'hot', 'e-402', 'spindle'],
  tapman: ['temperature', 'overheat', '4.5', '78'],
  thanda: ['cold', 'storage', 'cold room b', 'compressor', '4.5'],
  thand: ['cold', 'storage', 'compressor'],
  baraf: ['frost', 'condenser', 'cold room b'],
  darwaza: ['door', 'seal', 'strip', 'curtain', '15mm'],
  parda: ['strip', 'curtain', '15mm'],
  pankha: ['fan', 'condenser', 'airflow'],
  paani: ['coolant', 'flow', 'pressure', 'leak', 'weepage'],
  pani: ['coolant', 'flow', 'pressure', 'leak', 'weepage'],
  dabav: ['pressure', 'bar', 'psi', '2.4', '38', '45'],
  dabao: ['pressure', 'bar', 'psi'],
  channi: ['strainer', 'coolant'],
  jaali: ['strainer', 'coolant'],
  jam: ['jam', 'conveyor', 'belt', 'pe-09', 'packaging'],
  atak: ['jam', 'stuck', 'conveyor', 'solenoid', 'sv-12'],
  fas: ['jam', 'stuck', 'conveyor', 'solenoid'],
  phasa: ['stuck', 'jam', 'solenoid', 'sv-12'],
  ruk: ['trip', 'halt', 'jam', 'stop'],
  band: ['trip', 'closed', 'stuck', 'stop', 'halt'],
  kharab: ['fault', 'worn', 'misaligned', 'trip', 'stuck'],
  kharaab: ['fault', 'worn', 'misaligned', 'trip', 'stuck'],
  ghis: ['worn', 'belt', 'blt-pu-18'],
  toot: ['worn', 'frayed', 'broken', 'belt'],
  tedha: ['misaligned', 'pe-09', 'sensor'],
  hila: ['misaligned', 'pe-09', 'sensor'],
  tapak: ['weepage', 'drops', 'leak', 'seal', 'boiler'],
  boond: ['drops', 'weepage', '10', 'seal'],
  boondein: ['drops', 'weepage', '10', 'seal'],
  chua: ['weepage', 'leak', 'drops'],
  risav: ['weepage', 'leak', 'seal'],
  bhatti: ['boiler', 'feed', 'pump'],
  motor: ['spindle', 'compressor', 'pump'],
  machine: ['cnc', 'cnc-line-2', 'packaging', 'boiler', 'compressor'],
  purza: ['sku', 'valve', 'belt', 'seal', 'sensor', 'bay'],
  samaan: ['sku', 'bay', 'inventory', 'valve', 'belt', 'seal'],
  stock: ['inventory', 'sku', 'bay', 'quantity'],
  rakha: ['bay', 'stored'],
  kahan: ['bay', 'location'],
  purana: ['past', '8821', 'ticket', 'shift', 'handover'],
  raat: ['night', 'shift', 'handover'],
  pichli: ['past', 'shift', '8821', 'handover'],
  aawaz: ['alarm', 'bearing', 'compressor', 'jam'],
  alarm: ['alarm', '4.5', 'e-402', 'trip'],
  chalu: ['restart', 'start'],
  shuru: ['restart', 'start'],
};

function tokenizeAndExpand(query: string): { rawTokens: string[]; expandedTokens: string[]; matchedVernacular: string[] } {
  const cleaned = query
    .toLowerCase()
    .replace(/[^a-z0-9\-_.°\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const expanded = new Set<string>(cleaned);
  const matchedVernacular: string[] = [];

  for (const token of cleaned) {
    if (VERNACULAR_EXPANSIONS[token]) {
      matchedVernacular.push(token);
      for (const mapped of VERNACULAR_EXPANSIONS[token]) {
        expanded.add(mapped);
      }
    }
    // Prefix / substring check for slight Hinglish spelling variants (e.g. "tapakna", "garammm")
    for (const [vKey, mappedList] of Object.entries(VERNACULAR_EXPANSIONS)) {
      if (token.startsWith(vKey) && token !== vKey) {
        matchedVernacular.push(`${token}→${vKey}`);
        for (const mapped of mappedList) {
          expanded.add(mapped);
        }
      }
    }
  }

  return {
    rawTokens: cleaned,
    expandedTokens: Array.from(expanded),
    matchedVernacular: Array.from(new Set(matchedVernacular)),
  };
}

export function searchPlantKnowledge(
  query: string,
  docs: KnowledgeDocument[]
): { citations: GroundedCitation[]; expandedTerms: string[] } {
  const { rawTokens, expandedTokens, matchedVernacular } = tokenizeAndExpand(query);

  const scored: GroundedCitation[] = [];

  for (const doc of docs) {
    const haystack = `${doc.id} ${doc.title} ${doc.category} ${doc.equipment} ${doc.keywords.join(' ')} ${doc.content}`.toLowerCase();
    let score = 0;
    const matchedTerms = new Set<string>();

    for (const token of expandedTokens) {
      if (doc.id.toLowerCase() === token || doc.id.toLowerCase().includes(token)) {
        score += 12;
        matchedTerms.add(token);
      } else if (doc.equipment.toLowerCase().includes(token)) {
        score += 7;
        matchedTerms.add(token);
      } else if (doc.keywords.some((k) => k.toLowerCase() === token || k.toLowerCase().includes(token))) {
        score += 5;
        matchedTerms.add(token);
      } else if (haystack.includes(token)) {
        score += 2;
        matchedTerms.add(token);
      }
    }

    // Boost direct raw query matches slightly higher
    for (const raw of rawTokens) {
      if (haystack.includes(raw)) {
        score += 2;
      }
    }

    if (score > 0) {
      scored.push({
        id: doc.id,
        title: doc.title,
        category: doc.category,
        equipment: doc.equipment,
        matchedTerms: Array.from(new Set([...matchedVernacular, ...matchedTerms])).slice(0, 8),
        snippet: doc.content,
        score,
        retrievedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  return {
    citations: scored.slice(0, 4),
    expandedTerms: matchedVernacular,
  };
}

export function checkInventory(skuOrItem: string, inventory: InventoryItem[]): InventoryItem[] {
  const { expandedTokens } = tokenizeAndExpand(skuOrItem);
  const queryLower = skuOrItem.toLowerCase().trim();

  if (!queryLower || queryLower === 'all') {
    return inventory;
  }

  const matches = inventory.filter((item) => {
    const text = `${item.sku} ${item.name} ${item.bay} ${item.system}`.toLowerCase();
    if (text.includes(queryLower)) return true;
    return expandedTokens.some((tok) => text.includes(tok));
  });

  return matches;
}

export function buildPendingConfirmation(args: {
  action_type: ActionType;
  title: string;
  details: string;
  priority?: ActionPriority;
  sku?: string;
  delta_quantity?: number;
}): PendingConfirmation {
  const confirmationId = `CONF-${Math.floor(1000 + Math.random() * 9000)}`;
  const priority: ActionPriority = args.priority ?? 'MEDIUM';
  const actionLabel =
    args.action_type === 'create_work_order'
      ? 'Create Maintenance Work Order'
      : args.action_type === 'create_ticket'
      ? 'Create Incident Ticket'
      : 'Update Spare Parts Inventory';

  const skuPhrase = args.sku
    ? ` Stock change: ${args.delta_quantity !== undefined ? `${args.delta_quantity > 0 ? '+' : ''}${args.delta_quantity}` : '0'} units on ${args.sku}.`
    : '';

  const readbackPrompt = `Read-back check (${confirmationId}): I have staged action "${actionLabel}" titled "${args.title}" with ${priority} priority.${skuPhrase} Details: ${args.details}. Please say Confirm to execute, or Cancel to abort.`;

  return {
    confirmationId,
    actionType: args.action_type,
    title: args.title,
    details: args.details,
    priority,
    sku: args.sku,
    deltaQuantity: args.delta_quantity,
    readbackPrompt,
    stagedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };
}

export function structureFieldKnowledgeNote(args: {
  topic: string;
  raw_note: string;
  language?: string;
  existingCount: number;
}): KnowledgeDocument {
  const id = `FIELD-${String(101 + args.existingCount).padStart(3, '0')}`;
  const rawTokens = `${args.topic} ${args.raw_note}`
    .toLowerCase()
    .replace(/[^a-z0-9\-_\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  return {
    id,
    title: args.topic.trim(),
    category: 'Field Tip',
    equipment: 'Plant Floor Field Capture',
    language: args.language?.trim() || 'Hinglish / English',
    keywords: Array.from(new Set(rawTokens)).slice(0, 15),
    content: args.raw_note.trim(),
    updatedAt: new Date().toISOString().slice(0, 10),
    author: 'Floor Technician (Live Capture)',
  };
}

export const STORAGE_KEYS = {
  knowledge: 'vaniops_knowledge_v1',
  inventory: 'vaniops_inventory_v1',
  tickets: 'vaniops_tickets_v1',
  confirmedCount: 'vaniops_confirmed_count_v1',
};

export function loadPersistedState() {
  try {
    const kRaw = localStorage.getItem(STORAGE_KEYS.knowledge);
    const iRaw = localStorage.getItem(STORAGE_KEYS.inventory);
    const tRaw = localStorage.getItem(STORAGE_KEYS.tickets);
    const cRaw = localStorage.getItem(STORAGE_KEYS.confirmedCount);

    return {
      knowledge: kRaw ? (JSON.parse(kRaw) as KnowledgeDocument[]) : INITIAL_KNOWLEDGE_BASE,
      inventory: iRaw ? (JSON.parse(iRaw) as InventoryItem[]) : INITIAL_INVENTORY,
      tickets: tRaw ? (JSON.parse(tRaw) as OperationsTicket[]) : INITIAL_TICKETS,
      confirmedCount: cRaw ? Number(cRaw) : 0,
    };
  } catch {
    return {
      knowledge: INITIAL_KNOWLEDGE_BASE,
      inventory: INITIAL_INVENTORY,
      tickets: INITIAL_TICKETS,
      confirmedCount: 0,
    };
  }
}
