import type { ReactNode } from 'react'
import { Card } from '@/components/ui'
import { URL_SEGNALAZIONI } from '@/components/PiePagina'
import { formattaDataIso } from '@/domain/dates'
import { theme } from '@/theme'

/** Data dell'ultima revisione del testo dei termini (ISO). */
const DATA_TERMINI = '2026-12-01'

interface Sezione {
  titolo: string
  paragrafi: ReactNode[]
}

const SEZIONI: Sezione[] = [
  {
    titolo: "1. Che cos'è questo strumento",
    paragrafi: [
      'Forfettario è un calcolatore gratuito per chi lavora in regime forfettario. Parte dai dati che inserisci (ricavi, periodi di attività, versamenti già fatti) e applica le regole e i parametri previsti per ciascun anno, per stimare imposta sostitutiva, contributi previdenziali, scadenze e i principali righi della dichiarazione.',
      'È un progetto personale, pubblicato così com\'è. Il codice è pubblico su GitHub, nel repository nerdosity/forfetario, con licenza PolyForm Noncommercial 1.0.0: chiunque può usarlo e riutilizzarlo per scopi non commerciali, citando l\'autore e mantenendo la licenza. Per un uso commerciale, anche parziale, serve un\'autorizzazione scritta.',
    ],
  },
  {
    titolo: '2. Stime, non importi certi',
    paragrafi: [
      "I risultati sono stime. Il calcolo segue le regole generali e non può conoscere ogni situazione particolare: agevolazioni, casi limite, chiarimenti dell'Agenzia delle Entrate, dell'INPS o delle casse professionali, modifiche di legge arrivate dopo l'ultimo aggiornamento. Possono inoltre esserci errori nel programma o nei parametri.",
      "Quando i valori ufficiali di un anno non sono ancora stati pubblicati, l'app usa valori provvisori oppure proiettati dall'andamento degli anni precedenti, e lo segnala con un avviso. Gli importi che ne dipendono cambieranno quando usciranno i valori ufficiali.",
      "I parametri annuali derivano dalle circolari INPS, dalle comunicazioni delle casse e dalle norme pubblicate. La data dell'ultimo aggiornamento dei dati è indicata a piè di pagina.",
    ],
  },
  {
    titolo: '3. Non è una consulenza',
    paragrafi: [
      "Nulla di ciò che l'app mostra è un parere fiscale, contabile, previdenziale o legale sul tuo caso, e usarla non crea alcun rapporto professionale con chi l'ha realizzata.",
      'I prospetti della dichiarazione e i modelli F24 sono promemoria di compilazione: non sostituiscono il software ufficiale né il controllo di un commercialista.',
      'Prima di pagare, compilare un F24, presentare la dichiarazione o scegliere un regime, confronta gli importi con un professionista abilitato o con le fonti ufficiali (Agenzia delle Entrate, INPS, la tua cassa).',
    ],
  },
  {
    titolo: '4. Cosa resta a tuo carico',
    paragrafi: [
      'Rispondi tu dei dati che inserisci, del controllo dei risultati prima di usarli e delle scelte che fai sulla loro base: versamenti, dichiarazioni e ogni altro adempimento, con le eventuali sanzioni, interessi o maggiori imposte che ne derivano.',
    ],
  },
  {
    titolo: '5. Limiti di responsabilità',
    paragrafi: [
      "L'app è offerta gratuitamente e senza garanzie: non si assicura che i calcoli siano corretti, completi o aggiornati, né che il servizio sia sempre disponibile.",
      "Nei limiti consentiti dalla legge, chi l'ha realizzata non risponde dei danni derivanti dall'uso dell'app o dall'impossibilità di usarla, compresi quelli dovuti a errori di calcolo, parametri non aggiornati, scadenze errate o perdita dei dati salvati.",
      'Restano fermi i casi in cui la legge non permette di escludere la responsabilità, come il dolo e la colpa grave (art. 1229 del codice civile), e i diritti inderogabili dei consumatori.',
    ],
  },
  {
    titolo: '6. I tuoi dati',
    paragrafi: [
      "I dati che inserisci, anagrafica compresa, restano nel tuo browser, nella memoria locale del dispositivo: non vengono inviati né salvati su un server. L'app non usa cookie di profilazione né strumenti di statistica.",
      'Il sito è ospitato su GitHub Pages che, come ogni servizio di hosting, può registrare dati tecnici di connessione (per esempio l\'indirizzo IP) secondo la propria informativa.',
      'Se cancelli i dati del browser perdi quanto hai inserito: usa «Esporta» per conservarne una copia.',
    ],
  },
  {
    titolo: '7. Segnalazioni e modifiche',
    paragrafi: [
      <>
        Se trovi un errore, segnalalo aprendo una segnalazione nel repository GitHub del progetto{' '}
        <a
          href={URL_SEGNALAZIONI}
          target="_blank"
          rel="noopener noreferrer"
          className={theme.proseLink}
        >
          {URL_SEGNALAZIONI}
        </a>
        . Le segnalazioni vengono verificate e, se fondate, corrette.
      </>,
      'Questi termini possono essere aggiornati: vale la versione pubblicata in questa pagina, con la data indicata in alto. Si applica la legge italiana.',
      'Usando l\'app accetti questi termini.',
    ],
  },
]

/** Pagina dei termini di utilizzo: testo sobrio in una card, sezioni numerate. */
export function Termini() {
  return (
    <Card>
      <p className={`${theme.helpText} mb-5`}>
        Ultimo aggiornamento: {formattaDataIso(DATA_TERMINI)}
      </p>
      <div className={theme.prose}>
        {SEZIONI.map((s) => (
          <section key={s.titolo} className={theme.proseSection}>
            <h2 className={theme.h3}>{s.titolo}</h2>
            {s.paragrafi.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </section>
        ))}
      </div>
    </Card>
  )
}
