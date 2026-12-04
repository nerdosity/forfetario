import type { FatturaImportata, Regime } from '@/domain/types'

/**
 * Regole pure per ricavare il fatturato dalle fatture elettroniche emesse
 * (FatturaPA). Nessun accesso a file o DOM: la lettura dei file sta in
 * data/importFatture e consegna qui i valori già estratti (FatturaGrezza).
 */

/** Riga di dettaglio (DettaglioLinee) già estratta dal file. */
export interface RigaGrezza {
  /** PrezzoTotale: gli sconti di riga sono già compresi. */
  prezzoTotale: number
  /** Natura (N1, N2.1, ...) se presente. */
  natura: string | null
}

/** Sconto o maggiorazione a livello di documento (ScontoMaggiorazione). */
export interface ScontoGrezzo {
  tipo: 'SC' | 'MG'
  importo: number | null
  percentuale: number | null
}

/** Dati di un corpo fattura (FatturaElettronicaBody) necessari al calcolo. */
export interface FatturaGrezza {
  tipoDocumento: string
  numero: string
  /** Data ISO "AAAA-MM-GG". */
  data: string
  importoTotaleDocumento: number | null
  righe: RigaGrezza[]
  sconti: ScontoGrezzo[]
  /** ImportoContributoCassa di ogni DatiCassaPrevidenziale (rivalsa). */
  contributiCassa: number[]
}

/** Tolleranza (in euro) oltre la quale il totale del documento va verificato. */
const TOLLERANZA_TOTALE = 0.01

const RE_DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/

/** Arrotonda al centesimo. */
export function arrotonda2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

const somma = (valori: number[]): number => valori.reduce((acc, v) => acc + v, 0)

/** Mese (1-12) di una data ISO, oppure null se la data non è valida. */
export function meseDaDataIso(data: string): number | null {
  const m = RE_DATA_ISO.exec(data)
  if (!m) return null
  const mese = Number(m[2])
  const giorno = Number(m[3])
  return mese >= 1 && mese <= 12 && giorno >= 1 && giorno <= 31 ? mese : null
}

/** Anno di una data ISO (l'anno della fattura, non quello di incasso). */
export function annoDaDataIso(data: string): number {
  return Number(data.slice(0, 4))
}

/** Chiave di deduplica: numero e data. */
export function chiaveFattura(f: Pick<FatturaImportata, 'numero' | 'data'>): string {
  return `${f.numero}|${f.data}`
}

/**
 * Applica le regole di calcolo a una fattura letta dal file. Restituisce null
 * se mancano numero o una data valida (la fattura non è utilizzabile).
 */
export function calcolaFattura(g: FatturaGrezza): FatturaImportata | null {
  const mese = meseDaDataIso(g.data)
  const numero = g.numero.trim()
  if (mese === null || numero === '') return null

  // Le spese anticipate in nome e per conto del cliente (Natura N1) non sono ricavo.
  const anticipi = arrotonda2(somma(g.righe.filter((r) => r.natura === 'N1').map((r) => r.prezzoTotale)))
  const ricavi = arrotonda2(
    somma(g.righe.filter((r) => r.natura !== 'N1').map((r) => r.prezzoTotale)) + somma(g.contributiCassa),
  )

  // Sconto positivo, maggiorazione negativa. Una percentuale senza importo si applica ai ricavi.
  const sconto = arrotonda2(
    somma(
      g.sconti.map((s) => {
        const valore = s.importo ?? (s.percentuale !== null ? (ricavi * s.percentuale) / 100 : 0)
        return s.tipo === 'SC' ? valore : -valore
      }),
    ),
  )

  const daVerificare =
    g.importoTotaleDocumento !== null &&
    Math.abs(g.importoTotaleDocumento - (ricavi + anticipi)) > TOLLERANZA_TOTALE + 1e-9

  return {
    numero,
    data: g.data,
    mese,
    notaDiCredito: g.tipoDocumento === 'TD04',
    ricavi,
    sconto,
    anticipi,
    ...(daVerificare ? { daVerificare: true } : {}),
  }
}

/** Importo netto che concorre al fatturato: ricavi meno sconto, negativo per le note di credito. */
export function importoNetto(f: FatturaImportata): number {
  const netto = arrotonda2(f.ricavi - f.sconto)
  return f.notaDiCredito ? -netto : netto
}

/** Esito dell'unione di fatture lette con quelle già presenti. */
export interface EsitoUnione {
  /** Elenco risultante, ordinato per data e numero. */
  fatture: FatturaImportata[]
  /** Fatture con chiave non ancora presente. */
  nuove: number
  /** Fatture già presenti (stessa chiave), aggiornate. */
  aggiornate: number
}

/**
 * Unisce le fatture lette a quelle esistenti. Stessa chiave (numero + data)
 * significa una sola fattura, anche all'interno dello stesso insieme letto
 * (ultima occorrenza vince): su una fattura già presente si aggiornano gli
 * importi ma si conserva il mese assegnato dall'utente.
 */
export function unisciFatture(
  esistenti: readonly FatturaImportata[] | undefined,
  lette: readonly FatturaImportata[],
): EsitoUnione {
  const mappa = new Map<string, FatturaImportata>()
  for (const f of esistenti ?? []) mappa.set(chiaveFattura(f), f)
  const viste = new Set<string>()
  let nuove = 0
  let aggiornate = 0
  for (const f of lette) {
    const chiave = chiaveFattura(f)
    const precedente = mappa.get(chiave)
    if (!viste.has(chiave)) {
      viste.add(chiave)
      if (precedente) aggiornate++
      else nuove++
    }
    mappa.set(chiave, precedente ? { ...f, mese: precedente.mese } : f)
  }
  const fatture = [...mappa.values()].sort(
    (a, b) => a.data.localeCompare(b.data) || a.numero.localeCompare(b.numero, 'it', { numeric: true }),
  )
  return { fatture, nuove, aggiornate }
}

/** Esito dell'integrazione di un import in tutti gli anni toccati. */
export interface EsitoIntegrazione {
  /** Nuovo elenco fatture per ogni anno toccato dall'import. */
  perAnno: Map<number, FatturaImportata[]>
  nuove: number
  aggiornate: number
}

/**
 * Integra le fatture lette nelle fatture già presenti, anno per anno (l'anno è
 * quello della data della fattura). `esistenti` restituisce le fatture di un anno.
 */
export function integraFatture(
  esistenti: (anno: number) => readonly FatturaImportata[] | undefined,
  lette: readonly FatturaImportata[],
): EsitoIntegrazione {
  const perAnno = new Map<number, FatturaImportata[]>()
  let nuove = 0
  let aggiornate = 0
  for (const [anno, dellAnno] of raggruppaPerAnno(lette)) {
    const esito = unisciFatture(esistenti(anno), dellAnno)
    perAnno.set(anno, esito.fatture)
    nuove += esito.nuove
    aggiornate += esito.aggiornate
  }
  return { perAnno, nuove, aggiornate }
}

/** Raggruppa le fatture per anno della loro data. */
export function raggruppaPerAnno(fatture: readonly FatturaImportata[]): Map<number, FatturaImportata[]> {
  const out = new Map<number, FatturaImportata[]>()
  for (const f of fatture) {
    const anno = annoDaDataIso(f.data)
    out.set(anno, [...(out.get(anno) ?? []), f])
  }
  return out
}

/** Cambia il mese di una fattura (1-12), identificata dalla chiave; il resto resta invariato. */
export function impostaMese(fatture: readonly FatturaImportata[], chiave: string, mese: number): FatturaImportata[] {
  if (!Number.isInteger(mese) || mese < 1 || mese > 12) return [...fatture]
  return fatture.map((f) => (chiaveFattura(f) === chiave ? { ...f, mese } : f))
}

/** Totale degli importi netti per mese: array di 12 valori (indice 0 = gennaio). */
export function totaliPerMese(fatture: readonly FatturaImportata[]): number[] {
  const mesi = Array<number>(12).fill(0)
  for (const f of fatture) mesi[f.mese - 1] += importoNetto(f)
  return mesi.map(arrotonda2)
}

/** Totale annuo degli importi netti. */
export function totaleAnno(fatture: readonly FatturaImportata[]): number {
  return arrotonda2(somma(fatture.map(importoNetto)))
}

/** Totale delle spese anticipate escluse dal fatturato. */
export function totaleAnticipi(fatture: readonly FatturaImportata[]): number {
  return arrotonda2(somma(fatture.map((f) => f.anticipi)))
}

/** Esito dell'attribuzione delle fatture ai periodi (regimi) di un anno. */
export type EsitoFatturatoPerPeriodo =
  | { ok: true; valori: number[] }
  | { ok: false; fuori: FatturaImportata[] }

const giornoDelAnno = (mese: number, giorno: number): number => mese * 100 + giorno

/**
 * Fatturato di ogni periodo (nello stesso ordine di `regimi`): somma degli
 * importi netti delle fatture la cui DATA cade nel periodo. Con un solo
 * periodo vanno tutte. Se una fattura non cade in alcun periodo l'attribuzione
 * non è applicabile: si restituiscono le fatture escluse. Una fattura in
 * periodi sovrapposti conta solo nel primo.
 */
export function fatturatoPerPeriodo(
  fatture: readonly FatturaImportata[],
  regimi: readonly Pick<Regime, 'meseInizio' | 'giornoInizio' | 'meseFine' | 'giornoFine'>[],
): EsitoFatturatoPerPeriodo {
  if (regimi.length === 0) return { ok: false, fuori: [...fatture] }
  if (regimi.length === 1) return { ok: true, valori: [totaleAnno(fatture)] }

  const assegnate: FatturaImportata[][] = regimi.map(() => [])
  const fuori: FatturaImportata[] = []
  for (const f of fatture) {
    const mese = Number(f.data.slice(5, 7))
    const giorno = Number(f.data.slice(8, 10))
    const k = giornoDelAnno(mese, giorno)
    const indice = regimi.findIndex(
      (r) => k >= giornoDelAnno(r.meseInizio, r.giornoInizio) && k <= giornoDelAnno(r.meseFine, r.giornoFine),
    )
    if (indice === -1) fuori.push(f)
    else assegnate[indice].push(f)
  }
  if (fuori.length > 0) return { ok: false, fuori }
  return { ok: true, valori: assegnate.map(totaleAnno) }
}

/**
 * Messaggio di esito dopo un import, es. "Importate 15 fatture nuove, 17 già
 * presenti aggiornate. File saltati: 0." Aggiunge il dettaglio per anno.
 */
export function messaggioImportFatture(
  esito: Pick<EsitoIntegrazione, 'nuove' | 'aggiornate'>,
  saltati: number,
  lette: readonly FatturaImportata[],
): string {
  const coda = `File saltati: ${saltati}.`
  const { nuove, aggiornate } = esito
  if (nuove + aggiornate === 0) return `Nessuna fattura importata. ${coda}`
  const parti: string[] = []
  if (nuove > 0) parti.push(nuove === 1 ? '1 fattura nuova' : `${nuove} fatture nuove`)
  if (aggiornate > 0) parti.push(aggiornate === 1 ? '1 già presente aggiornata' : `${aggiornate} già presenti aggiornate`)
  const verbo = nuove + aggiornate === 1 ? 'Importata' : 'Importate'
  const perAnno = [...raggruppaPerAnno(lette)].sort(([a], [b]) => a - b)
  const dettaglio =
    perAnno.length > 0 ? ` Per anno: ${perAnno.map(([anno, fs]) => `${fs.length} nel ${anno}`).join(', ')}.` : ''
  return `${verbo} ${parti.join(', ')}.${dettaglio} ${coda}`
}
