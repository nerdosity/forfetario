import { describe, it, expect } from 'vitest'
import type { FatturaGrezza } from '@/domain/fatture'
import {
  calcolaFattura,
  fatturatoPerPeriodo,
  importoNetto,
  integraFatture,
  messaggioImportFatture,
  totaleAnno,
  totaliPerMese,
} from '@/domain/fatture'
import type { FatturaImportata } from '@/domain/types'

// Tutti i dati sono inventati.
function grezza(parziale: Partial<FatturaGrezza> = {}): FatturaGrezza {
  return {
    tipoDocumento: 'TD01',
    numero: '1',
    data: '2025-03-10',
    importoTotaleDocumento: null,
    righe: [],
    sconti: [],
    contributiCassa: [],
    ...parziale,
  }
}

describe('fatture importate', () => {
  it('esclude gli anticipi N1, include bollo e cassa, applica sconti, segnala il totale incoerente e sottrae le note di credito', () => {
    const f = calcolaFattura(
      grezza({
        righe: [
          { prezzoTotale: 1000, natura: null },
          { prezzoTotale: 2, natura: 'N2.2' }, // bollo riaddebitato: ricavo
          { prezzoTotale: 50, natura: 'N1' }, // anticipo: non ricavo
        ],
        contributiCassa: [40],
        sconti: [
          { tipo: 'SC', importo: 100, percentuale: null },
          { tipo: 'SC', importo: null, percentuale: 10 }, // 10% di 1042 = 104,20
          { tipo: 'MG', importo: 20, percentuale: null }, // maggiorazione: sconto negativo
        ],
        importoTotaleDocumento: 1092,
      }),
    )
    expect(f).toMatchObject({ ricavi: 1042, anticipi: 50, sconto: 184.2, mese: 3, notaDiCredito: false })
    expect(f?.daVerificare).toBeUndefined()
    expect(importoNetto(f!)).toBe(857.8)

    // Totale diverso di oltre 0,01 da ricavi + anticipi: da verificare.
    expect(calcolaFattura(grezza({ righe: [{ prezzoTotale: 100, natura: null }], importoTotaleDocumento: 100.5 }))?.daVerificare).toBe(true)
    // Entro la tolleranza di 0,01: nessun avviso.
    expect(calcolaFattura(grezza({ righe: [{ prezzoTotale: 100, natura: null }], importoTotaleDocumento: 100.01 }))?.daVerificare).toBeUndefined()
    // Senza numero o con data non valida la fattura non è utilizzabile.
    expect(calcolaFattura(grezza({ numero: ' ' }))).toBeNull()
    expect(calcolaFattura(grezza({ data: '2025-13-01' }))).toBeNull()

    // Una nota di credito (TD04) pesa in negativo nei totali per mese e per anno.
    const fatture = [
      calcolaFattura(grezza({ numero: '1', data: '2026-02-01', righe: [{ prezzoTotale: 500, natura: null }] }))!,
      calcolaFattura(grezza({ numero: '2', data: '2026-02-20', tipoDocumento: 'TD04', righe: [{ prezzoTotale: 120, natura: null }] }))!,
      calcolaFattura(grezza({ numero: '3', data: '2026-04-05', righe: [{ prezzoTotale: 300.5, natura: null }] }))!,
    ]
    expect(fatture[1].notaDiCredito).toBe(true)
    expect(importoNetto(fatture[1])).toBe(-120)
    const mesi = totaliPerMese(fatture)
    expect(mesi[1]).toBe(380)
    expect(mesi[3]).toBe(300.5)
    expect(totaleAnno(fatture)).toBe(680.5)
  })

  it('deduplica per numero e data, anche in un doppio import, conservando il mese scelto', () => {
    const f1 = calcolaFattura(grezza({ numero: '7', data: '2025-06-30', righe: [{ prezzoTotale: 1000, natura: null }] }))!
    const f2 = calcolaFattura(grezza({ numero: '8', data: '2025-07-15', righe: [{ prezzoTotale: 400, natura: null }] }))!
    const f3 = calcolaFattura(grezza({ numero: '1', data: '2026-01-10', righe: [{ prezzoTotale: 250, natura: null }] }))!
    // L'insieme letto contiene f1 due volte (stesso file selezionato due volte).
    const lette = [f1, f2, f3, f1]
    const stato = new Map<number, FatturaImportata[]>()

    const primo = integraFatture((a) => stato.get(a), lette)
    expect(primo.nuove).toBe(3)
    expect(primo.aggiornate).toBe(0)
    for (const [a, fs] of primo.perAnno) stato.set(a, fs)
    expect(totaleAnno(stato.get(2025)!)).toBe(1400)
    expect(messaggioImportFatture(primo, 0, [f1, f2, f3])).toBe(
      'Importate 3 fatture nuove. Per anno: 2 nel 2025, 1 nel 2026. File saltati: 0.',
    )

    // L'utente sposta f2 da luglio ad agosto.
    stato.set(2025, stato.get(2025)!.map((f) => (f.numero === '8' ? { ...f, mese: 8 } : f)))

    // Secondo import dello stesso insieme: stesso numero di fatture, stesso totale, mese manuale conservato.
    const secondo = integraFatture((a) => stato.get(a), lette)
    expect(secondo.nuove).toBe(0)
    expect(secondo.aggiornate).toBe(3)
    for (const [a, fs] of secondo.perAnno) stato.set(a, fs)
    expect(stato.get(2025)).toHaveLength(2)
    expect(stato.get(2026)).toHaveLength(1)
    expect(totaleAnno(stato.get(2025)!)).toBe(1400)
    expect(stato.get(2025)!.find((f) => f.numero === '8')?.mese).toBe(8)
    expect(messaggioImportFatture(secondo, 1, [f1])).toBe(
      'Importate 3 già presenti aggiornate. Per anno: 1 nel 2025. File saltati: 1.',
    )
  })

  it('attribuisce le fatture ai periodi per data e rifiuta quelle fuori da ogni periodo', () => {
    const f = (numero: string, data: string, importo: number) =>
      calcolaFattura(grezza({ numero, data, righe: [{ prezzoTotale: importo, natura: null }] }))!
    const fatture = [f('1', '2025-02-10', 100), f('2', '2025-06-30', 50), f('3', '2025-07-01', 200)]
    const periodi = [
      { meseInizio: 1, giornoInizio: 1, meseFine: 6, giornoFine: 30 },
      { meseInizio: 7, giornoInizio: 1, meseFine: 12, giornoFine: 31 },
    ]
    expect(fatturatoPerPeriodo(fatture, periodi)).toEqual({ ok: true, valori: [150, 200] })
    // Con un solo periodo vanno tutte.
    expect(fatturatoPerPeriodo(fatture, [periodi[0]])).toEqual({ ok: true, valori: [350] })
    // Periodi che lasciano scoperta una data: non si applica.
    const scoperti = [periodi[0], { meseInizio: 8, giornoInizio: 1, meseFine: 12, giornoFine: 31 }]
    const r = fatturatoPerPeriodo(fatture, scoperti)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.fuori.map((x) => x.numero)).toEqual(['3'])
  })
})
