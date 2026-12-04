import type { CalcoloInput, Scadenza } from '@/domain/types'
import { bilancioPagamenti, type BilancioAnno, type CategoriaConRiporto } from '@/domain/scadenze'
import { calcola } from '@/domain/calcolo'

const GESTIONI_CON_RIPORTO: CategoriaConRiporto[] = ['artComm', 'gs']

/**
 * Credito (segno positivo) o debito (segno negativo) che l'anno precedente
 * lascia a ciascuna gestione INPS: saldo del suo bilancio (versato - dovuto),
 * calcolato dal motore sugli stessi dati con `anno - 1` come riferimento. Un
 * solo livello indietro: il bilancio dell'anno prima è calcolato senza riporto,
 * quindi non c'è ricorsione.
 *
 * Si riporta solo se in quella gestione risultano versamenti inseriti. Le
 * imposte non si riportano: il saldo imposte dell'anno dopo è già calcolato al
 * netto degli acconti realmente versati.
 */
export function riportiDaAnnoPrecedente(input: CalcoloInput): Record<CategoriaConRiporto, number> {
  const zero = { artComm: 0, gs: 0 }
  try {
    const precedente = calcola({ ...input, anno: input.anno - 1 })
    const scadenze = precedente.scadenzeAnnoCorrente.filter((s) => s.importo > 0.005)
    const bilancio = bilancioPagamenti(scadenze, input)
    const riporti = { ...zero }
    for (const g of GESTIONI_CON_RIPORTO) {
      const cat = bilancio[g]
      if (cat.pagato > 0.005 && Math.abs(cat.saldo) > 0.005) riporti[g] = cat.saldo
    }
    return riporti
  } catch {
    // Anno precedente fuori dal database fiscale: nessun riporto.
    return zero
  }
}

/**
 * Bilancio dei pagamenti dell'anno di riferimento (`input.anno`) comprensivo del
 * credito riportato dall'anno precedente per gestione.
 */
export function bilancioConRiporto(scadenze: Scadenza[], input: CalcoloInput): BilancioAnno {
  return bilancioPagamenti(scadenze, input, riportiDaAnnoPrecedente(input))
}
