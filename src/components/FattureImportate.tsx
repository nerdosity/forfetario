import { useState } from 'react'
import { ChevronDown, ChevronRight, ReceiptText, Trash2, TriangleAlert, WalletCards } from 'lucide-react'
import { Button, Table, TableBody, TableCell, TableHead, TableHeadCell, TableRow } from 'flowbite-react'
import { Select, Tooltip } from '@/components/ui'
import type { FatturaImportata, Regime } from '@/domain/types'
import {
  chiaveFattura,
  fatturatoPerPeriodo,
  impostaMese,
  importoNetto,
  totaleAnno,
  totaleAnticipi,
  totaliPerMese,
} from '@/domain/fatture'
import { NOMI_MESI, formattaDataIso } from '@/domain/dates'
import { formatEuro } from '@/domain/labels'
import { avvisiTheme, tableTheme, theme } from '@/theme'

const INFO_REGOLE =
  "Ogni fattura conta nell'anno della sua data, non in quello dell'incasso. Le spese anticipate in nome e per conto del cliente (natura N1) sono escluse. Gli sconti di documento sono sottratti e le maggiorazioni aggiunte. Il bollo riaddebitato al cliente è incluso, come per l'Agenzia delle Entrate. Le note di credito sono sottratte. Il mese è modificabile e resta nello stesso anno."

const OPZIONI_MESI = NOMI_MESI.map((nome, i) => ({ value: i + 1, label: nome }))

interface FattureImportateProps {
  anno: number
  fatture: FatturaImportata[]
  regimi: Regime[]
  /** Nuovo elenco fatture dell'anno; undefined per rimuoverle tutte. */
  onChangeFatture: (fatture: FatturaImportata[] | undefined) => void
  /** Imposta il fatturato di ciascun periodo (stesso ordine di `regimi`). */
  onUsaComeFatturato: (valori: number[]) => void
}

/** Blocco richiudibile con le fatture importate di un anno: tabella, totali per mese e azioni. */
export function FattureImportate({ anno, fatture, regimi, onChangeFatture, onUsaComeFatturato }: FattureImportateProps) {
  const [aperto, setAperto] = useState(true)
  const [confermaRimozione, setConfermaRimozione] = useState(false)
  const [esito, setEsito] = useState<{ ok: boolean; msg: string } | null>(null)

  const totali = totaliPerMese(fatture)
  const totale = totaleAnno(fatture)
  const anticipiEsclusi = totaleAnticipi(fatture)

  const usaComeFatturato = () => {
    const r = fatturatoPerPeriodo(fatture, regimi)
    if (!r.ok) {
      const n = r.fuori.length
      setEsito({
        ok: false,
        msg: `${n === 1 ? '1 fattura non rientra' : `${n} fatture non rientrano`} in nessun periodo dei regimi del ${anno}: fatturato non modificato.`,
      })
      return
    }
    onUsaComeFatturato(r.valori)
    setEsito({ ok: true, msg: `Fatturato ${anno} impostato a ${formatEuro(totale)}.` })
  }

  const rimuovi = () => {
    onChangeFatture(undefined)
    setConfermaRimozione(false)
  }

  const Chevron = aperto ? ChevronDown : ChevronRight

  return (
    <div className="mt-5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className={theme.collapseTrigger}
          aria-expanded={aperto}
          onClick={() => setAperto(!aperto)}
        >
          <Chevron size={16} aria-hidden />
          <ReceiptText size={16} aria-hidden />
          <span>Fatture importate</span>
          <span className={theme.helpText}>({fatture.length})</span>
        </button>
        <Tooltip content={INFO_REGOLE} label="Regole di calcolo del fatturato dalle fatture" posizione="sotto" allinea="sinistra" />
      </div>

      {aperto && (
        <div className={theme.collapseBody}>
          <Table theme={tableTheme}>
            <TableHead>
              <TableRow>
                <TableHeadCell>Numero</TableHeadCell>
                <TableHeadCell>Data</TableHeadCell>
                <TableHeadCell>Mese</TableHeadCell>
                <TableHeadCell className="text-right">Anticipi esclusi</TableHeadCell>
                <TableHeadCell className="text-right">Importo netto</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody className="divide-y divide-slate-100">
              {fatture.map((f) => {
                const chiave = chiaveFattura(f)
                return (
                  <TableRow key={chiave} className="bg-white">
                    <TableCell className="whitespace-nowrap text-slate-800">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span>{f.numero}</span>
                        {f.notaDiCredito && <span className={theme.tagInline}>Nota di credito</span>}
                        {f.daVerificare && (
                          <span className="inline-flex items-center gap-1">
                            <TriangleAlert className={avvisiTheme.icona} aria-hidden />
                            <Tooltip
                              content="Il totale indicato nel documento non coincide con la somma delle righe lette: verificare la fattura."
                              label="Fattura da verificare"
                              posizione="sotto"
                              allinea="sinistra"
                            />
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-slate-600">{formattaDataIso(f.data)}</TableCell>
                    <TableCell>
                      <div className="w-24">
                        <Select<number>
                          small
                          value={f.mese}
                          onChange={(m) => onChangeFatture(impostaMese(fatture, chiave, m))}
                          options={OPZIONI_MESI}
                        />
                      </div>
                    </TableCell>
                    <TableCell className={`${theme.cellNumero} text-slate-500`}>{formatEuro(f.anticipi)}</TableCell>
                    <TableCell className={`${theme.cellNumero} text-slate-900`}>{formatEuro(importoNetto(f))}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>

          <div>
            <p className={`${theme.groupLabel} mb-2`}>Totali per mese</p>
            <div className="space-y-1">
              {totali.map((t, i) =>
                fatture.some((f) => f.mese === i + 1) ? (
                  <div key={i} className={theme.row}>
                    <span className={theme.rowLabel}>{NOMI_MESI[i]}</span>
                    <span className={theme.rowValue}>{formatEuro(t)}</span>
                  </div>
                ) : null,
              )}
              <div className={theme.rowTotal}>
                <span>Totale {anno}</span>
                <span>{formatEuro(totale)}</span>
              </div>
              {anticipiEsclusi !== 0 && (
                <div className={theme.row}>
                  <span className={theme.rowLabel}>Anticipi esclusi dal fatturato</span>
                  <span className={theme.rowValue}>{formatEuro(anticipiEsclusi)}</span>
                </div>
              )}
            </div>
          </div>

          <div className={theme.actionBar}>
            <Button color="light" size="xs" onClick={usaComeFatturato}>
              <WalletCards size={14} className="mr-1.5" aria-hidden />
              Usa come fatturato
            </Button>
            <Button color="red" outline size="xs" onClick={() => setConfermaRimozione(true)}>
              <Trash2 size={14} className="mr-1.5" aria-hidden />
              Rimuovi fatture
            </Button>
          </div>

          {confermaRimozione && (
            <div className={theme.confirmInline} role="alert">
              <span>Rimuovere le {fatture.length} fatture importate del {anno}? Il fatturato dei regimi non cambia.</span>
              <Button color="red" size="xs" onClick={rimuovi}>
                Sì, rimuovi
              </Button>
              <Button color="light" size="xs" onClick={() => setConfermaRimozione(false)}>
                Annulla
              </Button>
            </div>
          )}

          {esito && <p className={esito.ok ? theme.feedbackOk : theme.feedbackWarn} role="status">{esito.msg}</p>}
        </div>
      )}
    </div>
  )
}
