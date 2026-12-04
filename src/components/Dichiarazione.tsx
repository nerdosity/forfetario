import { FileSpreadsheet, ExternalLink } from 'lucide-react'
import { Button, Table, TableBody, TableCell, TableHead, TableHeadCell, TableRow } from 'flowbite-react'
import type { CalcoloInput, ChiaveCredito, DestinazioneCredito, RisultatoCalcolo } from '@/domain/types'
import type { AnagraficaContribuente } from '@/data/anagraficaStorage'
import { generaRighiDichiarazione, type CampoDichiarazione } from '@/domain/dichiarazione'
import { Card, SceltaDestinazione, Tooltip } from '@/components/ui'
import { formatEuro } from '@/domain/labels'
import { theme, tableTheme } from '@/theme'

interface Props {
  anno: number
  calcoli: RisultatoCalcolo
  input: CalcoloInput
  anagrafica: AnagraficaContribuente
  /** Salva la scelta di destinazione di un credito dell'anno (undefined = nessuna scelta). */
  onChangeDestinazione: (chiave: ChiaveCredito, valore: DestinazioneCredito | undefined) => void
}

/** Mostra un valore di campo: euro se numero, testo (es. "da inserire") altrimenti. */
function ValoreCampo({ valore }: { valore: number | string }) {
  if (typeof valore === 'number') {
    return <span className="font-semibold tabular-nums">{formatEuro(valore)}</span>
  }
  return <span className="text-amber-600 italic">{valore}</span>
}

/** Tabella di righi (rigo · colonna · descrizione · valore) con tooltip nota. */
function TabellaRighi({
  titolo,
  righi,
  destinazioni,
  onChangeDestinazione,
}: {
  titolo: string
  righi: CampoDichiarazione[]
  destinazioni: Partial<Record<ChiaveCredito, DestinazioneCredito>>
  onChangeDestinazione: Props['onChangeDestinazione']
}) {
  return (
    <div>
      <p className={`${theme.groupLabel} mb-2`}>{titolo}</p>
      <Table theme={tableTheme}>
        <TableHead>
          <TableRow>
            <TableHeadCell className="w-16 whitespace-nowrap">Rigo</TableHeadCell>
            <TableHeadCell className="w-12 whitespace-nowrap">Col.</TableHeadCell>
            <TableHeadCell>Descrizione</TableHeadCell>
            <TableHeadCell className="w-28 text-right whitespace-nowrap">Valore</TableHeadCell>
          </TableRow>
        </TableHead>
        <TableBody className="divide-y divide-slate-100">
          {righi.map((c, i) => (
            <TableRow key={i} className="bg-white">
              <TableCell className="whitespace-nowrap py-2.5 font-semibold text-slate-700">{c.rigo}</TableCell>
              <TableCell className="py-2.5 text-slate-500 tabular-nums">{c.colonna ?? '—'}</TableCell>
              <TableCell className="py-2.5 pr-4 text-slate-700">
                <span className="inline-flex items-start gap-1.5">
                  <span>{c.descrizione}</span>
                  {c.nota && (
                    <span className="mt-0.5 shrink-0 leading-none">
                      <Tooltip content={c.nota} label="Dettaglio del campo" posizione="sotto" allinea="sinistra" />
                    </span>
                  )}
                </span>
                {c.credito && (
                  <div className="mt-1.5">
                    <SceltaDestinazione
                      label={c.descrizione}
                      value={destinazioni[c.credito]}
                      onChange={(v) => onChangeDestinazione(c.credito!, v)}
                    />
                  </div>
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap py-2.5 text-right tabular-nums">
                <ValoreCampo valore={c.valore} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/**
 * Pannello "Righi dichiarazione": traduce i calcoli nei campi dei quadri LM
 * (forfettario), RS (obblighi informativi) e RR (contributi INPS dovuti/versati)
 * da riportare nei Redditi PF. Apre il PDF promemoria in una nuova scheda.
 */

export function Dichiarazione({ anno, calcoli, input, anagrafica, onChangeDestinazione }: Props) {
  const righi = generaRighiDichiarazione(calcoli, anno, input, anagrafica)
  const destinazioni = input.anni[anno]?.destinazioneCrediti ?? {}
  const comuni = { destinazioni, onChangeDestinazione }

  const apriPdf = async () => {
    const scheda = window.open('', '_blank')
    const { generaPdfDichiarazione } = await import('@/pdf/dichiarazionePdf')
    const url = await generaPdfDichiarazione(righi)
    if (scheda) scheda.location.replace(url)
    else window.open(url, '_blank', 'noopener')
  }

  return (
    <Card
      title="Righi dichiarazione"
      icon={FileSpreadsheet}
      iconIntent="info"
      info={`Traduzione dei calcoli nei campi dei quadri LM (regime forfettario), RS (obblighi informativi) e RR (contributi INPS) da riportare nei Redditi PF. I contributi dedotti in LM35 seguono il criterio di CASSA: quanto hai materialmente pagato nel ${anno} (scheda ${anno}), saldo della competenza ${anno - 1} incluso. In "Saldi e crediti" la cifra dei contributi è diversa perché lì si ragiona per competenza: entrambe sono corrette. Promemoria di compilazione: non sostituisce la dichiarazione.`}
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <p className={theme.helpText}>
            Quadro LM sezione III, quadro RS e quadro RR per l'anno d'imposta {anno}.
          </p>
          <Button size="sm" onClick={apriPdf}>
            <ExternalLink size={15} className="mr-2" aria-hidden />
            Apri PDF
          </Button>
        </div>

        {righi.moduliLM.map((m) => (
          <TabellaRighi
            key={m.modulo}
            titolo={righi.moduliLM.length > 1 ? `Quadro LM — attività ${m.modulo}` : 'Quadro LM — attività'}
            righi={m.campi}
            {...comuni}
          />
        ))}

        <TabellaRighi titolo="Quadro LM — liquidazione imposta" righi={righi.riepilogoLM} {...comuni} />
        <TabellaRighi titolo="Contributi previdenziali — deduzione" righi={righi.quadroRS} {...comuni} />

        {righi.quadroRRArtComm.map((s) => (
          <TabellaRighi
            key={s.gestione}
            titolo={`Quadro RR sezione I — ${s.gestione} (${s.rigo})`}
            righi={s.campi}
            {...comuni}
          />
        ))}
        {righi.quadroRRSeparata.length > 0 && (
          <TabellaRighi titolo="Quadro RR sezione II — gestione separata" righi={righi.quadroRRSeparata} {...comuni} />
        )}

        {righi.haCampiDaCompletare && (
          <p className={theme.helpText}>
            I campi <span className="text-amber-600">in arancione</span> (es. il codice ATECO) vanno
            riportati a mano: non sono ricavabili dai dati inseriti. Nel quadro RR compaiono solo i
            campi con un valore ricavabile: per i crediti dell'anno, rimborso e compensazione si
            riportano solo se scegli la destinazione sul rigo del credito (altrimenti vanno
            indicati a mano: le note dicono in quali colonne). Promemoria di
            compilazione, non sostituisce la dichiarazione né il software ufficiale.
          </p>
        )}
      </div>
    </Card>
  )
}
