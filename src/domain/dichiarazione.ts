import type { CalcoloInput, ChiaveCredito, DestinazioneCredito, RisultatoCalcolo, TipoRegime } from '@/domain/types'
import { datiAnno as datiFiscaliAnno, contributoFissoAnno } from '@/data/taxData'
import { versatiDaDettaglio, TIPI_ACCONTO } from '@/domain/contributi'
import type { AnagraficaContribuente } from '@/data/anagraficaStorage'
import { generaCodeline } from '@/domain/codelineInps'

/**
 * Righi della dichiarazione Redditi PF — quadro LM (regime forfettario,
 * sezione III), quadro RS (obblighi informativi) e quadro RR
 * (contributi INPS: sezione I artigiani/commercianti, sezione II gestione
 * separata), ricostruiti dai controlli ufficiali dell'Agenzia delle Entrate
 * (ControlliRPF, QuadroLM/QuadroRS) e dalle istruzioni INPS per il quadro RR.
 * I codici colonna corrispondono a quelli del modello.
 *
 * Semplificazione consapevole: l'app non gestisce CPB, perdite pregresse,
 * crediti esteri, aiuti di Stato, né le compensazioni già eseguite del
 * quadro RR (col. 13, 15, 21–22, 26, 28, 31, 35–36), quindi quei campi sono
 * assenti o a zero (i crediti pregressi di col. 20 e 34 sono stimati). La
 * destinazione dei crediti dell'anno (rimborso o compensazione: RX31 col. 4–5,
 * RR col. 18–19, 32–33, RR8 col. 2–3) si riporta solo se l'utente l'ha scelta;
 * il documento prodotto è un PROMEMORIA di compilazione, non sostituisce la
 * dichiarazione.
 */

/** Un valore da riportare in un campo del modello. */
/** Colonna 6 di LM22: 1 = impresa, 2 = lavoro autonomo. Switch esaustivo su TipoRegime. */
function tipoAttivitaLM22(tipo: TipoRegime): string {
  switch (tipo) {
    case 'artigiani':
    case 'commercianti':
      return '1 (impresa)'
    case 'separata':
    case 'enpap':
    case 'spettacolo':
      return '2 (lavoro autonomo)'
    default: {
      const esaustivo: never = tipo
      return esaustivo
    }
  }
}

export interface CampoDichiarazione {
  /** Rigo leggibile, es. "LM34" o "RS — Contributi". */
  rigo: string
  /** Colonna del modello (1-based) quando rilevante. */
  colonna?: number
  /** Etichetta descrittiva del campo. */
  descrizione: string
  /** Valore in euro (arrotondato all'unità come da modello) o testo. */
  valore: number | string
  /** Nota esplicativa (formula, origine del dato). */
  nota?: string
  /** Presente sulle righe di un credito dell'anno: l'interfaccia vi mostra la scelta di destinazione. */
  credito?: ChiaveCredito
}

/** Un rigo LM relativo a una singola attività (modulo). */
interface ModuloLM {
  /** Indice del modulo (1-based), uno per attività/regime forfettario. */
  modulo: number
  /** Codice ATECO se noto (l'app non lo memorizza: resta da inserire). */
  ateco?: string
  campi: CampoDichiarazione[]
}

/** Blocco della sezione I del quadro RR per una gestione artigiani/commercianti. */
export interface SezioneRRGestione {
  /**
   * Rigo del modello che ospita la posizione del titolare: RR2. Con due
   * gestioni si compilano due quadri RR distinti (ognuno con il proprio RR1),
   * quindi il rigo è RR2 in entrambi.
   */
  rigo: string
  gestione: 'artigiani' | 'commercianti'
  campi: CampoDichiarazione[]
}

export interface RighiDichiarazione {
  anno: number
  /** Un modulo LM per ogni regime forfettario (artigiani/commercianti/separata). */
  moduliLM: ModuloLM[]
  /** Righi LM di riepilogo (somma su tutti i moduli) e liquidazione imposta. */
  riepilogoLM: CampoDichiarazione[]
  /** Riepilogo deduzione contributi: LM35 col. 2 (dedotti) + eventuale eccedenza LM49 (da riportare in RP21), più gli obblighi informativi RS. */
  quadroRS: CampoDichiarazione[]
  /** Quadro RR sezione I: un blocco per gestione artigiani/commercianti attiva. */
  quadroRRArtComm: SezioneRRGestione[]
  /** Quadro RR sezione II (gestione separata); vuoto se non pertinente. */
  quadroRRSeparata: CampoDichiarazione[]
  /** Vero se manca qualche dato che l'utente deve completare a mano. */
  haCampiDaCompletare: boolean
}

/** Arrotonda all'unità di euro, come richiesto dal modello dichiarativo. */
const eu = (n: number): number => Math.round(n)

/** Importo minimo ammesso nelle colonne 4 e 5 del rigo RX31 (art. 1 c. 137 L. 266/2005). */
const MINIMO_RX = 12

/**
 * Campo di destinazione di un credito contributivo (rimborso o compensazione
 * in F24), nelle colonne indicate. Assente se l'utente non ha scelto.
 */
function campoDestinazioneContributi(
  rigo: string,
  dest: DestinazioneCredito | undefined,
  colonne: { rimborso: number; compensazione: number },
  importo: number,
  anno: number,
  descrizioneCredito: string,
): CampoDichiarazione[] {
  if (!dest) return []
  return [
    dest === 'rimborso'
      ? {
          rigo,
          colonna: colonne.rimborso,
          descrizione: `Credito ${descrizioneCredito} di cui si chiede il rimborso`,
          valore: importo,
          nota: "Scelta dai dati: rimborso. Va presentata anche specifica istanza all'INPS.",
        }
      : {
          rigo,
          colonna: colonne.compensazione,
          descrizione: `Credito ${descrizioneCredito} da utilizzare in compensazione`,
          valore: importo,
          nota: `Scelta dai dati: compensazione. Il credito va esposto sul modello F24 con l'indicazione dell'anno ${anno}.`,
        },
  ]
}

/**
 * Quadro RX sezione I, rigo RX31 (imposta sostitutiva forfettari): col. 2 il
 * credito risultante dalla dichiarazione (LM47) e, secondo la scelta, col. 4
 * (rimborso) o col. 5 (compensazione). Importi inferiori a 12 euro non sono
 * ammessi nelle col. 4 e 5: in quel caso la colonna non si compila.
 */
function campiRX31(credito: number, dest: DestinazioneCredito | undefined): CampoDichiarazione[] {
  if (credito <= 0) return []
  const campi: CampoDichiarazione[] = [
    {
      rigo: 'RX31',
      colonna: 2,
      descrizione: 'Importo a credito risultante dalla dichiarazione',
      valore: credito,
      nota: 'Importo del rigo LM47. La somma delle col. 2 e 3 va ripartita tra le col. 4 e 5.',
    },
  ]
  if (!dest) return campi
  const colonna = dest === 'rimborso' ? 4 : 5
  const descrizione = dest === 'rimborso' ? 'Credito di cui si chiede il rimborso' : 'Credito da utilizzare in compensazione'
  campi.push(
    credito < MINIMO_RX
      ? {
          rigo: 'RX31',
          colonna,
          descrizione,
          valore: 'non compilare',
          nota: `Credito di ${credito} euro: l'importo indicato nelle col. 4 e 5 non può essere inferiore a ${MINIMO_RX} euro (art. 1 c. 137 L. 266/2005), quindi la colonna non si compila.`,
        }
      : {
          rigo: 'RX31',
          colonna,
          descrizione,
          valore: credito,
          nota: dest === 'rimborso'
            ? 'Scelta dai dati: rimborso.'
            : "Scelta dai dati: compensazione con il modello F24 (art. 17 D.Lgs. 241/1997) o in diminuzione dell'imposta dovuta per i periodi successivi.",
        },
  )
  return campi
}

/**
 * Costruisce i righi della dichiarazione dai risultati del calcolo.
 * I contributi dedotti (LM35 / RS) sono quelli effettivamente versati nell'anno
 * d'imposta, già usati dal motore per la deducibilità. L'input serve al quadro
 * RR, che ragiona per competenza: i versamenti riferiti all'anno d'imposta
 * includono la 4ª rata fissa e il saldo eccedenza pagati nell'anno successivo.
 */
export function generaRighiDichiarazione(
  calcoli: RisultatoCalcolo,
  anno: number,
  input: CalcoloInput,
  anagrafica?: AnagraficaContribuente,
): RighiDichiarazione {
  const regimi = calcoli.dettagliRegimiCalcolati
  const contributiDedotti = calcoli.contributiVersatiAnnoImpostaPerDeducibilita

  // ── Un modulo LM per ogni regime ────────────────────────────────────────
  const moduliLM: ModuloLM[] = regimi.map((regime, i) => {
    const redditoLordo = regime.imponibileLordoRegime
    return {
      modulo: i + 1,
      campi: [
        {
          rigo: 'LM22',
          colonna: 1,
          descrizione: 'Codice attività (ATECO 2007)',
          valore: 'da inserire',
          nota: 'Qui va il codice della vecchia classificazione ATECO 2007: i coefficienti di redditività restano agganciati a quella finché non vengono approvati i nuovi (art. 1 D.Lgs. 81/2025). Il codice ATECO 2025 va invece in LM21 col. 4.',
        },
        {
          rigo: 'LM22',
          colonna: 2,
          descrizione: 'Coefficiente di redditività',
          valore: `${regime.coefficiente}%`,
          nota: 'Determinato dal codice ATECO.',
        },
        {
          rigo: 'LM22',
          colonna: 3,
          descrizione: 'Componenti positivi (fatturato/compensi)',
          valore: eu(regime.fatturato),
          nota: 'Totale incassato nell\'anno per questa attività.',
        },
        {
          rigo: 'LM22',
          colonna: 5,
          descrizione: 'Reddito (fatturato × coefficiente)',
          valore: eu(redditoLordo),
          nota: `${eu(regime.fatturato)} × ${regime.coefficiente}%`,
        },
        {
          rigo: 'LM22',
          colonna: 6,
          descrizione: 'Lavoro autonomo o impresa',
          valore: tipoAttivitaLM22(regime.tipo),
          nota: '1 = reddito d\'impresa (artigiani/commercianti), 2 = lavoro autonomo (professionisti in gestione separata). Da qui i controlli ricavano il reddito d\'impresa per la colonna 3 del quadro RR.',
        },
        {
          rigo: 'LM21',
          colonna: 1,
          descrizione: 'Sussistenza requisiti di accesso al regime',
          valore: 'sì (da barrare)',
          nota: 'Attesta i requisiti di accesso e l\'assenza di cause di cessazione (art. 1, commi 54 e 71, L. 190/2014): va sempre barrata per applicare il forfettario.',
        },
        {
          rigo: 'LM21',
          colonna: 4,
          descrizione: 'Codice ATECO 2025',
          valore: 'da inserire',
          nota: 'Codice dell\'attività nella nuova classificazione ATECO 2025, in vigore dal 2025 (tabella sul sito AdE). Da non confondere con LM22 col. 1, che resta in ATECO 2007.',
        },
        {
          rigo: 'LM21',
          colonna: 3,
          descrizione: 'Regime start-up (aliquota 5%)',
          valore: regime.aliquota === 5 ? '1 (sì)' : '0 (no)',
          nota: regime.aliquota === 5 ? 'Imposta sostitutiva ridotta al 5%.' : 'Imposta sostitutiva ordinaria 15%.',
        },
      ],
    }
  })

  // ── Riepilogo LM (somma su tutti i moduli) e liquidazione ───────────────
  // Il modello lavora su importi arrotondati all'euro campo per campo: i righi
  // derivati (LM36, LM39, LM46…) vanno calcolati sugli arrotondati, non sui
  // valori interni al centesimo, altrimenti le differenze sballano di un euro.
  const redditoLordoTotale = regimi.reduce((s, r) => s + r.imponibileLordoRegime, 0)
  const lm34 = eu(redditoLordoTotale)
  const lm35 = eu(contributiDedotti)
  const lm36 = Math.max(0, lm34 - lm35)
  // Aliquota media ponderata sui redditi (5% start-up / 15% ordinaria): con un
  // solo regime coincide con la sua aliquota.
  const aliquotaMedia = redditoLordoTotale > 0
    ? regimi.reduce((s, r) => s + r.imponibileLordoRegime * r.aliquota, 0) / redditoLordoTotale
    : 15
  const lm39 = eu((lm36 * aliquotaMedia) / 100)
  const lm45 = eu(calcoli.accontiImposteEffettivamenteVersatiPerAnnoCorrente)
  const lm46 = Math.max(0, lm39 - lm45)
  const lm47 = Math.max(0, lm45 - lm39)
  const etichettaAliquota = aliquotaMedia % 1 === 0 ? String(aliquotaMedia) : aliquotaMedia.toFixed(2).replace('.', ',')

  // Contributi dedotti effettivamente: non possono superare il reddito lordo (LM35 ≤ LM34)
  const contributiDeducibiliEffettivi = Math.min(lm35, lm34)

  const riepilogoLM: CampoDichiarazione[] = [
    {
      rigo: 'LM34',
      colonna: 3,
      descrizione: 'Reddito lordo (somma dei redditi dei moduli)',
      valore: lm34,
      nota: 'Somma dei righi LM22 col. 5 di tutte le attività.',
    },
    {
      rigo: 'LM35',
      colonna: 1,
      descrizione: 'Contributi previdenziali e assistenziali versati',
      valore: lm35,
      nota:
        `Criterio di CASSA: tutti i contributi INPS materialmente pagati nel ${anno}, presi dalla ` +
        `scheda ${anno}. Comprende quindi il saldo della competenza ${anno - 1} versato a giugno ${anno} ` +
        `insieme agli acconti di competenza ${anno}: si deduce ciò che è uscito nell'anno, a prescindere ` +
        `dall'anno di competenza. Per questo la cifra NON coincide con quella di "Saldi e crediti", che ` +
        `ragiona per competenza (quanto è dovuto per il ${anno}): entrambe sono corrette. L'eventuale eccedenza sul reddito va in LM49.`,
    },
    {
      rigo: 'LM36',
      colonna: 1,
      descrizione: 'Reddito netto (LM34 col. 3 - LM35 col. 2)',
      valore: lm36,
      nota: lm35 > lm34
        ? `Contributi dedotti limitati a ${lm34} (non superano il reddito lordo); l'eccedenza ${lm35 - lm34} va nel rigo LM49.`
        : `${lm34} - ${contributiDeducibiliEffettivi} (calcolo sugli importi arrotondati, come nel modello).`,
    },
    {
      rigo: 'LM38',
      colonna: 1,
      descrizione: 'Reddito imponibile (al netto delle perdite)',
      valore: lm36,
      nota: 'L\'app non gestisce perdite pregresse: coincide con LM36.',
    },
    {
      rigo: 'LM39',
      colonna: 2,
      descrizione: 'Imposta sostitutiva',
      valore: lm39,
      nota: `${lm36} × ${etichettaAliquota}%, sugli importi arrotondati del modello.`,
    },
    {
      rigo: 'LM42',
      colonna: 1,
      descrizione: 'Differenza (imposta sostitutiva al netto di crediti e ritenute)',
      valore: lm39,
      nota: 'LM11 + LM39 - LM40 col. 41 - LM41. L\'app non gestisce regime di vantaggio (LM11), crediti d\'imposta (LM40) e ritenute (LM41): coincide con LM39.',
    },
    {
      rigo: 'LM45',
      colonna: 2,
      descrizione: 'Acconti versati',
      valore: lm45,
      nota: '1° + 2° acconto imposta sostitutiva versati per l\'anno (codici tributo 1790 e 1791 del F24).',
    },
    {
      rigo: 'LM46',
      colonna: 1,
      descrizione: 'Imposta a debito (saldo)',
      valore: lm46,
      nota: 'LM42 - LM43 + LM44 - LM45 col. 2, se positivo (LM43 e LM44 a zero: l\'app non gestisce le eccedenze della precedente dichiarazione). Da versare a saldo e da riportare in RX31 col. 1.',
    },
    {
      rigo: 'LM47',
      colonna: 1,
      descrizione: 'Imposta a credito',
      valore: lm47,
      nota: 'Risultato negativo di LM42 - LM43 + LM44 - LM45 col. 2, in valore assoluto (LM43 e LM44 a zero). A credito, da riportare in RX31 col. 2.',
      ...(lm47 > 0 ? { credito: 'imposta' as const } : {}),
    },
    ...campiRX31(lm47, input.anni[anno]?.destinazioneCrediti?.imposta),
  ]

  // ── Contributi previdenziali: riepilogo della deduzione ──────────────────
  // La parte di contributi versati che supera il reddito del forfettario non
  // trova capienza (LM35 col. 2 ≤ LM34 col. 3): l'eccedenza si indica in LM49 e
  // si può dedurre dal reddito complessivo (art. 10 TUIR) riportandola nel rigo
  // RP21 del quadro RP — solo se si hanno altri redditi IRPEF. NB: questo NON è il caso dei contributi versati
  // in più del dovuto (es. acconti sul minimale poi ridotti al 35%), che sono
  // un credito INPS gestito nel cassetto previdenziale, fuori dalla dichiarazione.
  const contributiSenzaCapienza = Math.max(0, lm35 - lm34)
  const quadroRS: CampoDichiarazione[] = [
    {
      rigo: 'LM35',
      colonna: 2,
      descrizione: 'Contributi previdenziali che trovano capienza nel reddito',
      valore: contributiDeducibiliEffettivi,
      nota:
        `Contributi INPS pagati nel ${anno} per cassa (dalla scheda ${anno}), dedotti dal reddito ` +
        'forfettario (max = reddito lordo).',
    },
    {
      rigo: 'LM49',
      descrizione: 'Eccedenza contributi senza capienza nel reddito forfettario',
      valore: contributiSenzaCapienza,
      nota: contributiSenzaCapienza > 0
        ? 'LM35 col. 1 - LM35 col. 2. L\'eccedenza è deducibile dal reddito complessivo (art. 10 TUIR) e va riportata nel rigo RP21 del quadro RP, se hai altri redditi IRPEF.'
        : 'Nessun contributo eccede il reddito: tutto dedotto in LM35 col. 2.',
    },
    {
      rigo: 'RS375–382',
      descrizione: 'Obblighi informativi forfettari',
      valore: 'da compilare',
      nota: 'Obbligatorio uno dei due: gli elementi conoscitivi se hai dati, altrimenti la casella RS382 "assenza di dati". Per le imprese: RS375 numero veicoli, RS376 costi merci e servizi, RS377 canoni e noleggi, RS378 carburante. Per il lavoro autonomo: RS381 consumi (telefonia, energia, carburanti). Dati solo informativi: non incidono su imposte o contributi.',
    },
  ]

  return {
    anno,
    moduliLM,
    riepilogoLM,
    quadroRS,
    quadroRRArtComm: generaQuadroRRArtComm(calcoli, anno, input, anagrafica),
    quadroRRSeparata: generaQuadroRRSeparata(calcoli, anno, input),
    haCampiDaCompletare: true, // l'ATECO è sempre da inserire
  }
}

// ---------------------------------------------------------------------------
// Quadro RR — sezione I (artigiani e commercianti)
// ---------------------------------------------------------------------------

/**
 * Sezione I del quadro RR: un blocco per gestione (artigiani, commercianti)
 * presente nell'anno. Il dovuto viene dal motore di calcolo (fissi sul
 * minimale + eccedenza); il versato dalla lista dettagliata dei versamenti,
 * per COMPETENZA: rate 1ª–3ª versate nell'anno + 4ª rata versata a febbraio
 * dell'anno dopo, acconti eccedenza versati nell'anno + saldo versato l'anno
 * dopo. I crediti del precedente anno (col. 20, 34) sono stimati con lo stesso
 * conto dovuto/versato sull'anno prima, assumendo nessun rimborso chiesto.
 * Compaiono solo i campi con un valore ricavabile: rimborsi e compensazioni
 * F24 (col. 18–19, 21–22, 32–33, 35–36) restano scelte dell'utente, indicate
 * nelle note dei crediti.
 */
/**
 * Codice della colonna 7 "tipo riduzione" (istruzioni Redditi PF 2026,
 * fascicolo 2, quadro RR): A = 50% pensionati ultrasessantacinquenni,
 * C = 35% forfettari, D = 35% forfettari con superamento dei 100.000 € in
 * corso d'anno, E = 50% nuovi iscritti 2025 (art. 1 c. 186 L. 207/2024).
 * La riduzione '50' dell'app non distingue A da E: resta da inserire (null).
 */
const CODICE_TIPO_RIDUZIONE: Record<'35' | '50', string | null> = {
  '35': 'C',
  '50': null,
}

function generaQuadroRRArtComm(
  calcoli: RisultatoCalcolo,
  anno: number,
  input: CalcoloInput,
  anagrafica?: AnagraficaContribuente,
): SezioneRRGestione[] {
  const gestioni = (['artigiani', 'commercianti'] as const).filter((g) =>
    calcoli.dettagliRegimiCalcolati.some((r) => r.tipo === g),
  )
  if (gestioni.length === 0) return []

  // Anno non nel database costanti (proiezione): niente promemoria RR.
  let minimaleReddito: number
  try {
    minimaleReddito = datiFiscaliAnno(anno).minimaleReddito
  } catch {
    return []
  }

  const datiN = input.anni[anno]
  const datiN1 = input.anni[anno + 1]
  // Con entrambe le gestioni nello stesso anno i versamenti tipizzati non
  // distinguono a quale posizione appartengono: si lascia all'utente.
  const piuGestioni = gestioni.length > 1
  const destEcc = datiN?.destinazioneCrediti?.eccArtComm

  return gestioni.map((gestione) => {
    // Due gestioni = due quadri RR distinti (istruzioni quadro RR sez. I): in
    // ciascuno il titolare è nel rigo RR2.
    const rigo = 'RR2'
    const periodi = calcoli.dettagliRegimiCalcolati.filter((r) => r.tipo === gestione)
    const mesi = periodi.reduce((s, r) => s + r.mesiRegime, 0)
    const meseDal = Math.min(...periodi.map((r) => r.meseInizio))
    const meseAl = Math.max(...periodi.map((r) => r.meseFine))
    const reddito = periodi.reduce((s, r) => s + r.imponibileLordoRegime, 0)

    const { maternitaMensile } = contributoFissoAnno(anno, gestione)
    const maternita = maternitaMensile * mesi
    const fissi = periodi.reduce((s, r) => s + r.contributiFissiRegime, 0)
    const ivsMinimale = fissi - maternita
    const minimaleProporz = (minimaleReddito * mesi) / 12
    // Eccedenza calcolata per periodo (minimale rapportato ai mesi di ciascuno),
    // come fa il motore, poi sommata sulla gestione.
    const redditoEccedente = periodi.reduce(
      (s, r) => s + Math.max(0, Math.round(r.imponibileLordoRegime) - (minimaleReddito * r.mesiRegime) / 12),
      0,
    )
    const eccedenzaDovuta = periodi.reduce((s, r) => s + r.contributiEccedenzaRegime, 0)
    const riduzione = periodi
      .map((r) => r.riduzioneContributi)
      .find((x): x is '35' | '50' => x !== 'nessuna')

    const notaVersatiMancanti = piuGestioni
      ? 'Anno con entrambe le gestioni: i versamenti inseriti non distinguono artigiani da commercianti, ripartiscili a mano.'
      : 'Ricavabile solo dalla lista dettagliata dei versamenti (non dalla cifra unica).'
    const rate123 = piuGestioni ? null : versatiDaDettaglio(datiN, ['fissi-1', 'fissi-2', 'fissi-3'])
    const versatiMinimale =
      rate123 === null ? null : rate123 + (versatiDaDettaglio(datiN1, ['fissi-4-prec']) ?? 0)
    const accontiEcc = piuGestioni ? null : versatiDaDettaglio(datiN, ['ecc-acconto-1', 'ecc-acconto-2'])
    const versatiEccedenza =
      accontiEcc === null ? null : accontiEcc + (versatiDaDettaglio(datiN1, ['ecc-saldo']) ?? 0)

    // Codice INPS della posizione (17 cifre): stessa struttura della codeline
    // F24 con rata 6 (a percentuale) e importo 0 — verificato su dato reale.
    const codiceInps = anagrafica && /^\d{8}$/.test(anagrafica.matricolaInps)
      ? generaCodeline({
          matricola: anagrafica.matricolaInps,
          anno,
          codiceSoggetto: anagrafica.codiceSoggettoInps,
          rata: 6,
          importoEuro: 0,
          sap: anagrafica.sedeInps || undefined,
        })
      : null

    // Crediti dell'anno precedente (col. 20 e 34): stesso conto dovuto/versato
    // fatto sull'anno prima, possibile se quell'anno aveva una sola gestione
    // Art/Comm e versamenti in modalità dettaglio.
    const datiNm1 = input.anni[anno - 1]
    const periodiPrec = calcoli.datiAnnoPrecedente.dettagliRegimiCalcolati.filter((r) => r.tipo === gestione)
    const gestioniPrec = new Set(
      calcoli.datiAnnoPrecedente.dettagliRegimiCalcolati.filter((r) => r.tipo !== 'separata').map((r) => r.tipo),
    )
    let creditoPrecMinimale = 0
    let creditoPrecEccedenza = 0
    if (gestioniPrec.size === 1 && gestioniPrec.has(gestione)) {
      const dovutoMinPrec = periodiPrec.reduce((s, r) => s + r.contributiFissiRegime, 0)
      const dovutoEccPrec = periodiPrec.reduce((s, r) => s + r.contributiEccedenzaRegime, 0)
      const rate123Prec = versatiDaDettaglio(datiNm1, ['fissi-1', 'fissi-2', 'fissi-3'])
      const versatiMinPrec =
        rate123Prec === null ? null : rate123Prec + (versatiDaDettaglio(datiN, ['fissi-4-prec']) ?? 0)
      const accontiEccPrec = versatiDaDettaglio(datiNm1, ['ecc-acconto-1', 'ecc-acconto-2'])
      const versatiEccPrec =
        accontiEccPrec === null ? null : accontiEccPrec + (versatiDaDettaglio(datiN, ['ecc-saldo']) ?? 0)
      if (versatiMinPrec !== null) creditoPrecMinimale = Math.max(0, eu(versatiMinPrec) - eu(dovutoMinPrec))
      if (versatiEccPrec !== null) creditoPrecEccedenza = Math.max(0, eu(versatiEccPrec) - eu(dovutoEccPrec))
    }

    const campi: CampoDichiarazione[] = []

    if (anagrafica?.matricolaInps) {
      campi.push({
        rigo: 'RR1',
        colonna: 1,
        descrizione: 'Codice azienda INPS',
        valore: `${anagrafica.matricolaInps} + 2 caratteri di controllo`,
        nota: 'Matricola azienda (8 cifre) seguita dai 2 caratteri di controllo alfabetici: dal cassetto previdenziale INPS.',
      })
    }
    if (anagrafica?.codiceSoggettoInps === '10') {
      campi.push({
        rigo,
        descrizione: 'Tipologia iscritto',
        valore: '1 (titolare)',
        nota: 'Dedotta dal codice soggetto INPS 10 in anagrafica.',
      })
    }
    if (anagrafica?.codiceFiscale) {
      campi.push({ rigo, colonna: 1, descrizione: 'Codice fiscale', valore: anagrafica.codiceFiscale })
    }
    if (codiceInps) {
      campi.push({
        rigo,
        colonna: 2,
        descrizione: 'Codice INPS',
        valore: codiceInps,
        nota: 'Ricostruito con l\'algoritmo ufficiale della codeline (circolare INPS 123/1998) da matricola, anno, soggetto e sede: confrontalo col dato del cassetto previdenziale.',
      })
    }

    campi.push(
      {
        rigo,
        colonna: 3,
        descrizione: 'Reddito d\'impresa',
        valore: eu(reddito),
        nota: 'Totale dei redditi d\'impresa dell\'anno: per i forfettari è il reddito del quadro LM (rigo LM34), da indicare anche se sotto il minimale. I controlli ufficiali lo ricavano dal quadro LM: compila prima quello, altrimenti il software si aspetta 0.',
      },
      {
        rigo,
        colonna: 4,
        descrizione: 'Periodo di imposizione contributiva (col. 4–5)',
        valore: `da ${meseDal} a ${meseAl}`,
        nota: 'Mesi di attività della gestione nell\'anno.',
      },
    )

    if (riduzione) {
      const codice = CODICE_TIPO_RIDUZIONE[riduzione]
      campi.push(
        {
          rigo,
          colonna: 7,
          descrizione: 'Tipo riduzione',
          valore: codice ?? 'da inserire',
          nota: codice
            ? `Codice della riduzione ${riduzione}% forfettari (art. 1 c. 77–84 L. 190/2014), dalle istruzioni ufficiali. Se in corso d'anno hai superato i 100.000 € di ricavi, il codice è D.`
            : `Riduzione ${riduzione}% attiva: indica A se sei pensionato ultrasessantacinquenne (art. 59 c. 15 L. 449/97) o E se nuovo iscritto (art. 1 c. 186 L. 207/2024) — vedi istruzioni dell'anno.`,
        },
        {
          rigo,
          colonna: 8,
          descrizione: 'Periodo riduzione (col. 8–9)',
          valore: `da ${meseDal} a ${meseAl}`,
          nota: 'Mesi in cui la riduzione è stata attiva.',
        },
      )
    }

    campi.push(
      {
        rigo,
        colonna: 10,
        descrizione: 'Reddito minimale',
        valore: eu(minimaleProporz),
        nota: mesi === 12
          ? `Minimale annuo ${eu(minimaleReddito)} (${anno}).`
          : `Minimale annuo ${eu(minimaleReddito)} rapportato a ${mesi} mesi.`,
      },
      {
        rigo,
        colonna: 11,
        descrizione: 'Contributi IVS dovuti sul reddito minimale',
        valore: eu(ivsMinimale),
        nota: `Quota IVS dei contributi fissi${riduzione ? ` con riduzione ${riduzione}%` : ''} (${mesi} mesi), esclusa maternità.`,
      },
      {
        rigo,
        colonna: 12,
        descrizione: 'Contributi maternità',
        valore: eu(maternita),
        nota: `${maternitaMensile.toFixed(2).replace('.', ',')} al mese × ${mesi} mesi (non riducibile).`,
      },
      {
        rigo,
        colonna: 14,
        descrizione: 'Contributi versati sul minimale',
        valore: versatiMinimale === null ? 'da inserire' : eu(versatiMinimale),
        nota: versatiMinimale === null
          ? notaVersatiMancanti
          : `Rate fisse 1ª–3ª versate nel ${anno} + 4ª rata versata a febbraio ${anno + 1} (dai versamenti inseriti in quell'anno).`,
      },
    )

    if (versatiMinimale !== null) {
      const diff = eu(ivsMinimale) + eu(maternita) - eu(versatiMinimale)
      campi.push(diff >= 0
        ? {
            rigo,
            colonna: 16,
            descrizione: 'Contributo a debito sul reddito minimale',
            valore: diff,
            nota: 'Formula ufficiale: col. 11 + 12 + 13 − 14 − 15 (qui 13 e 15 valgono zero). Da versare col saldo.',
          }
        : {
            rigo,
            colonna: 17,
            descrizione: 'Contributo a credito sul reddito minimale',
            valore: -diff,
            nota: destEcc
              ? 'Col. 14 − col. 11 − col. 12. Destinazione scelta nei dati, riportata nelle col. 18–19.'
              : 'Col. 14 − col. 11 − col. 12. Decidi tu la destinazione: rimborso (col. 18), compensazione in F24 (col. 19) o nulla per lasciarlo in autoconguaglio INPS.',
            credito: 'eccArtComm',
          })
      if (diff < 0) {
        campi.push(
          ...campoDestinazioneContributi(rigo, destEcc, { rimborso: 18, compensazione: 19 }, -diff, anno, 'sul minimale'),
        )
      }
    }

    if (creditoPrecMinimale > 0) {
      campi.push({
        rigo,
        colonna: 20,
        descrizione: 'Credito del precedente anno',
        valore: creditoPrecMinimale,
        nota: `Versato oltre il dovuto sulle rate fisse ${anno - 1} (dai tuoi versamenti). Ufficialmente la col. 20 riprende la col. 19 del quadro RR dell'anno scorso (credito destinato alla compensazione): verifica che coincida. Quanto già compensato in F24 va in col. 21, il residuo in col. 22.`,
      })
    }

    campi.push(
      {
        rigo,
        colonna: 24,
        descrizione: 'Reddito eccedente il minimale',
        valore: eu(redditoEccedente),
        nota: 'Reddito d\'impresa oltre il minimale (rapportato ai mesi di attività).',
      },
      {
        rigo,
        colonna: 25,
        descrizione: 'Contributo IVS dovuto sul reddito che eccede il minimale',
        valore: eu(eccedenzaDovuta),
        nota: `Aliquota della gestione sull'eccedenza${riduzione ? `, con riduzione ${riduzione}%` : ''} (seconda fascia +1% oltre soglia).`,
      },
      {
        rigo,
        colonna: 27,
        descrizione: 'Contributi versati sul reddito che eccede il minimale',
        valore: versatiEccedenza === null ? 'da inserire' : eu(versatiEccedenza),
        nota: versatiEccedenza === null
          ? notaVersatiMancanti
          : `Acconti eccedenza versati nel ${anno} + saldo versato nel ${anno + 1} (dai versamenti inseriti in quell'anno).`,
      },
    )

    if (versatiEccedenza !== null) {
      const diff = eu(eccedenzaDovuta) - eu(versatiEccedenza)
      campi.push(diff >= 0
        ? {
            rigo,
            colonna: 29,
            descrizione: 'Contributo a debito sul reddito che eccede il minimale',
            valore: diff,
            nota: 'Formula ufficiale: col. 25 + 26 − 27 − 28 (qui 26 e 28 valgono zero). Da versare col saldo. Attenzione: la col. 28 è per contributi compensati con crediti previdenziali senza F24, non per il debito.',
          }
        : {
            rigo,
            colonna: 30,
            descrizione: 'Contributo a credito sul reddito che eccede il minimale',
            valore: -diff,
            nota: destEcc
              ? 'Col. 27 − col. 25: acconti versati oltre il dovuto. Destinazione scelta nei dati, riportata nelle col. 32–33.'
              : 'Col. 27 − col. 25: acconti versati oltre il dovuto. Decidi tu la destinazione: rimborso (col. 32), compensazione in F24 (col. 33) o nulla per lasciarlo in autoconguaglio INPS.',
            credito: 'eccArtComm',
          })
      if (diff < 0) {
        campi.push(
          ...campoDestinazioneContributi(rigo, destEcc, { rimborso: 32, compensazione: 33 }, -diff, anno, "sull'eccedenza"),
        )
      }
    }

    if (creditoPrecEccedenza > 0) {
      campi.push({
        rigo,
        colonna: 34,
        descrizione: 'Credito del precedente anno',
        valore: creditoPrecEccedenza,
        nota: `Versato oltre il dovuto sull'eccedenza ${anno - 1} (acconti + saldo, dai tuoi versamenti). Ufficialmente la col. 34 riprende la col. 33 del quadro RR dell'anno scorso (credito destinato alla compensazione): verifica che coincida. Quanto già compensato in F24 va in col. 35, il residuo in col. 36.`,
      })
    }

    return { rigo, gestione, campi }
  })
}

// ---------------------------------------------------------------------------
// Quadro RR — sezione II (gestione separata)
// ---------------------------------------------------------------------------

/**
 * Sezione II del quadro RR per i periodi in gestione separata: reddito
 * imponibile, contributo dovuto, acconti versati e saldo a debito/credito.
 * I numeri di colonna variano tra le annualità del modello, quindi si indica
 * solo il rigo.
 */
function generaQuadroRRSeparata(
  calcoli: RisultatoCalcolo,
  anno: number,
  input: CalcoloInput,
): CampoDichiarazione[] {
  const periodi = calcoli.dettagliRegimiCalcolati.filter((r) => r.tipo === 'separata')
  const reddito = periodi.reduce((s, r) => s + r.imponibileLordoRegime, 0)
  if (periodi.length === 0 || reddito <= 0) return []

  const aliquota = periodi[0].aliquotaContributi
  const dovuto = calcoli.totaleContributiSeparata
  const acconti = versatiDaDettaglio(input.anni[anno], TIPI_ACCONTO.gs)
  const destGs = input.anni[anno]?.destinazioneCrediti?.gs

  const campi: CampoDichiarazione[] = [
    {
      rigo: 'RR5',
      descrizione: 'Reddito imponibile gestione separata',
      valore: eu(reddito),
      nota: 'Reddito forfettario lordo dei periodi in gestione separata (rigo LM34).',
    },
    {
      rigo: 'RR5',
      descrizione: 'Contributo dovuto',
      valore: eu(dovuto),
      nota: `${eu(reddito)} × ${aliquota}%.`,
    },
    {
      rigo: 'RR5',
      descrizione: 'Acconti versati',
      valore: acconti === null ? 'da inserire' : eu(acconti),
      nota: acconti === null
        ? 'Ricavabile solo dalla lista dettagliata dei versamenti (non dalla cifra unica).'
        : `Solo i due acconti di competenza ${anno} versati nel ${anno} (giugno + novembre), dalla ` +
          `scheda ${anno}. Qui il quadro RR ragiona per competenza, quindi la cifra è più bassa di ` +
          `LM35, che per cassa somma anche il saldo della competenza ${anno - 1} pagato nel ${anno}.`,
    },
  ]

  if (acconti !== null) {
    const diff = eu(dovuto) - eu(acconti)
    campi.push(diff >= 0
      ? {
          rigo: 'RR7',
          descrizione: 'Contributo a debito',
          valore: diff,
          nota: 'Contributo dovuto − acconti versati: da versare col saldo.',
        }
      : {
          rigo: 'RR8',
          descrizione: 'Contributo a credito',
          valore: -diff,
          nota: destGs
            ? 'Acconti versati − contributo dovuto. Destinazione scelta nei dati, riportata in RR8 col. 2–3.'
            : 'Acconti versati − contributo dovuto: a rimborso, in compensazione F24 o in autoconguaglio.',
          credito: 'gs',
        })
    if (diff < 0) {
      campi.push(
        ...campoDestinazioneContributi('RR8', destGs, { rimborso: 3, compensazione: 2 }, -diff, anno, 'gestione separata'),
      )
    }
  }

  return campi
}

/** Vero se ci sono dati sufficienti per mostrare i righi (almeno un regime con fatturato). */
export function haDatiPerDichiarazione(calcoli: RisultatoCalcolo): boolean {
  return calcoli.dettagliRegimiCalcolati.some((r) => r.fatturato > 0)
}
