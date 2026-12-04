import { describe, it, expect } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { leggiFatturePaXml, leggiFileFatture } from './importFatture'
import { parseXmlDiProva } from './xmlDiProva'
import { integraFatture, totaleAnno } from '@/domain/fatture'
import type { FatturaImportata } from '@/domain/types'

// XML FatturaPA sintetico: nomi e importi inventati, solo i nodi usati dal parser.
interface Corpo {
  numero: string
  data: string
  tipo?: string
  righe: { prezzo: string; natura?: string }[]
  cassa?: string
  sconto?: { tipo: 'SC' | 'MG'; importo: string }
  totale?: string
}

const corpo = (c: Corpo): string => `
  <FatturaElettronicaBody>
    <DatiGenerali>
      <DatiGeneraliDocumento>
        <TipoDocumento>${c.tipo ?? 'TD01'}</TipoDocumento>
        <Data>${c.data}</Data>
        <Numero>${c.numero}</Numero>
        ${c.sconto ? `<ScontoMaggiorazione><Tipo>${c.sconto.tipo}</Tipo><Importo>${c.sconto.importo}</Importo></ScontoMaggiorazione>` : ''}
        ${c.cassa ? `<DatiCassaPrevidenziale><ImportoContributoCassa>${c.cassa}</ImportoContributoCassa></DatiCassaPrevidenziale>` : ''}
        ${c.totale ? `<ImportoTotaleDocumento>${c.totale}</ImportoTotaleDocumento>` : ''}
      </DatiGeneraliDocumento>
    </DatiGenerali>
    <DatiBeniServizi>
      ${c.righe.map((r) => `<DettaglioLinee><Descrizione>Prestazione di prova</Descrizione><PrezzoTotale>${r.prezzo}</PrezzoTotale>${r.natura ? `<Natura>${r.natura}</Natura>` : ''}</DettaglioLinee>`).join('')}
    </DatiBeniServizi>
  </FatturaElettronicaBody>`

const fattura = (...corpi: Corpo[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>
<p:FatturaElettronica versione="FPR12" xmlns:p="http://ivaservizi.agenziaentrate.gov.it/docs/xsd/fatture/v1.2">
  <FatturaElettronicaHeader><CedentePrestatore>Cedente di prova</CedentePrestatore></FatturaElettronicaHeader>${corpi.map(corpo).join('')}
</p:FatturaElettronica>`

const aFile = (nome: string, testo: string) => ({ nome, dati: strToU8(testo) })

describe('lettura fatture da XML e zip', () => {
  it('legge più fatture in un file, con prefisso di namespace, anticipi, cassa e sconto', () => {
    const xml = fattura(
      { numero: 'A/1', data: '2025-02-03', righe: [{ prezzo: '1000.00' }, { prezzo: '25.00', natura: 'N1' }], cassa: '40.00', sconto: { tipo: 'SC', importo: '100.00' }, totale: '1065.00' },
      { numero: 'A/2', data: '2025-03-04', tipo: 'TD04', righe: [{ prezzo: '200.00' }], totale: '999.00' },
    )
    const fatture = leggiFatturePaXml(xml, parseXmlDiProva)
    expect(fatture).toEqual([
      { numero: 'A/1', data: '2025-02-03', mese: 2, notaDiCredito: false, ricavi: 1040, sconto: 100, anticipi: 25 },
      { numero: 'A/2', data: '2025-03-04', mese: 3, notaDiCredito: true, ricavi: 200, sconto: 0, anticipi: 0, daVerificare: true },
    ])
    // Non si conserva nulla del cedente né delle descrizioni.
    expect(JSON.stringify(fatture)).not.toMatch(/Cedente|Prestazione/)
  })

  it('salta e conta file non XML, XML non FatturaPA, malformati e .p7m senza errore', async () => {
    const valida = fattura({ numero: '1', data: '2025-05-05', righe: [{ prezzo: '300.00' }] })
    const esito = await leggiFileFatture(
      [
        aFile('valida.xml', valida),
        aFile('note.txt', 'non è xml'),
        aFile('firmata.xml.p7m', valida),
        aFile('altro.xml', '<Documento><Dati>1</Dati></Documento>'),
        aFile('rotto.xml', '<p:FatturaElettronica><Chiuso></Aperto>'),
        aFile('archivio-illeggibile.zip', 'non è uno zip'),
      ],
      parseXmlDiProva,
    )
    expect(esito.fatture).toHaveLength(1)
    expect(esito.saltati).toBe(5)
  })

  it('legge uno zip con più anni e non duplica la stessa fattura, nemmeno nel doppio import', async () => {
    const f24 = fattura({ numero: '9', data: '2024-12-20', righe: [{ prezzo: '700.00' }] })
    const f25 = fattura({ numero: '1', data: '2025-01-15', righe: [{ prezzo: '500.00' }] }, { numero: '2', data: '2025-02-15', righe: [{ prezzo: '250.50' }] })
    const zip = zipSync({
      'fatture/2024/uno.xml': strToU8(f24),
      'fatture/2025/due.xml': strToU8(f25),
      'fatture/2025/copia-di-due.xml': strToU8(f25), // stesso XML due volte nello zip
      'fatture/leggimi.txt': strToU8('nota'),
    })
    const files = [
      { nome: 'archivio.zip', dati: zip },
      aFile('uno-sciolto.xml', f24), // lo stesso XML anche fuori dallo zip
    ]

    const primo = await leggiFileFatture(files, parseXmlDiProva)
    expect(primo.fatture).toHaveLength(3)
    expect(primo.saltati).toBe(1) // leggimi.txt

    // Doppio import consecutivo: stesse fatture, stesso totale, nessun duplicato.
    const stato = new Map<number, FatturaImportata[]>()
    const applica = (fatture: FatturaImportata[]) => {
      const e = integraFatture((a) => stato.get(a), fatture)
      for (const [a, fs] of e.perAnno) stato.set(a, fs)
      return e
    }
    expect(applica(primo.fatture)).toMatchObject({ nuove: 3, aggiornate: 0 })
    const secondo = await leggiFileFatture(files, parseXmlDiProva)
    expect(applica(secondo.fatture)).toMatchObject({ nuove: 0, aggiornate: 3 })
    expect(stato.get(2024)).toHaveLength(1)
    expect(stato.get(2025)).toHaveLength(2)
    expect(totaleAnno(stato.get(2025)!)).toBe(750.5)
  })
})
