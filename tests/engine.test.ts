import { describe, expect, it } from 'vitest'
import { amountInWords, formatINR, weeksToMonthsText, financialYear } from '../supabase/functions/_shared/engine/format.ts'
import { buildQuoteDoc, newQuoteInput } from '../supabase/functions/_shared/engine/quote.ts'
import { DEFAULT_SETTINGS, type Settings } from '../supabase/functions/_shared/engine/settings.ts'

// Test-only prices (real ones live in the private database).
const settings: Settings = {
  ...DEFAULT_SETTINGS,
  costs: { extraTasting: 25000, extraFlavour: 100000, extraTrial: 50000 },
}

describe('Indian formatting', () => {
  it('formats numbers', () => {
    expect(formatINR(900000)).toBe('9,00,000')
    expect(formatINR(1000000)).toBe('10,00,000')
    expect(formatINR(150000)).toBe('1,50,000')
    expect(formatINR(162000)).toBe('1,62,000')
    expect(formatINR(12345678)).toBe('1,23,45,678')
    expect(formatINR(999)).toBe('999')
  })
  it('writes amounts in words', () => {
    expect(amountInWords(900000)).toBe('Indian Rupees Nine Lakh only')
    expect(amountInWords(150000)).toBe('Indian Rupees One Lakh Fifty Thousand only')
    expect(amountInWords(1062000)).toBe('Indian Rupees Ten Lakh Sixty Two Thousand only')
    expect(amountInWords(12500000)).toBe('Indian Rupees One Crore Twenty Five Lakh only')
  })
  it('converts weeks to months', () => {
    expect(weeksToMonthsText(28)).toBe('6 - 7 months')
    expect(weeksToMonthsText(32)).toBe('7 - 8 months')
    expect(weeksToMonthsText(36)).toBe('8 - 9 months')
    expect(weeksToMonthsText(48)).toBe('11 - 12 months')
  })
  it('financial year', () => {
    expect(financialYear('2026-10-16')).toBe('2026-27')
    expect(financialYear('2027-03-31')).toBe('2026-27')
    expect(financialYear('2027-04-01')).toBe('2027-28')
  })
})

const ALL = { M1: true, M2: true, M3: true, M4: true, M5: true, M6: true }
const items = (d: ReturnType<typeof buildQuoteDoc>) => d.phases.flatMap((p) => p.items)

describe('Test case 1: El Chico (milestone, no ideation, 3 variants, ₹9,00,000)', () => {
  const input = newQuoteInput(settings, {
    clientNames: 'Raunaq Roy & Neeraj Roy', productDescription: 'sugar free sweet flavoured popped chips', variants: 3,
    modules: { ...ALL, M1: false },
    complexity: 'medium', model: 'milestone', counts: { prototypes: 3, tastings: 3, trials: 2 }, fee: 900000, feeConfirmed: true,
  })
  const doc = buildQuoteDoc(input, settings)
  it('one named phase per service, starting with Feasibility', () => {
    expect(doc.phases.map((p) => p.title)).toEqual([
      'Feasibility Study', 'Recipe Development & Standardisation', 'Contract Manufacturing & Scale-up',
      'Compliance & Licensing', 'Commercial Alignment',
    ])
    expect(items(doc).length).toBe(18)
    expect(doc.phases[1].items[0].n).toBe(6)
  })
  it('does not repeat benchmark research, and re-engages feasibility manufacturers', () => {
    const all = items(doc).map((i) => i.text).join(' ')
    expect(all.match(/benchmark products for ingredients/g)?.length).toBe(1)
    expect(items(doc).find((i) => i.id === 'm3-0')).toBeUndefined()
    expect(items(doc).find((i) => i.id === 'm4-1')!.text).toContain('re-engage those from the feasibility check')
  })
  it('subject lists the services', () => {
    expect(doc.subject).toBe('Quotation for feasibility, recipe development, scale-up, compliance and commercialisation of 3 sugar free sweet flavoured popped chips')
  })
  it('shifts the timeline earlier without gaps', () => {
    expect(doc.timeline.rows[0]).toMatchObject({ label: 'Feasibility Study', period: 'Week 1 - Week 5' })
    expect(doc.timeline.totalWeeks).toBe(33)
    expect(doc.timeline.total).toBe('33 Weeks = 7 - 8 Months')
  })
  it('fees, tranches and GST', () => {
    expect(doc.feesText).toBe('The fees for this project will be **INR 9,00,000 + GST,** with a target timeline of **7 - 8 months.**')
    expect(doc.tranches!.rows.map((r) => [r.name, r.pct, r.amount])).toEqual([
      ['Project Commencement', 25, '₹2,25,000'], ['First Tasting', 25, '₹2,25,000'],
      ['First Pilot Trial', 25, '₹2,25,000'], ['Technology Transfer', 25, '₹2,25,000'],
    ])
    expect(doc.gstSummary).toEqual({ fee: '₹9,00,000', gstLabel: 'GST @ 18%', gst: '₹1,62,000', total: '₹10,62,000' })
    expect(doc.warnings).toEqual([])
  })
  it('terms match the counts, include milestone payment terms and skip prototypes', () => {
    const texts = doc.assumptions.map((a) => a.text)
    expect(texts).toContain('**Tastings:** 3 tabletop tastings are included. Further tastings are charged as listed above.')
    expect(texts).toContain('**Pilot trials:** 2 pilot trials are included. Further trials are charged as listed above.')
    expect(texts.some((x) => x.includes('Prototypes'))).toBe(false)
    expect(doc.assumptions.map((a) => a.id)).toContain('a-termination')
    expect(doc.assumptions.map((a) => a.id)).not.toContain('a-termination-r')
    expect(doc.costs!.rows[0].value).toBe('Rs. 25,000 per tasting per flavour')
  })
})

describe('Without a Feasibility phase', () => {
  const doc = buildQuoteDoc(newQuoteInput(settings, { productDescription: 'chips', variants: 1, modules: { ...ALL, M1: false, M2: false }, fee: 1, feeConfirmed: true }), settings)
  it('recipe development starts with the benchmark review instead', () => {
    expect(doc.phases[0].title).toBe('Recipe Development & Standardisation')
    expect(doc.phases[0].items[0].id).toBe('m3-0')
    expect(items(doc).find((i) => i.id === 'm4-1')!.text).toMatch(/^Identify and shortlist/)
  })
})

describe('Test case 2: Gut health (milestone, ideation, 2 products, ₹10,00,000)', () => {
  const input = newQuoteInput(settings, {
    clientNames: 'Apurva Shah', productDescription: 'laxative/gut health products', variants: 2,
    complexity: 'medium', model: 'milestone', counts: { prototypes: 4, tastings: 4, trials: 3 }, fee: 1000000, feeConfirmed: true,
  })
  const doc = buildQuoteDoc(input, settings)
  it('has 6 phases with ideation first', () => {
    expect(doc.phases.length).toBe(6)
    expect(doc.phases[0].title).toBe('Ideation & Rapid Prototyping')
    expect(doc.phases[0].items[1].text).toBe('Create up to 4 rapid prototypes to explore product directions.')
    expect(doc.subject).toContain('Quotation for ideation, feasibility, recipe development')
  })
  it('uses Second Tasting with 4 tastings', () => {
    expect(doc.tranches!.rows[1].name).toBe('Second Tasting')
  })
  it('includes the prototype term and full timeline', () => {
    expect(doc.assumptions.map((a) => a.text)).toContain('**Prototypes:** Up to 4 rapid prototypes are included. They are for ideation only; no formulation IP is transferred at this stage.')
    expect(doc.timeline.total).toBe('39 Weeks = 9 Months')
    expect(doc.gstSummary!.total).toBe('₹11,80,000')
  })
})

describe('Test case 3: Wafer snacks (retainer ₹1,50,000/month, all services)', () => {
  const input = newQuoteInput(settings, {
    clientNames: 'Test Client', productDescription: 'wafer based snacks', variants: 5,
    modules: ALL, complexity: 'medium', model: 'retainer', fee: 150000, feeConfirmed: true,
  })
  const doc = buildQuoteDoc(input, settings)
  it('uses per-month wording', () => {
    expect(doc.feesText).toContain('INR 1,50,000 + GST per month')
    expect(items(doc).find((i) => i.id === 'm3-4')!.text).toContain('2 tasting sessions per month')
    expect(doc.tranches).toBeUndefined()
    expect(doc.feeLines.map((l) => l.text)).toEqual(['**The fee is payable at the start of every month.**', 'Estimated total fees: INR 13,50,000 + GST (9 months × INR 1,50,000).'])
  })
  it('ends with Technology Transfer; the commercial run row is optional', () => {
    const last = doc.timeline.rows.at(-1)!
    expect(last.label).toBe('Technology Transfer')
    expect(last.period).toBe('Week 35 - Week 39')
    expect(doc.removed.find((r) => r.key === 't-commercial')?.kind).toBe('Optional timeline row')
  })
  it('uses retainer payment and termination terms', () => {
    const ids = doc.assumptions.map((a) => a.id)
    expect(ids).toContain('a-pay-retainer')
    expect(ids).toContain('a-termination-r')
    expect(ids).not.toContain('a-termination')
  })
})

describe('Standalone services', () => {
  const input = newQuoteInput(settings, {
    clientNames: 'X', productDescription: 'protein bars', variants: 2,
    modules: { M1: false, M2: false, M3: false, M4: false, M5: false, M6: false }, addOns: ['x-fssai', 'x-approval'], fee: 100000, feeConfirmed: true,
  })
  const doc = buildQuoteDoc(input, settings)
  it('lists them under Additional Services with an "As agreed" timeline', () => {
    expect(doc.phases.map((p) => p.title)).toEqual(['Additional Services'])
    expect(doc.phases[0].items[0].text).toMatch(/^\*\*FSSAI Licensing:\*\*/)
    expect(doc.timeline.rows.map((r) => r.period)).toEqual(['As agreed', 'As agreed'])
    expect(doc.subject).toBe('Quotation for FSSAI licensing and product approvals of 2 protein bars')
  })
})

describe('MOU', () => {
  it('does not repeat payment/termination terms in its assumptions clause', async () => {
    const { buildMouDoc } = await import('../supabase/functions/_shared/engine/mou.ts')
    const { EMPTY_CLIENT } = await import('../supabase/functions/_shared/engine/intake.ts')
    const quote = newQuoteInput(settings, { productDescription: 'chips', variants: 3, fee: 900000, feeConfirmed: true })
    const mou = buildMouDoc({ quote, client: EMPTY_CLIENT, texts: {}, effectiveDate: null, place: 'Mumbai' }, settings)
    const sec = mou.sections.find((s) => s.key === 'assumptions')!
    const list = sec.blocks.find((b) => b.type === 'items')!
    const texts = list.type === 'items' ? list.items.map((i) => i.text).join(' ') : ''
    expect(texts).toContain('**Tastings:**')
    expect(texts).not.toContain('**Payment:**')
    expect(texts).not.toContain('**Termination:**')
    expect(mou.sections.find((s) => s.key === 'background')!.blocks[0]).toMatchObject({ type: 'p' })
  })
})

describe('Re-ordering', () => {
  it('follows Jay’s order for scope points and terms', () => {
    const base = newQuoteInput(settings, { productDescription: 'chips', variants: 1, fee: 1, feeConfirmed: true })
    const input = { ...base, order: { 'scope:M1': ['m1-3', 'm1-1'], terms: ['a-handover'] } }
    const doc = buildQuoteDoc(input, settings)
    expect(doc.phases[0].items.map((i) => i.id)).toEqual(['m1-3', 'm1-1', 'm1-2'])
    expect(doc.phases[0].items.map((i) => i.n)).toEqual([1, 2, 3])
    expect(doc.assumptions[0].id).toBe('a-handover')
    expect(doc.assumptions[0].roman).toBe('i')
  })
})

describe('Custom timeline rows', () => {
  it('go before the open-ended row, count towards the total, and show "As agreed" without weeks', () => {
    const base = newQuoteInput(settings, { productDescription: 'chips', variants: 1, fee: 1, feeConfirmed: true })
    const input = {
      ...base,
      added: { timeline: [{ id: 'ct-1', text: 'Consumer testing' }, { id: 'ct-2', text: 'Launch support' }] },
      timeline: { 'ct-1': { start: 38, end: 44 } },
    }
    const doc = buildQuoteDoc(input, settings)
    const labels = doc.timeline.rows.map((r) => r.label)
    expect(labels.slice(-3)).toEqual(['Technology Transfer', 'Consumer testing', 'Launch support'])
    expect(doc.timeline.rows.find((r) => r.id === 'ct-2')!.period).toBe('As agreed')
    expect(doc.timeline.totalWeeks).toBe(44)
  })
})


describe('One editing system', () => {
  const base = newQuoteInput(settings, { productDescription: 'chips', variants: 1, fee: 900000, feeConfirmed: true })
  it('removes and restores any line, row, term or section', () => {
    const doc = buildQuoteDoc({ ...base, hidden: ['m1-2', 't-feasibility', 'c-flavour', 'a-outcomes', 'validity', 'gstSummary', 'sec:costs'] }, settings)
    expect(doc.phases[0].items.map((i) => i.id)).toEqual(['m1-1', 'm1-3'])
    expect(doc.timeline.rows.some((r) => r.id === 't-feasibility')).toBe(false)
    expect(doc.assumptions.some((a) => a.id === 'a-outcomes')).toBe(false)
    expect(doc.validity).toBe('')
    expect(doc.gstSummary).toBeUndefined()
    expect(doc.sections).not.toContain('costs')
    expect(doc.removed.map((r) => r.key).sort()).toEqual(['a-pay-retainer', 'a-termination-r', 'a-outcomes', 'c-flavour', 'gstSummary', 'm1-2', 'm6-2', 'm6-3', 'sec:costs', 't-commercial', 't-feasibility', 'validity'].sort())
  })
  it('lets Jay switch on a term meant for the other model', () => {
    const doc = buildQuoteDoc({ ...base, shown: ['a-pay-retainer'] }, settings)
    expect(doc.assumptions.map((a) => a.id)).toContain('a-pay-retainer')
  })
  it('moves sections and adds lines to any list', () => {
    const doc = buildQuoteDoc({
      ...base,
      order: { sections: ['timeline', 'scope'] },
      added: { 'scope:M2': [{ id: 'ln-1', text: 'Extra point' }], terms: [{ id: 'ln-2', text: 'Extra term' }], costs: [{ id: 'ln-3', text: 'Extra cost', value: 'Rs. 5,000' }] },
    }, settings)
    expect(doc.sections.slice(0, 2)).toEqual(['timeline', 'scope'])
    expect(doc.phases[1].items.at(-1)!.text).toBe('Extra point')
    expect(doc.assumptions.at(-1)!.text).toBe('Extra term')
    expect(doc.costs!.rows.at(-1)).toMatchObject({ label: 'Extra cost', value: 'Rs. 5,000' })
  })
  it('upgrades quotes saved by the older version', () => {
    const old = {
      ...base, hidden: undefined, shown: undefined, order: undefined, added: undefined,
      removedItems: ['m1-2'], customItems: [{ id: 'ci-1', group: 'M2', text: 'Old custom point' }],
      assumptionsChecked: { 'a-outcomes': false }, customAssumptions: [], removedCosts: [], customCosts: [],
      removedTimelineRows: [], showGstSummary: false, showRetainerEstimate: true, showAdditionalCosts: true, hiddenLines: ['mouNote'],
    } as unknown as typeof base
    const doc = buildQuoteDoc(old, settings)
    expect(doc.phases[0].items.map((i) => i.id)).toEqual(['m1-1', 'm1-3'])
    expect(doc.phases[1].items.at(-1)!.text).toBe('Old custom point')
    expect(doc.assumptions.some((a) => a.id === 'a-outcomes')).toBe(false)
    expect(doc.gstSummary).toBeUndefined()
    expect(doc.mouNote).toBe('')
  })
})


describe('Standard document (based on Jay’s edits)', () => {
  const base = newQuoteInput(settings, { productDescription: 'chips', variants: 1, fee: 1, feeConfirmed: true })
  it('Commercial Alignment lists only the technology transfer by default', () => {
    const doc = buildQuoteDoc(base, settings)
    expect(doc.phases.at(-1)!.items.map((i) => i.id)).toEqual(['m6-1'])
    expect(doc.timeline.rows.map((r) => r.label)).not.toContain('Commercial Run Support')
    expect(doc.removed.filter((r) => r.kind.startsWith('Optional')).map((r) => r.key)).toEqual(expect.arrayContaining(['m6-2', 'm6-3', 't-commercial']))
  })
  it('optional lines come back with one “add back” (shown)', () => {
    const doc = buildQuoteDoc({ ...base, shown: ['m6-3', 't-commercial'] }, settings)
    expect(doc.phases.at(-1)!.items.map((i) => i.id)).toEqual(['m6-1', 'm6-3'])
    expect(doc.timeline.rows.at(-1)!.label).toBe('Commercial Run Support')
  })
})
