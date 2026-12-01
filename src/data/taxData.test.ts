import { describe, it, expect } from 'vitest'
import {
  DATI_FISCALI,
  ANNI_DISPONIBILI,
  datiAnno,
  aliquotaContributi,
  contributoFissoAnno,
  annoEsiste,
  annoDisponibilePiuVicino,
  datiEnpapConFallback,
  annoProvvisorio,
  validaAnno,
  validaDataIso,
  DATA_AGGIORNAMENTO_DATI,
} from './taxData'

describe('DATI_FISCALI', () => {
  it('carica almeno 4 anni', () => {
    expect(Object.keys(DATI_FISCALI).length).toBeGreaterThanOrEqual(4)
  })

  it('ANNI_DISPONIBILI è ordinato discendente', () => {
    for (let i = 0; i < ANNI_DISPONIBILI.length - 1; i++) {
      expect(ANNI_DISPONIBILI[i]).toBeGreaterThan(ANNI_DISPONIBILI[i + 1])
    }
  })

  it('ogni anno ha i campi richiesti', () => {
    for (const dati of Object.values(DATI_FISCALI)) {
      expect(dati.minimaleReddito).toBeGreaterThan(0)
      expect(dati.sogliaPrimaFascia).toBeGreaterThan(dati.minimaleReddito)
      expect(dati.aliquotaSeparata).toBeGreaterThan(0)
      expect(dati.aliquotaArtigiani).toBeGreaterThan(0)
      expect(dati.aliquotaCommercianti).toBeGreaterThan(0)
      expect(dati.contributoFisso.artigiani.ivsAnnuale).toBeGreaterThan(0)
      expect(dati.contributoFisso.commercianti.ivsAnnuale).toBeGreaterThan(0)
      expect(dati.scadenze.rateContributiFissi).toHaveLength(4)
    }
  })
})

describe('datiAnno', () => {
  it('restituisce i dati per un anno esistente', () => {
    const d = datiAnno(2024)
    expect(d.minimaleReddito).toBe(18415)
    expect(d.sogliaPrimaFascia).toBe(55008)
  })

  it('lancia per un anno non presente', () => {
    expect(() => datiAnno(1900)).toThrow()
  })
})

describe('aliquotaContributi', () => {
  it('separata 2024 → 26.07', () => expect(aliquotaContributi(2024, 'separata')).toBe(26.07))
  it('artigiani → 24', () => expect(aliquotaContributi(2024, 'artigiani')).toBe(24))
  it('commercianti → 24.48', () => expect(aliquotaContributi(2024, 'commercianti')).toBe(24.48))
})

describe('contributoFissoAnno', () => {
  it('artigiani 2024 ivs > 0', () => {
    expect(contributoFissoAnno(2024, 'artigiani').ivsAnnuale).toBeGreaterThan(0)
  })
  it('separata → ivs = 0', () => {
    expect(contributoFissoAnno(2024, 'separata').ivsAnnuale).toBe(0)
  })
})

describe('datiEnpapConFallback', () => {
  const ultimo = ANNI_DISPONIBILI[0]
  const primo = ANNI_DISPONIBILI[ANNI_DISPONIBILI.length - 1]

  it('annoEsiste distingue anni presenti e assenti', () => {
    expect(annoEsiste(ultimo)).toBe(true)
    expect(annoEsiste(ultimo + 1)).toBe(false)
  })

  it("anno oltre l'ultimo: non lancia e usa l'ultimo disponibile", () => {
    expect(annoDisponibilePiuVicino(ultimo + 1)).toBe(ultimo)
    expect(() => datiEnpapConFallback(ultimo + 1)).not.toThrow()
    expect(datiEnpapConFallback(ultimo + 1)).toEqual(datiAnno(ultimo).enpap)
  })

  it('anno precedente al primo: non lancia e usa il primo disponibile', () => {
    expect(annoDisponibilePiuVicino(primo - 1)).toBe(primo)
    expect(() => datiEnpapConFallback(primo - 1)).not.toThrow()
    expect(datiEnpapConFallback(primo - 1)).toEqual(datiAnno(primo).enpap)
  })
})

describe('aggiornatoIl', () => {
  it('è una data ISO valida e rifiuta formati o date inesistenti', () => {
    expect(DATA_AGGIORNAMENTO_DATI).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(validaDataIso('aggiornatoIl', '2026-12-01')).toBe('2026-12-01')
    expect(() => validaDataIso('aggiornatoIl', '01/12/2026')).toThrow(/aggiornatoIl/)
    expect(() => validaDataIso('aggiornatoIl', '2026-02-30')).toThrow(/aggiornatoIl/)
    expect(() => validaDataIso('aggiornatoIl', undefined)).toThrow(/aggiornatoIl/)
  })
})

describe('anni provvisori', () => {
  it('validaAnno conserva provvisorio booleano, accetta il campo assente e rifiuta altri tipi', () => {
    const base = datiAnno(2024)
    expect(validaAnno('2099', { ...base, provvisorio: true }).provvisorio).toBe(true)
    expect(validaAnno('2099', { ...base, provvisorio: false }).provvisorio).toBe(false)
    expect(validaAnno('2099', base).provvisorio).toBeUndefined()
    expect(() => validaAnno('2099', { ...base, provvisorio: 'si' })).toThrow(/provvisorio/)
  })

  it('annoProvvisorio non lancia: false per anni definitivi o assenti', () => {
    expect(annoProvvisorio(2024)).toBe(false)
    expect(() => annoProvvisorio(ANNI_DISPONIBILI[0] + 50)).not.toThrow()
    expect(annoProvvisorio(ANNI_DISPONIBILI[0] + 50)).toBe(false)
  })

  it('il database contiene il 2027 provvisorio con i valori stimati', () => {
    expect(annoProvvisorio(2027)).toBe(true)
    expect(datiAnno(2027).minimaleReddito).toBe(19071)
    expect(datiAnno(2027).scadenze.rateContributiFissi[0]).toBe('05-17')
  })
})
