import rawData from './taxData.json'
import type { TipoRegime } from '@/domain/types'

/** Importo fisso annuo IVS + quota maternità mensile per artigiani/commercianti. */
export interface ContributoFisso {
  ivsAnnuale: number
  maternitaMensile: number
}

/** Date obbligatorie delle scadenze, in formato "MM-GG". */
export interface ScadenzeAnno {
  /** 4 rate trimestrali dei contributi fissi (l'ultima cade l'anno successivo). */
  rateContributiFissi: [string, string, string, string]
  /** Data del saldo imposte (di norma 30 giugno). */
  saldoImposte: string
  /** Data del 1° acconto imposte (spesso coincide col saldo, ma non sempre). */
  primoAccontoImposte: string
  /** Data del 2° acconto imposte (di norma novembre). */
  secondoAccontoImposte: string
  /** Data del saldo contributi INPS (GS ed eccedenza). Di norma coincide col primoAccontoContributi. */
  saldoContributi: string
  /** Data del 1° acconto contributi INPS (può differire da quella delle imposte). */
  primoAccontoContributi: string
  /** Data del 2° acconto contributi INPS (può differire da quella delle imposte). */
  secondoAccontoContributi: string
}

/**
 * Costanti ENPAP (psicologi) di un anno. Campo opzionale: gli anni senza nodo
 * `enpap` restano validi. Nota 2026: la maternità (130) non è ancora stata
 * deliberata per il 2026 ed è copiata dal 2025; da aggiornare alla delibera.
 */
export interface DatiEnpap {
  aliquotaSoggettivoMin: number
  aliquotaSoggettivoMax: number
  passoAliquota: number
  minimoSoggettivo: number
  minimoMeta: number
  minimoTerzo: number
  minimoQuinto: number
  sogliaRedditoQuinto: number
  aliquotaIntegrativo: number
  minimoIntegrativo: number
  sogliaMinimoIntegrativo: number
  maternita: number
  /** Percentuale di (soggettivo + integrativo) dell'anno precedente dovuta in acconto. */
  percentualeAcconto: number
  /** Massimale di reddito per il soggettivo (L. 335/95). */
  massimale: number
  scadenzaAcconto: string
  scadenzaSaldo: string
}

/**
 * Costanti FPLS (Fondo pensioni lavoratori dello spettacolo, ex ENPALS) di un
 * anno. Campo opzionale: gli anni senza nodo `spettacolo` restano validi.
 * Fonti: 2026 circolare INPS 6/2026. Attenzione 2025: la soglia della
 * aliquota aggiuntiva (55448) NON è stata verificata su una circolare INPS.
 */
export interface DatiSpettacolo {
  /** Quota a carico del lavoratore (%), trattenuta dal committente in fattura. */
  quotaLavoratore: number
  /** Aliquota aggiuntiva (%) sulla parte di compenso oltre la soglia. */
  aliquotaAggiuntiva: number
  /** Soglia annua oltre la quale scatta l'aliquota aggiuntiva. */
  sogliaAggiuntiva: number
  /** Massimale annuo di compenso soggetto a contribuzione. */
  massimale: number
}

/** Costanti fiscali validate per un singolo anno. */
export interface DatiAnno {
  minimaleReddito: number
  sogliaPrimaFascia: number
  aliquotaSeparata: number
  aliquotaArtigiani: number
  aliquotaCommercianti: number
  contributoFisso: {
    artigiani: ContributoFisso
    commercianti: ContributoFisso
  }
  scadenze: ScadenzeAnno
  enpap?: DatiEnpap
  spettacolo?: DatiSpettacolo
  /** True se i valori sono stime in attesa di quelli ufficiali. Assente = definitivi. */
  provvisorio?: boolean
}

// ---------------------------------------------------------------------------
// Validazione: il JSON è dati grezzi (anche modificabili a mano per nuovi anni),
// quindi va validato prima dell'uso. In caso di nodo malformato si lancia un
// errore esplicito così l'anno difettoso è subito individuabile.
// ---------------------------------------------------------------------------

class TaxDataError extends Error {
  constructor(anno: string, campo: string, dettaglio: string) {
    super(`Dati fiscali ${anno} non validi — campo "${campo}": ${dettaglio}`)
    this.name = 'TaxDataError'
  }
}

const REGEX_MESE_GIORNO = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

function numeroPositivo(anno: string, campo: string, v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
    throw new TaxDataError(anno, campo, `atteso numero ≥ 0, ricevuto ${JSON.stringify(v)}`)
  }
  return v
}

function dataValida(anno: string, campo: string, v: unknown): string {
  if (typeof v !== 'string' || !REGEX_MESE_GIORNO.test(v)) {
    throw new TaxDataError(anno, campo, `attesa data "MM-GG", ricevuto ${JSON.stringify(v)}`)
  }
  return v
}

function contributoFisso(anno: string, campo: string, v: unknown): ContributoFisso {
  if (typeof v !== 'object' || v === null) {
    throw new TaxDataError(anno, campo, 'atteso oggetto { ivsAnnuale, maternitaMensile }')
  }
  const o = v as Record<string, unknown>
  return {
    ivsAnnuale: numeroPositivo(anno, `${campo}.ivsAnnuale`, o.ivsAnnuale),
    maternitaMensile: numeroPositivo(anno, `${campo}.maternitaMensile`, o.maternitaMensile),
  }
}

function validaEnpap(anno: string, v: unknown): DatiEnpap {
  if (typeof v !== 'object' || v === null) {
    throw new TaxDataError(anno, 'enpap', 'atteso oggetto')
  }
  const o = v as Record<string, unknown>
  const n = (k: string) => numeroPositivo(anno, `enpap.${k}`, o[k])
  const d: DatiEnpap = {
    aliquotaSoggettivoMin: n('aliquotaSoggettivoMin'),
    aliquotaSoggettivoMax: n('aliquotaSoggettivoMax'),
    passoAliquota: n('passoAliquota'),
    minimoSoggettivo: n('minimoSoggettivo'),
    minimoMeta: n('minimoMeta'),
    minimoTerzo: n('minimoTerzo'),
    minimoQuinto: n('minimoQuinto'),
    sogliaRedditoQuinto: n('sogliaRedditoQuinto'),
    aliquotaIntegrativo: n('aliquotaIntegrativo'),
    minimoIntegrativo: n('minimoIntegrativo'),
    sogliaMinimoIntegrativo: n('sogliaMinimoIntegrativo'),
    maternita: n('maternita'),
    percentualeAcconto: n('percentualeAcconto'),
    massimale: n('massimale'),
    scadenzaAcconto: dataValida(anno, 'enpap.scadenzaAcconto', o.scadenzaAcconto),
    scadenzaSaldo: dataValida(anno, 'enpap.scadenzaSaldo', o.scadenzaSaldo),
  }
  if (d.passoAliquota <= 0) {
    throw new TaxDataError(anno, 'enpap.passoAliquota', 'atteso numero > 0')
  }
  if (d.aliquotaSoggettivoMin > d.aliquotaSoggettivoMax) {
    throw new TaxDataError(anno, 'enpap.aliquotaSoggettivoMin', 'maggiore di aliquotaSoggettivoMax')
  }
  if (d.percentualeAcconto > 100) {
    throw new TaxDataError(anno, 'enpap.percentualeAcconto', 'atteso valore tra 0 e 100')
  }
  return d
}

function validaSpettacolo(anno: string, v: unknown): DatiSpettacolo {
  if (typeof v !== 'object' || v === null) {
    throw new TaxDataError(anno, 'spettacolo', 'atteso oggetto')
  }
  const o = v as Record<string, unknown>
  const n = (k: string) => numeroPositivo(anno, `spettacolo.${k}`, o[k])
  const d: DatiSpettacolo = {
    quotaLavoratore: n('quotaLavoratore'),
    aliquotaAggiuntiva: n('aliquotaAggiuntiva'),
    sogliaAggiuntiva: n('sogliaAggiuntiva'),
    massimale: n('massimale'),
  }
  if (d.sogliaAggiuntiva > d.massimale) {
    throw new TaxDataError(anno, 'spettacolo.sogliaAggiuntiva', 'maggiore del massimale')
  }
  return d
}

export function validaAnno(anno: string, v: unknown): DatiAnno {
  if (typeof v !== 'object' || v === null) {
    throw new TaxDataError(anno, '(root)', 'atteso oggetto')
  }
  const o = v as Record<string, unknown>
  const scad = (o.scadenze ?? {}) as Record<string, unknown>
  const rate = scad.rateContributiFissi

  if (!Array.isArray(rate) || rate.length !== 4) {
    throw new TaxDataError(anno, 'scadenze.rateContributiFissi', 'attese esattamente 4 date')
  }

  if (o.provvisorio !== undefined && typeof o.provvisorio !== 'boolean') {
    throw new TaxDataError(anno, 'provvisorio', `atteso booleano, ricevuto ${JSON.stringify(o.provvisorio)}`)
  }

  return {
    ...(o.provvisorio !== undefined ? { provvisorio: o.provvisorio } : {}),
    ...(o.enpap !== undefined ? { enpap: validaEnpap(anno, o.enpap) } : {}),
    ...(o.spettacolo !== undefined ? { spettacolo: validaSpettacolo(anno, o.spettacolo) } : {}),
    minimaleReddito: numeroPositivo(anno, 'minimaleReddito', o.minimaleReddito),
    sogliaPrimaFascia: numeroPositivo(anno, 'sogliaPrimaFascia', o.sogliaPrimaFascia),
    aliquotaSeparata: numeroPositivo(anno, 'aliquotaSeparata', o.aliquotaSeparata),
    aliquotaArtigiani: numeroPositivo(anno, 'aliquotaArtigiani', o.aliquotaArtigiani),
    aliquotaCommercianti: numeroPositivo(anno, 'aliquotaCommercianti', o.aliquotaCommercianti),
    contributoFisso: {
      artigiani: contributoFisso(anno, 'contributoFisso.artigiani', (o.contributoFisso as Record<string, unknown>)?.artigiani),
      commercianti: contributoFisso(anno, 'contributoFisso.commercianti', (o.contributoFisso as Record<string, unknown>)?.commercianti),
    },
    scadenze: {
      rateContributiFissi: rate.map((d, i) =>
        dataValida(anno, `scadenze.rateContributiFissi[${i}]`, d),
      ) as [string, string, string, string],
      // Retrocompatibilità: il vecchio campo unico `saldoAccontoImposte` vale per
      // entrambe le date se i nuovi campi separati non sono presenti.
      saldoImposte: dataValida(
        anno, 'scadenze.saldoImposte',
        scad.saldoImposte ?? scad.saldoAccontoImposte,
      ),
      primoAccontoImposte: dataValida(
        anno, 'scadenze.primoAccontoImposte',
        scad.primoAccontoImposte ?? scad.saldoAccontoImposte,
      ),
      secondoAccontoImposte: dataValida(anno, 'scadenze.secondoAccontoImposte', scad.secondoAccontoImposte),
      // Saldo e acconti contributi: se non specificati, ereditano le date degli acconti imposte.
      saldoContributi: dataValida(
        anno, 'scadenze.saldoContributi',
        scad.saldoContributi ?? scad.primoAccontoContributi ?? scad.primoAccontoImposte ?? scad.saldoAccontoImposte,
      ),
      primoAccontoContributi: dataValida(
        anno, 'scadenze.primoAccontoContributi',
        scad.primoAccontoContributi ?? scad.primoAccontoImposte ?? scad.saldoAccontoImposte,
      ),
      secondoAccontoContributi: dataValida(
        anno, 'scadenze.secondoAccontoContributi',
        scad.secondoAccontoContributi ?? scad.secondoAccontoImposte,
      ),
    },
  }
}

const REGEX_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/

/** Valida una data ISO "AAAA-MM-GG" (esistente nel calendario). Lancia TaxDataError altrimenti. */
export function validaDataIso(campo: string, v: unknown): string {
  if (typeof v === 'string' && REGEX_DATA_ISO.test(v)) {
    const d = new Date(`${v}T00:00:00Z`)
    if (!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v) return v
  }
  throw new TaxDataError('(root)', campo, `attesa data ISO "AAAA-MM-GG", ricevuto ${JSON.stringify(v)}`)
}

const anniRaw = (rawData as { anni?: Record<string, unknown> }).anni ?? {}

/** Data (ISO "AAAA-MM-GG") dell'ultimo aggiornamento dei dati fiscali. Validata al caricamento. */
export const DATA_AGGIORNAMENTO_DATI: string = validaDataIso(
  'aggiornatoIl',
  (rawData as { aggiornatoIl?: unknown }).aggiornatoIl,
)

/** Mappa anno → costanti validate. Costruita (e validata) una sola volta. */
export const DATI_FISCALI: Record<number, DatiAnno> = Object.fromEntries(
  Object.entries(anniRaw).map(([anno, dati]) => [Number(anno), validaAnno(anno, dati)]),
)

/** Anni built-in ordinati decrescenti (snapshot statico — non include anni personalizzati). */
export const ANNI_DISPONIBILI: number[] = Object.keys(DATI_FISCALI)
  .map(Number)
  .sort((a, b) => b - a)

// ---------------------------------------------------------------------------
// Anni personalizzati: configurati a runtime tramite UI, non nel JSON
// ---------------------------------------------------------------------------

const anniEsterni: Partial<Record<number, DatiAnno>> = {}

/** Aggiunge o sovrascrive un anno configurato dall'utente. */
export function registraAnnoEsterno(anno: number, dati: DatiAnno): void {
  anniEsterni[anno] = dati
}

/** Rimuove un anno personalizzato. Non tocca gli anni built-in. */
export function rimuoviAnnoEsterno(anno: number): void {
  delete anniEsterni[anno]
}

/**
 * Anni disponibili (built-in + personalizzati), ordinati decrescenti.
 * Da usare ovunque al posto di `ANNI_DISPONIBILI` quando l'utente può aggiungere anni.
 */
export function anniDisponibili(): number[] {
  return [
    ...new Set([
      ...Object.keys(DATI_FISCALI).map(Number),
      ...Object.keys(anniEsterni).map(Number),
    ]),
  ].sort((a, b) => b - a)
}

/** True se l'anno è presente nel database (built-in o personalizzato). */
export function annoEsiste(anno: number): boolean {
  return anniEsterni[anno] !== undefined || DATI_FISCALI[anno] !== undefined
}

/** True se l'anno è presente ed è marcato provvisorio. Non lancia mai. */
export function annoProvvisorio(anno: number): boolean {
  return (anniEsterni[anno] ?? DATI_FISCALI[anno])?.provvisorio === true
}

/**
 * Anno disponibile più vicino a `anno` (a parità di distanza, il più vecchio).
 * Restituisce null solo se il database è vuoto.
 */
export function annoDisponibilePiuVicino(anno: number): number | null {
  const anni = anniDisponibili()
  if (anni.length === 0) return null
  return anni.reduce((best, a) => {
    const da = Math.abs(a - anno)
    const db = Math.abs(best - anno)
    return da < db || (da === db && a < best) ? a : best
  })
}

/** Restituisce i dati fiscali di un anno, lanciando se non presente. */
export function datiAnno(anno: number): DatiAnno {
  const d = anniEsterni[anno] ?? DATI_FISCALI[anno]
  if (!d) {
    throw new Error(
      `Anno ${anno} non presente nel database fiscale. Anni disponibili: ${anniDisponibili().join(', ')}.`,
    )
  }
  return d
}

/** Aliquota contributiva per tipo di gestione in un dato anno. */
export function aliquotaContributi(anno: number, tipo: TipoRegime): number {
  const d = datiAnno(anno)
  switch (tipo) {
    case 'separata':
      return d.aliquotaSeparata
    case 'artigiani':
      return d.aliquotaArtigiani
    case 'commercianti':
      return d.aliquotaCommercianti
    case 'enpap':
      // L'aliquota ENPAP è scelta per periodo (Regime.aliquotaSoggettivoEnpap): qui il minimo.
      return d.enpap?.aliquotaSoggettivoMin ?? 0
    case 'spettacolo':
      // Nessuna aliquota unica: quota lavoratore e aliquota aggiuntiva sono in datiSpettacolo.
      return d.spettacolo?.quotaLavoratore ?? 0
  }
}

/** Contributo fisso annuo per tipo; 0 per la gestione separata (non ne ha). */
export function contributoFissoAnno(anno: number, tipo: TipoRegime): ContributoFisso {
  const d = datiAnno(anno)
  if (tipo === 'artigiani') return d.contributoFisso.artigiani
  if (tipo === 'commercianti') return d.contributoFisso.commercianti
  return { ivsAnnuale: 0, maternitaMensile: 0 }
}

/** Costanti ENPAP dell'anno, o undefined se l'anno non ha il nodo `enpap`. */
export function datiEnpap(anno: number): DatiEnpap | undefined {
  return datiAnno(anno).enpap
}

/**
 * Come `datiEnpap`, ma non lancia mai: se l'anno non è nel database usa quello
 * disponibile più vicino. Per la sola UI (es. elenco aliquote selezionabili).
 */
export function datiEnpapConFallback(anno: number): DatiEnpap | undefined {
  if (annoEsiste(anno)) return datiAnno(anno).enpap
  const vicino = annoDisponibilePiuVicino(anno)
  return vicino === null ? undefined : datiAnno(vicino).enpap
}

/** Costanti FPLS dell'anno, o undefined se l'anno non ha il nodo `spettacolo`. */
export function datiSpettacolo(anno: number): DatiSpettacolo | undefined {
  return datiAnno(anno).spettacolo
}
