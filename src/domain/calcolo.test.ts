import { describe, it, expect } from 'vitest'
import { calcola } from './calcolo'
import { anniDisponibili } from '@/data/taxData'
import type { CalcoloInput, Regime } from './types'

const regimeSeparata: Regime = {
  id: 'a',
  tipo: 'separata',
  aliquota: 15,
  coefficiente: 67,
  meseInizio: 1, giornoInizio: 1,
  meseFine: 12, giornoFine: 31,
  fatturato: 36000,
  riduzioneContributi: 'nessuna',
}

const regimeArtigiani: Regime = {
  id: 'b',
  tipo: 'artigiani',
  aliquota: 15,
  coefficiente: 67,
  meseInizio: 3, giornoInizio: 1,
  meseFine: 12, giornoFine: 31,
  fatturato: 30000,
  riduzioneContributi: 'nessuna',
}

/** Costruisce un CalcoloInput per-anno dai parametri di test (anno 2024 di base). */
function mkInput(opt: {
  anno?: number
  regimiCorrente?: Regime[]
  regimiPrecedente?: Regime[]
  contributiVersatiDuranteAnno?: number | null
  contributiVersatiDuranteAnnoPrecedente?: number | null
  impostaAcconto1VersatoAnnoCorrente?: number | null
} = {}): CalcoloInput {
  const anno = opt.anno ?? 2024
  return {
    anno,
    anni: {
      [anno]: {
        regimi: opt.regimiCorrente ?? [regimeSeparata],
        modalitaContributi: 'totale',
        contributiVersatiTotale: opt.contributiVersatiDuranteAnno ?? null,
        contributiVersati: [],
        impostaSaldoVersato: null,
        impostaAcconto1Versato: opt.impostaAcconto1VersatoAnnoCorrente ?? null,
        impostaAcconto2Versato: null,
      },
      [anno - 1]: {
        regimi: opt.regimiPrecedente ?? [{ ...regimeSeparata, id: 'prev', fatturato: 30000 }],
        modalitaContributi: 'totale',
        contributiVersatiTotale: opt.contributiVersatiDuranteAnnoPrecedente ?? null,
        contributiVersati: [],
        impostaSaldoVersato: null,
        impostaAcconto1Versato: null,
        impostaAcconto2Versato: null,
      },
    },
    rateazioniImposta: {},
  }
}

const inputBase: CalcoloInput = mkInput()

describe('rate fisse — competenza temporale', () => {
  // Artigiano a regime tutto l'anno, sia nel corrente sia nel precedente
  const artInteroAnno: Regime = { ...regimeArtigiani, meseInizio: 1, giornoInizio: 1, riduzioneContributi: '35' }
  const input2025: CalcoloInput = mkInput({
    anno: 2025,
    regimiCorrente: [{ ...artInteroAnno, id: 'cur' }],
    regimiPrecedente: [{ ...artInteroAnno, id: 'prev' }],
  })

  it('4ª rata dell\'anno precedente usa le tariffe 2024, non 2025', () => {
    const r = calcola(input2025)
    // IVS 2024 = 4419.60, riduzione 35%, maternità 0.62/mese → rata trim (3 mesi)
    const attesa2024 = ((4419.6 / 12) * 0.65 + 0.62) * 3
    expect(r.datiAnnoPrecedente.rateFisse[3]).toBeCloseTo(attesa2024) // ≈ 720.05
  })

  it('le rate dell\'anno corrente usano le tariffe 2025', () => {
    const r = calcola(input2025)
    const attesa2025 = ((4453.2 / 12) * 0.65 + 0.62) * 3
    expect(r.rateFisse[0]).toBeCloseTo(attesa2025) // ≈ 725.50
  })

  it('la maternità NON è ridotta dallo sconto 35%', () => {
    const r = calcola(input2025)
    // Se la maternità fosse erroneamente ridotta, la rata sarebbe più bassa
    const conMatRidotta = ((4453.2 / 12 + 0.62) * 0.65) * 3
    expect(r.rateFisse[0]).toBeGreaterThan(conMatRidotta)
  })
})

describe('calcola — regime separata base', () => {
  it('totaleImposte > 0', () => {
    const r = calcola(inputBase)
    expect(r.totaleImposte).toBeGreaterThan(0)
  })

  it('imponibile lordo = fatturato × coeff', () => {
    const r = calcola(inputBase)
    expect(r.totaleImponibileLordo).toBeCloseTo(36000 * 0.67)
  })

  it('contributi separata = imponibile × aliquota G.S.', () => {
    const r = calcola(inputBase)
    const atteso = (36000 * 0.67) * 26.07 / 100
    expect(r.totaleContributiSeparata).toBeCloseTo(atteso)
  })

  it('saldoImposteDaVersare = totaleImposte (nessun acconto versato)', () => {
    const r = calcola(inputBase)
    expect(r.saldoImposteDaVersareAnnoCorrente).toBeCloseTo(r.totaleImposte)
  })

  it('creditoImposte = 0 senza acconti', () => {
    const r = calcola(inputBase)
    expect(r.creditoImposteAnnoCorrente).toBe(0)
  })
})

describe('calcola — deducibilità contributi versati', () => {
  it('contributi versati riducono imponibile netto', () => {
    const conDeducibilita = calcola(mkInput({ contributiVersatiDuranteAnno: 5000 }))
    const senza = calcola(inputBase)
    expect(conDeducibilita.imponibileNettoTotalePerImposte).toBeLessThan(senza.imponibileNettoTotalePerImposte)
  })

  it('contributi versati > imponibile → imposta = 0', () => {
    const r = calcola(mkInput({ contributiVersatiDuranteAnno: 999999 }))
    expect(r.totaleImposte).toBe(0)
  })
})

describe('calcola — credito imposte', () => {
  it('acconti > dovuto → credito', () => {
    const r = calcola(mkInput({ impostaAcconto1VersatoAnnoCorrente: 99999 }))
    expect(r.creditoImposteAnnoCorrente).toBeGreaterThan(0)
    expect(r.saldoImposteDaVersareAnnoCorrente).toBe(0)
  })
})

describe('calcola — artigiani con eccedenza', () => {
  it('contributi fissi > 0', () => {
    const r = calcola(mkInput({ regimiCorrente: [regimeArtigiani] }))
    expect(r.totaleContributiFissiArtComm).toBeGreaterThan(0)
  })

  it('eccedenza artigiani con fatturato alto', () => {
    const altoFatturato: Regime = { ...regimeArtigiani, fatturato: 80000 }
    const r = calcola(mkInput({ regimiCorrente: [altoFatturato] }))
    expect(r.totaleContributiEccedenzaArtComm).toBeGreaterThan(0)
  })

  it('riduzione 35% abbassa contributi fissi', () => {
    const pieno = calcola(mkInput({ regimiCorrente: [regimeArtigiani] }))
    const ridotto = calcola(mkInput({ regimiCorrente: [{ ...regimeArtigiani, riduzioneContributi: '35' }] }))
    expect(ridotto.totaleContributiFissiArtComm).toBeLessThan(pieno.totaleContributiFissiArtComm)
  })
})

describe('calcola — scadenze', () => {
  it('genera scadenze anno corrente e successivo', () => {
    const r = calcola(mkInput({ regimiPrecedente: [{ ...regimeSeparata, id: 'p', fatturato: 30000 }] }))
    expect(r.scadenzeAnnoCorrente.length).toBeGreaterThanOrEqual(0)
    expect(r.scadenzeAnnoSuccessivo.length).toBeGreaterThan(0)
  })

  it('tutte le scadenze anno corrente hanno annoScadenza uguale all\'anno', () => {
    const r = calcola(inputBase)
    r.scadenzeAnnoCorrente.forEach((s) => expect(s.annoScadenza).toBe(2024))
  })

  it('tutte le scadenze anno successivo hanno annoScadenza uguale all\'anno+1', () => {
    const r = calcola(inputBase)
    r.scadenzeAnnoSuccessivo.forEach((s) => expect(s.annoScadenza).toBe(2025))
  })
})

describe('calcola — anno precedente', () => {
  it('datiAnnoPrecedente.totaleImposte > 0 con fatturato', () => {
    const r = calcola(inputBase)
    expect(r.datiAnnoPrecedente.totaleImposte).toBeGreaterThan(0)
  })

  it('deducibilità anno precedente abbassa imposte precedenti', () => {
    const senza = calcola(inputBase)
    const con = calcola(mkInput({ contributiVersatiDuranteAnnoPrecedente: 5000 }))
    expect(con.datiAnnoPrecedente.totaleImposte).toBeLessThan(senza.datiAnnoPrecedente.totaleImposte)
  })
})

describe('calcola — acconti G.S. (regola ADE 80%, caso reale RPF 2023)', () => {
  // Dichiarazione reale, periodo d'imposta 2022: imponibile G.S. 19.901,
  // contributo dovuto (RR6) = 5.220, acconti 2023 dal software ADE =
  // 2.088,02 × 2 = 4.176 (= 80% del dovuto, due rate del 40%).
  const regimeGS: Regime = {
    ...regimeSeparata,
    meseInizio: 1, giornoInizio: 1,
    fatturato: 29703, // × 67% = 19.901 imponibile
  }
  const input2023: CalcoloInput = mkInput({
    anno: 2023,
    regimiCorrente: [{ ...regimeGS, id: 'gs23' }],
    regimiPrecedente: [{ ...regimeGS, id: 'gs22' }],
  })

  it('dovuto G.S. 2022 = 5.220 (aliquota 26,23%)', () => {
    const r = calcola(input2023)
    expect(r.datiAnnoPrecedente.totaleContributiSeparata).toBeCloseTo(5220.03, 1)
  })

  it('acconti G.S. dovuti 2023 = 80% del dovuto 2022 ≈ 4.176', () => {
    const r = calcola(input2023)
    expect(r.accontiGSVersatiPerAnnoRif).toBeCloseTo(4176.02, 1)
  })

  it('le scadenze acconto G.S. 2023 valgono 2.088 ciascuna (40% + 40%)', () => {
    const r = calcola(input2023)
    const acconti = r.scadenzeAnnoCorrente.filter(
      (s) => /Gestione separata/i.test(s.categoria ?? '') && /acconto/i.test(s.voce ?? ''),
    )
    expect(acconti).toHaveLength(2)
    const totale = acconti.reduce((s, a) => s + a.importo, 0)
    expect(totale).toBeCloseTo(4176.02, 1)
  })
})

describe('calcola — saldo contributi anno precedente nel calendario', () => {
  // Bug segnalato: nella dichiarazione gli acconti venivano scalati dal saldo, ma
  // nel calendario e negli F24 la riga "Saldo contributi G.S. N-1" mostrava il
  // dovuto pieno. Con i redditi di N-2 noti, il saldo di N-1 deve essere netto.
  const gs = (fatturato: number, id: string): Regime => ({
    ...regimeSeparata, id, meseInizio: 1, giornoInizio: 1, fatturato,
  })

  /** Tre anni consecutivi con gestione separata attiva tutto l'anno. */
  const inputTreAnni: CalcoloInput = {
    anno: 2025,
    anni: {
      2025: {
        regimi: [gs(36000, 'gs25')],
        modalitaContributi: 'totale', contributiVersatiTotale: null, contributiVersati: [],
        impostaSaldoVersato: null, impostaAcconto1Versato: null, impostaAcconto2Versato: null,
      },
      2024: {
        regimi: [gs(36000, 'gs24')],
        modalitaContributi: 'totale', contributiVersatiTotale: null, contributiVersati: [],
        impostaSaldoVersato: null, impostaAcconto1Versato: null, impostaAcconto2Versato: null,
      },
      2023: {
        regimi: [gs(30000, 'gs23')],
        modalitaContributi: 'totale', contributiVersatiTotale: null, contributiVersati: [],
        impostaSaldoVersato: null, impostaAcconto1Versato: null, impostaAcconto2Versato: null,
      },
    },
    rateazioniImposta: {},
  }

  const saldoGS2024 = (r: ReturnType<typeof calcola>) =>
    r.scadenzeAnnoCorrente.find((s) => s.chiaveRateazione === 'gs-saldo-2024')

  it('il saldo G.S. 2024 nel calendario 2025 è al netto degli acconti dovuti per il 2024', () => {
    const r = calcola(inputTreAnni)
    const dovuto2024 = r.datiAnnoPrecedente.totaleContributiSeparata
    // Acconti dovuti per il 2024 = 80% del dovuto 2023 (redditi 2023 con le
    // aliquote 2023, gestione attiva a dicembre 2024). Il dovuto 2023 si ricava
    // dal motore stesso selezionando l'anno 2024, così l'aliquota è quella giusta.
    const dovuto2023 = calcola({ ...inputTreAnni, anno: 2024 }).datiAnnoPrecedente.totaleContributiSeparata
    const attesa = dovuto2024 - 0.8 * dovuto2023

    const s = saldoGS2024(r)
    expect(s).toBeDefined()
    expect(s!.importo).toBeCloseTo(attesa, 2)
    // ...e NON il dovuto pieno (era questo il bug).
    expect(s!.importo).toBeLessThan(dovuto2024 - 1)
  })

  it('le componenti del saldo 2024 mostrano dovuto e acconti', () => {
    const s = saldoGS2024(calcola(inputTreAnni))!
    expect(s.componenti).toHaveLength(2)
    expect(s.componenti[0].tipo).toBe('Totale dovuto 2024')
    expect(s.componenti[1].tipo).toBe('Acconti già versati nell\'anno')
    expect(s.componenti[1].importo).toBeLessThan(0)
    // La somma delle componenti ricostruisce l'importo della scadenza.
    expect(s.componenti.reduce((t, c) => t + c.importo, 0)).toBeCloseTo(s.importo, 2)
  })

  it('senza dati dell\'anno N-2 il saldo N-1 resta il dovuto pieno (nessun acconto noto)', () => {
    const r = calcola(mkInput({ anno: 2025 }))
    const s = saldoGS2024(r)
    expect(s).toBeDefined()
    expect(s!.importo).toBeCloseTo(r.datiAnnoPrecedente.totaleContributiSeparata, 2)
  })
})

describe('calcola — nuovo utente (stato vuoto, nessun dato)', () => {
  // Un utente che apre l'app per la prima volta ha la mappa anni vuota.
  const vuoto = (anno: number): CalcoloInput => ({ anno, anni: {}, rateazioniImposta: {} })

  it('non lancia con anni: {} su ogni anno disponibile (incluso il più recente → annoSucc fuori dal DB)', () => {
    for (const anno of anniDisponibili()) {
      expect(() => calcola(vuoto(anno))).not.toThrow()
    }
  })

  it('stato vuoto produce tutti zero, senza scadenze obbligatorie', () => {
    const r = calcola(vuoto(anniDisponibili()[0]))
    expect(r.totaleImponibileLordo).toBe(0)
    expect(r.totaleContributiINPS).toBe(0)
    expect(r.totaleImposte).toBe(0)
    expect(r.saldoImposteDaVersareAnnoCorrente).toBe(0)
    expect(r.saldoContributiGSAnnoCorrente).toBe(0)
    expect(r.saldoContributiEccArtCommAnnoCorrente).toBe(0)
    // nessuna scadenza con importo > 0
    const conImporto = [...r.scadenzeAnnoCorrente, ...r.scadenzeAnnoSuccessivo].filter((s) => s.importo > 0.005)
    expect(conImporto).toHaveLength(0)
  })

  it('anno più recente: annoSucc non in DB non blocca (usa proiezione/fallback)', () => {
    const annoRecente = anniDisponibili()[0] // il più recente
    expect(() => calcola(vuoto(annoRecente))).not.toThrow()
    // con un regime artigiani attivo, gli acconti dell'anno+1 si proiettano senza lanciare
    const conRegime = calcola({
      anno: annoRecente,
      anni: {
        [annoRecente]: {
          regimi: [{ ...regimeArtigiani, meseInizio: 1, giornoInizio: 1, fatturato: 60000 }],
          modalitaContributi: 'totale', contributiVersatiTotale: null, contributiVersati: [],
          impostaSaldoVersato: null, impostaAcconto1Versato: null, impostaAcconto2Versato: null,
        },
      },
      rateazioniImposta: {},
    })
    expect(conRegime.scadenzeAnnoSuccessivo.length).toBeGreaterThan(0)
  })
})

describe('coerenza calendario/dichiarazione senza dati storici', () => {
  // Scenario reale segnalato: compilato SOLO il 2025 (gestione separata), con gli
  // acconti pagati inseriti nella scheda 2025. Senza il 2024 la base degli acconti
  // DOVUTI non è calcolabile: il saldo si netta con gli acconti VERSATI, così
  // calendario/F24 e sezione dichiarazione mostrano lo stesso importo.
  const input2025: CalcoloInput = {
    anno: 2025,
    anni: {
      2025: {
        regimi: [{ ...regimeSeparata, fatturato: 36000 }],
        modalitaContributi: 'dettaglio',
        contributiVersatiTotale: null,
        contributiVersati: [
          { id: 'a', tipo: 'gs-acconto-1', descrizione: '', importo: 1500 },
          { id: 'b', tipo: 'gs-acconto-2', descrizione: '', importo: 1500 },
        ],
        impostaSaldoVersato: null,
        impostaAcconto1Versato: null,
        impostaAcconto2Versato: null,
      },
    },
    rateazioniImposta: {},
  }

  it('il saldo G.S. di calendario coincide con dovuto − acconti versati', () => {
    const r = calcola(input2025)
    const saldo = r.scadenzeAnnoSuccessivo.find(
      (s) => s.chiaveRateazione === 'gs-saldo-2025',
    )
    expect(saldo).toBeDefined()
    // La dichiarazione (quadro RR) netta gli acconti realmente versati: 3000.
    const attesoDichiarazione = r.totaleContributiSeparata - 3000
    expect(saldo!.importo).toBeCloseTo(attesoDichiarazione, 2)
    expect(saldo!.nota).toBeDefined()
  })

  it('con i dati 2024 presenti il fallback non scatta e la nota non compare', () => {
    const conStorico: CalcoloInput = {
      ...input2025,
      anni: {
        ...input2025.anni,
        2024: {
          regimi: [{ ...regimeSeparata, id: 'p', fatturato: 36000 }],
          modalitaContributi: 'totale',
          contributiVersatiTotale: null,
          contributiVersati: [],
          impostaSaldoVersato: null,
          impostaAcconto1Versato: null,
          impostaAcconto2Versato: null,
        },
      },
    }
    const r = calcola(conStorico)
    const saldo = r.scadenzeAnnoSuccessivo.find(
      (s) => s.chiaveRateazione === 'gs-saldo-2025',
    )
    // Acconti DOVUTI calcolabili (80% del dovuto 2024): regola ordinaria.
    expect(r.accontiGSVersatiPerAnnoRif).toBeGreaterThan(0)
    if (saldo) expect(saldo.nota).toBeUndefined()
  })
})

describe('scenario tester: versamenti solo nella scheda 2024, anno rif. 2025', () => {
  // Segnalazione reale (gestione separata): l'utente compila SOLO il 2024 con il
  // saldo G.S. 2023 e i due acconti G.S. 2024 (totale acconti 762,63 €), e non
  // inserisce nulla nel 2025. Senza i dati 2023 gli acconti DOVUTI per il 2024
  // non sono calcolabili → il saldo 2024 si netta con gli acconti VERSATI nel 2024.
  const conVersamenti2024 = (fatturato: number): CalcoloInput => ({
    anno: 2025,
    anni: {
      2024: {
        regimi: [{ ...regimeSeparata, id: 'p24', fatturato }],
        modalitaContributi: 'dettaglio',
        contributiVersatiTotale: null,
        contributiVersati: [
          { id: 's', tipo: 'gs-saldo', descrizione: 'saldo G.S. 2023', importo: 500 },
          { id: 'a1', tipo: 'gs-acconto-1', descrizione: '', importo: 381.31 },
          { id: 'a2', tipo: 'gs-acconto-2', descrizione: '', importo: 381.32 },
        ],
        impostaSaldoVersato: null,
        impostaAcconto1Versato: null,
        impostaAcconto2Versato: null,
      },
      2025: {
        regimi: [{ ...regimeSeparata, id: 'p25', fatturato }],
        modalitaContributi: 'dettaglio',
        contributiVersatiTotale: null,
        contributiVersati: [],
        impostaSaldoVersato: null,
        impostaAcconto1Versato: null,
        impostaAcconto2Versato: null,
      },
    },
    rateazioniImposta: {},
  })

  const saldoGs2024 = (r: ReturnType<typeof calcola>) =>
    r.scadenzeAnnoCorrente.find((s) => s.chiaveRateazione === 'gs-saldo-2024')

  it('il saldo G.S. 2024 è netto degli acconti versati nel 2024, con la componente negativa', () => {
    const r = calcola(conVersamenti2024(36000))
    const saldo = saldoGs2024(r)
    expect(saldo).toBeDefined()

    const dovuto = r.datiAnnoPrecedente.totaleContributiSeparata
    expect(saldo!.importo).toBeCloseTo(dovuto - 762.63, 2)

    // Breakdown: dovuto pieno + acconti versati con importo NEGATIVO (detrazione).
    const acconti = saldo!.componenti.find((c) => /Acconti già versati/.test(c.tipo))
    expect(acconti).toBeDefined()
    expect(acconti!.importo).toBeCloseTo(-762.63, 2)
    expect(saldo!.componenti.find((c) => /Totale dovuto 2024/.test(c.tipo))!.importo).toBeCloseTo(dovuto, 2)
    // Fallback dichiarato: senza i dati 2023 la base INPS non è calcolabile.
    expect(saldo!.nota).toBeDefined()
  })

  it('se gli acconti versati coprono il dovuto il saldo non viene emesso (niente F24)', () => {
    // Fatturato basso: dovuto G.S. 2024 < 762,63 € → netto ≤ 0.
    const r = calcola(conVersamenti2024(3000))
    expect(r.datiAnnoPrecedente.totaleContributiSeparata).toBeLessThan(762.63)
    expect(saldoGs2024(r)).toBeUndefined()
  })
})

describe('SaldiCrediti legge lo stesso saldo del calendario', () => {
  // Regressione: con il fallback attivo la sezione "Saldi e crediti" mostrava il
  // dovuto PIENO (acconti dovuti = 0) mentre calendario e F24 esponevano il netto.
  // La sezione ora legge la scadenza di saldo, unica fonte del netting.
  const soloAcconti2025: CalcoloInput = {
    anno: 2025,
    anni: {
      2025: {
        regimi: [{ ...regimeSeparata, fatturato: 36000 }],
        modalitaContributi: 'dettaglio',
        contributiVersatiTotale: null,
        contributiVersati: [
          { id: 'a1', tipo: 'gs-acconto-1', descrizione: '', importo: 381.31 },
          { id: 'a2', tipo: 'gs-acconto-2', descrizione: '', importo: 381.32 },
        ],
        impostaSaldoVersato: null,
        impostaAcconto1Versato: null,
        impostaAcconto2Versato: null,
      },
    },
    rateazioniImposta: {},
  }

  it('la scadenza di saldo competenza 2025 è netta e resta l\'unica fonte', () => {
    const r = calcola(soloAcconti2025)
    const saldo = r.scadenzeAnnoSuccessivo.find(
      (s) => /Gestione separata/i.test(s.categoria ?? '') && s.voce === 'Saldo · competenza 2025',
    )
    expect(saldo).toBeDefined()
    // Netto = dovuto - acconti versati; il campo grezzo resta il dovuto pieno.
    expect(saldo!.importo).toBeCloseTo(r.totaleContributiSeparata - 762.63, 2)
    expect(r.saldoContributiGSAnnoCorrente).toBeCloseTo(r.totaleContributiSeparata, 2)
    // È proprio questa la divergenza che la UI deve evitare: 762,63 €.
    expect(r.saldoContributiGSAnnoCorrente - saldo!.importo).toBeCloseTo(762.63, 2)
    expect(saldo!.nota).toBeDefined()
  })
})

describe('saldi contributi anno precedente esposti per la UI', () => {
  it('saldo G.S. N-1 = dovuto N-1 meno acconti dovuti N-1, non il dovuto pieno', () => {
    const r = calcola(mkInput({
      anno: 2024,
      regimiCorrente: [regimeSeparata],
      regimiPrecedente: [{ ...regimeSeparata, id: 'p' }],
    }))
    expect(r.saldoContributiGSPrecedente).toBeLessThanOrEqual(r.datiAnnoPrecedente.totaleContributiSeparata)
    expect(r.saldoContributiGSPrecedente).toBeGreaterThanOrEqual(0)
    expect(r.saldoContributiEccArtCommPrecedente).toBe(0)
  })
})

describe('calcola — ENPAP', () => {
  const enpap: Regime = {
    id: 'e',
    tipo: 'enpap',
    aliquota: 5,
    coefficiente: 78,
    meseInizio: 10, giornoInizio: 1,
    meseFine: 12, giornoFine: 31,
    fatturato: 2000,
    riduzioneContributi: 'nessuna',
    aliquotaSoggettivoEnpap: 10,
    riduzioneMinimoEnpap: 'nessuna',
  }

  it('minimo soggettivo dovuto per intero su anno parziale; integrativo al minimo e maternità fissa', () => {
    const r = calcola(mkInput({ anno: 2026, regimiCorrente: [enpap], regimiPrecedente: [] }))
    expect(r.totaleContributiEnpapSoggettivo).toBe(856)
    expect(r.totaleContributiEnpapIntegrativo).toBe(66)
    expect(r.totaleContributiEnpapMaternita).toBe(130)
    expect(r.totaleContributiINPS).toBe(856 + 130)
  })

  it('riduzione a un terzo del minimo', () => {
    const r = calcola(mkInput({
      anno: 2026,
      regimiCorrente: [{ ...enpap, riduzioneMinimoEnpap: 'terzo' }],
      regimiPrecedente: [],
    }))
    expect(r.totaleContributiEnpapSoggettivo).toBe(286)
  })

  it('acconto zero al primo anno, 70% dell\'anno precedente altrimenti', () => {
    const primo = calcola(mkInput({ anno: 2026, regimiCorrente: [enpap], regimiPrecedente: [] }))
    expect(primo.accontoEnpapDovutoPerAnnoRif).toBe(0)
    expect(primo.saldoEnpapAnnoCorrente).toBe(856 + 66)

    const secondo = calcola(mkInput({ anno: 2026, regimiCorrente: [enpap], regimiPrecedente: [{ ...enpap, id: 'p' }] }))
    expect(secondo.accontoEnpapDovutoPerAnnoRif).toBeCloseTo(0.7 * (856 + 66), 6)
    expect(secondo.saldoEnpapAnnoCorrente).toBeCloseTo(856 + 66 - 0.7 * (856 + 66), 6)
  })
})

describe('calcola — spettacolo FPLS', () => {
  const spettacolo = (fatturato: number): Regime => ({
    id: 's',
    tipo: 'spettacolo',
    aliquota: 5,
    coefficiente: 78,
    meseInizio: 7, giornoInizio: 1,
    meseFine: 12, giornoFine: 31,
    fatturato,
    riduzioneContributi: 'nessuna',
  })
  const run = (fatturato: number) =>
    calcola(mkInput({ anno: 2026, regimiCorrente: [spettacolo(fatturato)], regimiPrecedente: [] }))

  it('sotto soglia: solo quota lavoratore, senza proporzione ai giorni, senza acconti né saldi', () => {
    const r = run(20000)
    expect(r.totaleContributiSpettacoloTrattenute).toBeCloseTo(20000 * 0.0919, 6)
    expect(r.totaleContributiINPS).toBeCloseTo(20000 * 0.0919, 6)
    expect(r.rateFisse).toEqual([0, 0, 0, 0])
    expect(r.saldoEnpapAnnoCorrente).toBe(0)
  })

  it('sopra soglia: aliquota aggiuntiva 1% sulla parte eccedente', () => {
    const r = run(60000)
    expect(r.totaleContributiSpettacoloTrattenute).toBeCloseTo(60000 * 0.0919 + (60000 - 56224) * 0.01, 6)
  })

  it('sopra massimale: compensi eccedenti ignorati', () => {
    const r = run(200000)
    expect(r.totaleContributiSpettacoloTrattenute).toBeCloseTo(122295 * 0.0919 + (122295 - 56224) * 0.01, 6)
  })

  it('più periodi spettacolo: soglia aggiuntiva applicata al fatturato aggregato', () => {
    const r = calcola(mkInput({
      anno: 2026,
      regimiCorrente: [{ ...spettacolo(40000), id: 'a' }, { ...spettacolo(20000), id: 'b' }],
      regimiPrecedente: [],
    }))
    expect(r.totaleContributiSpettacoloTrattenute).toBeCloseTo(run(60000).totaleContributiSpettacoloTrattenute, 6)
  })
})

describe('calcola — acconti imposta rateizzati e crediti contributi', () => {
  const regimeBase = (fatturato: number): Regime => ({ ...regimeSeparata, coefficiente: 78, fatturato })
  // Contributi versati nell'anno che portano l'imposta di un anno a `imposta` (aliquota 15%, imponibile 31.200).
  const dedPerImposta = (imposta: number) => 31200 - imposta / 0.15
  const anno = (imposta: number, extra: Partial<CalcoloInput['anni'][number]> = {}): CalcoloInput['anni'][number] => ({
    regimi: [regimeBase(40000)],
    modalitaContributi: 'totale',
    contributiVersatiTotale: dedPerImposta(imposta),
    contributiVersati: [],
    impostaSaldoVersato: null,
    impostaAcconto1Versato: null,
    impostaAcconto2Versato: null,
    ...extra,
  })
  const rate = [407.59, 407.57, 409.65, 410.99, 412.34] // 1° acconto 2.029,75 in 5 rate da luglio
  const rateazioni = { 'acconto1-2026': { inizio: 'luglio' as const, numeroRate: 5 }, 'acconto1-2025': { inizio: 'luglio' as const, numeroRate: 5 } }

  it('1° acconto rateizzato: conta la quota capitale, non interessi e maggiorazione', () => {
    const r = calcola({
      anno: 2026,
      anni: {
        2026: anno(3744.52, { impostaAcconto1VersatoRate: rate, impostaAcconto2Versato: 2029.75 }),
        2025: anno(4059.5),
      },
      rateazioniImposta: rateazioni,
    })
    expect(r.totaleImposte).toBeCloseTo(3744.52, 2)
    expect(r.accontiImposteEffettivamenteVersatiPerAnnoCorrente).toBeCloseTo(4059.5, 2)
    expect(r.saldoImposteDaVersareAnnoCorrente).toBe(0)
    expect(r.creditoImposteAnnoCorrente).toBeCloseTo(314.98, 2)
  })

  it('anno precedente: acconti rateizzati nettati dal saldo della competenza precedente', () => {
    const r = calcola({
      anno: 2026,
      anni: {
        2026: anno(3744.52),
        2025: anno(4059.5, { impostaAcconto1VersatoRate: rate, impostaAcconto2Versato: 2029.75 }),
        2024: anno(4059.5),
      },
      rateazioniImposta: rateazioni,
    })
    const saldo2025 = r.scadenzeAnnoCorrente.filter((s) => s.voce?.startsWith('Saldo · competenza 2025') && s.categoria === 'Imposta sostitutiva')
    expect(saldo2025).toHaveLength(0)
  })

  it('acconti contributi dovuti oltre il dovuto: credito esposto e saldo a zero', () => {
    const r = calcola({
      anno: 2026,
      anni: { 2026: anno(0, { regimi: [regimeBase(20000)] }), 2025: anno(0) },
      rateazioniImposta: {},
    })
    const attesoCredito = 0.8 * r.datiAnnoPrecedente.totaleContributiSeparata - r.totaleContributiSeparata
    expect(attesoCredito).toBeGreaterThan(0)
    expect(r.saldoContributiGSAnnoCorrente).toBe(0)
    expect(r.creditoContributiGSAnnoCorrente).toBeCloseTo(attesoCredito, 6)
    expect(r.creditoContributiEccArtCommAnnoCorrente).toBe(0)
  })
})
