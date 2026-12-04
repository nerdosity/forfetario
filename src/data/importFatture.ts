import type { FatturaImportata } from '@/domain/types'
import type { FatturaGrezza, RigaGrezza, ScontoGrezzo } from '@/domain/fatture'
import { calcolaFattura, unisciFatture } from '@/domain/fatture'

/**
 * Lettura delle fatture elettroniche emesse (FatturaPA v1.2) da file `.xml`
 * o `.zip` caricati dall'utente. Tutto avviene nel browser: nessun file lascia
 * il dispositivo e dei documenti si conserva solo il minimo (vedi FatturaImportata).
 */

/** Trasforma il testo XML in un documento DOM (iniettabile per i test fuori dal browser). */
export type ParseXml = (testo: string) => Document

/** Un file già letto in memoria. */
export interface FileGrezzo {
  nome: string
  dati: Uint8Array
}

/** Esito della lettura di un insieme di file. */
export interface EsitoLettura {
  /** Fatture lette, senza duplicati (stessa chiave numero + data). */
  fatture: FatturaImportata[]
  /** File non XML, XML non FatturaPA, `.p7m` o archivi illeggibili. */
  saltati: number
}

const parseBrowser: ParseXml = (testo) => new DOMParser().parseFromString(testo, 'application/xml')

// --- Accesso al DOM indifferente a namespace e prefissi (i figli non hanno namespace) ---

const nomeLocale = (n: Node): string => (n as Element).localName ?? n.nodeName.replace(/^.*:/, '')

function figli(el: Node, nome: string): Element[] {
  const out: Element[] = []
  for (let i = 0; i < el.childNodes.length; i++) {
    const c = el.childNodes[i]
    if (c.nodeType === 1 && nomeLocale(c) === nome) out.push(c as Element)
  }
  return out
}

function primo(el: Node | undefined, ...percorso: string[]): Element | null {
  let corrente: Node | undefined = el
  for (const nome of percorso) {
    if (!corrente) return null
    corrente = figli(corrente, nome)[0]
  }
  return (corrente as Element | undefined) ?? null
}

const testo = (el: Node | null): string => (el?.textContent ?? '').trim()

function numeroOpz(el: Node | null): number | null {
  const t = testo(el)
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Estrae da un FatturaElettronicaBody i valori necessari al calcolo. */
function leggiBody(body: Element): FatturaGrezza {
  const doc = primo(body, 'DatiGenerali', 'DatiGeneraliDocumento')

  const righe: RigaGrezza[] = []
  for (const linea of figli(primo(body, 'DatiBeniServizi') ?? body, 'DettaglioLinee')) {
    righe.push({
      prezzoTotale: numeroOpz(primo(linea, 'PrezzoTotale')) ?? 0,
      natura: testo(primo(linea, 'Natura')) || null,
    })
  }

  const sconti: ScontoGrezzo[] = []
  for (const s of doc ? figli(doc, 'ScontoMaggiorazione') : []) {
    sconti.push({
      tipo: testo(primo(s, 'Tipo')).toUpperCase() === 'MG' ? 'MG' : 'SC',
      importo: numeroOpz(primo(s, 'Importo')),
      percentuale: numeroOpz(primo(s, 'Percentuale')),
    })
  }

  const contributiCassa: number[] = []
  for (const c of doc ? figli(doc, 'DatiCassaPrevidenziale') : []) {
    contributiCassa.push(numeroOpz(primo(c, 'ImportoContributoCassa')) ?? 0)
  }

  return {
    tipoDocumento: testo(primo(doc ?? undefined, 'TipoDocumento')),
    numero: testo(primo(doc ?? undefined, 'Numero')),
    data: testo(primo(doc ?? undefined, 'Data')).slice(0, 10),
    importoTotaleDocumento: numeroOpz(primo(doc ?? undefined, 'ImportoTotaleDocumento')),
    righe,
    sconti,
    contributiCassa,
  }
}

/**
 * Legge il testo di un file XML. Restituisce le fatture contenute (una per
 * ogni FatturaElettronicaBody valido), oppure null se il file non è una
 * FatturaPA (XML malformato, altra radice, nessun corpo fattura utilizzabile).
 */
export function leggiFatturePaXml(contenuto: string, parse: ParseXml = parseBrowser): FatturaImportata[] | null {
  let documento: Document
  try {
    documento = parse(contenuto)
  } catch {
    return null
  }
  const radice = documento.documentElement
  if (!radice || nomeLocale(radice) !== 'FatturaElettronica') return null
  // Nei browser un XML malformato produce un elemento parsererror (radice o figlio).
  if (figli(radice, 'parsererror').length > 0) return null

  const fatture: FatturaImportata[] = []
  for (const body of figli(radice, 'FatturaElettronicaBody')) {
    const f = calcolaFattura(leggiBody(body))
    if (f) fatture.push(f)
  }
  return fatture.length > 0 ? fatture : null
}

const decodifica = (dati: Uint8Array): string => new TextDecoder('utf-8').decode(dati)

/**
 * Legge file già in memoria (`.xml` e `.zip`, anche con più anni). I file di
 * altro tipo, gli XML che non sono FatturaPA, i `.p7m` e gli zip illeggibili
 * vengono saltati e contati, senza errore.
 */
export async function leggiFileFatture(files: readonly FileGrezzo[], parse: ParseXml = parseBrowser): Promise<EsitoLettura> {
  const lette: FatturaImportata[] = []
  let saltati = 0

  const leggiXml = (dati: Uint8Array) => {
    const fatture = leggiFatturePaXml(decodifica(dati), parse)
    if (fatture) lette.push(...fatture)
    else saltati++
  }

  for (const file of files) {
    const nome = file.nome.toLowerCase()
    if (nome.endsWith('.xml')) {
      leggiXml(file.dati)
    } else if (nome.endsWith('.zip')) {
      let voci: Record<string, Uint8Array>
      try {
        const { unzipSync } = await import('fflate')
        voci = unzipSync(file.dati)
      } catch {
        saltati++
        continue
      }
      for (const [percorso, dati] of Object.entries(voci)) {
        if (percorso.endsWith('/') || percorso.startsWith('__MACOSX/')) continue // cartelle e metadati
        if (percorso.toLowerCase().endsWith('.xml')) leggiXml(dati)
        else saltati++ // anche .p7m
      }
    } else {
      saltati++
    }
  }

  return { fatture: unisciFatture(undefined, lette).fatture, saltati }
}

/** Legge i File scelti dall'utente (`.zip` e `.xml`, anche multipli). */
export async function importaFatture(files: readonly File[]): Promise<EsitoLettura> {
  const grezzi: FileGrezzo[] = await Promise.all(
    files.map(async (f) => ({ nome: f.name, dati: new Uint8Array(await f.arrayBuffer()) })),
  )
  return leggiFileFatture(grezzi)
}
