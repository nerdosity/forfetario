import { DATA_AGGIORNAMENTO_DATI } from '@/data/taxData'
import { formattaDataIso } from '@/domain/dates'
import { theme } from '@/theme'

export const URL_SEGNALAZIONI = 'https://github.com/nerdosity/forfetario/issues'

interface PiePaginaProps {
  onApriTermini: () => void
}

/** Avvertenza breve, visibile su tutte le schede, con data dati e link ai termini. */
export function PiePagina({ onApriTermini }: PiePaginaProps) {
  return (
    <footer className={theme.footer}>
      <p>
        Strumento gratuito a scopo informativo. Gli importi sono stime calcolate sui dati che
        inserisci e non costituiscono consulenza fiscale o previdenziale: prima di versare o
        dichiarare, verificali con un professionista abilitato o con le fonti ufficiali.
      </p>
      <p className={theme.footerLinks}>
        <span>Dati fiscali aggiornati al {formattaDataIso(DATA_AGGIORNAMENTO_DATI)}</span>
        <span aria-hidden>·</span>
        <button type="button" onClick={onApriTermini} className={theme.footerLink}>
          Termini di utilizzo
        </button>
        <span aria-hidden>·</span>
        <a
          href={URL_SEGNALAZIONI}
          target="_blank"
          rel="noopener noreferrer"
          className={theme.footerLink}
        >
          Segnala un errore
        </a>
      </p>
    </footer>
  )
}
