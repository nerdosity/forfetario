import type { DestinazioneCredito } from '@/domain/types'
import { theme } from '@/theme'
import { Tooltip } from './Tooltip'

interface Props {
  value: DestinazioneCredito | undefined
  /** undefined = nessuna scelta. */
  onChange: (valore: DestinazioneCredito | undefined) => void
  /** Nome del credito, per l'etichetta accessibile. */
  label: string
}

const OPZIONI: { valore: DestinazioneCredito | undefined; testo: string }[] = [
  { valore: 'compensazione', testo: 'Usa in compensazione' },
  { valore: 'rimborso', testo: 'Chiedi il rimborso' },
  { valore: undefined, testo: 'Nessuna scelta' },
]

/**
 * Scelta della destinazione di un credito: compensazione, rimborso o nessuna
 * scelta. Modificabile in ogni momento: salva solo la scelta, tutto il resto
 * (righi, note) è derivato dal dominio.
 */
export function SceltaDestinazione({ value, onChange, label }: Props) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span role="radiogroup" aria-label={`Destinazione del credito: ${label}`} className={theme.choiceGroup}>
        {OPZIONI.map((o) => {
          const attivo = o.valore === value
          return (
            <button
              key={o.testo}
              type="button"
              role="radio"
              aria-checked={attivo}
              onClick={() => onChange(o.valore)}
              className={`${theme.choiceItem} ${attivo ? theme.choiceItemActive : ''}`}
            >
              {o.testo}
            </button>
          )
        })}
      </span>
      <Tooltip
        content="La scelta va riportata uguale nel modello ufficiale. Gli F24 dell'app non espongono ancora la compensazione: la scelta non cambia importi, scadenze o F24."
        label="Destinazione del credito"
        posizione="sotto"
        allinea="sinistra"
      />
    </span>
  )
}
