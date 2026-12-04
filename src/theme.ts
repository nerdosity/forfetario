/**
 * Tema centralizzato dell'applicazione.
 *
 * Raccoglie le combinazioni di classi Tailwind ricorrenti che NON sono già
 * coperte dai componenti Flowbite (shell, KPI, card, righe riepilogo…).
 * Per i controlli (input, select, bottoni, tabelle, modali) si usano
 * direttamente i componenti di flowbite-react.
 */

export const theme = {
  // --- App shell (barra brand piena + nav orizzontale) ---
  appBg: 'min-h-screen bg-slate-50',
  topbar: 'bg-blue-600',
  topbarInner: 'mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4',
  brand: 'flex items-center gap-2.5',
  brandMark: 'inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/20',
  brandTitle: 'text-base font-semibold tracking-tight text-white leading-none sm:text-lg',
  topbarYear: 'flex items-center gap-2 text-sm text-white/90',
  navbar: 'sticky top-0 z-30 border-b border-slate-200 bg-white shadow-sm',
  // Su mobile la nav scorre orizzontalmente invece di traboccare
  navbarInner: 'mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-2 sm:px-6',
  navItem:
    'inline-flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-3 text-sm font-medium ' +
    'text-slate-500 transition-colors hover:text-slate-800 sm:px-4 sm:py-4',
  navItemActive: 'border-blue-600 text-blue-700',
  breadcrumb: 'flex items-center gap-1.5 text-sm text-slate-400',
  breadcrumbCurrent: 'text-slate-700 font-medium',
  shell: 'mx-auto max-w-7xl px-4 py-4 space-y-4 sm:px-6 sm:py-6 sm:space-y-6',
  pageTitle: 'text-xl font-semibold tracking-tight text-blue-700 sm:text-2xl',

  // --- Piè di pagina (avvertenza + link) ---
  footer: 'mx-auto max-w-7xl space-y-1.5 border-t border-slate-200 px-4 py-6 text-xs leading-relaxed text-slate-500 sm:px-6',
  footerLinks: 'flex flex-wrap items-center gap-x-2 gap-y-1',
  footerLink: 'font-medium text-blue-600 underline-offset-2 transition-colors hover:text-blue-800 hover:underline',

  // --- Pagina dei termini (testo continuo in una card) ---
  prose: 'space-y-6 text-sm leading-relaxed text-slate-700',
  proseSection: 'space-y-2',
  proseLink: 'font-medium text-blue-600 underline underline-offset-2 transition-colors hover:text-blue-800',

  // --- KPI (tiles piene) ---
  kpiStrip: 'grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4',
  kpiTile: 'flex flex-col items-center justify-center rounded-xl px-3 py-4 text-center text-white shadow-sm sm:px-4 sm:py-6',
  kpiTileValue: 'text-lg font-bold tabular-nums tracking-tight leading-none sm:text-2xl',
  kpiTileLabel: 'mt-1.5 text-xs font-medium text-white/90 sm:mt-2 sm:text-sm',
  kpiTileCaption: 'mt-0.5 text-xs text-white/70',

  // --- Card / sezioni ---
  card: 'bg-white rounded-xl border border-slate-200 p-4 shadow-sm sm:p-6',
  // Badge tondo per l'icona nell'intestazione delle card (colore via intent.badge)
  cardIconBadge: 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
  cardCompact: 'bg-white rounded-lg border border-slate-200 p-4',
  // Sezione "piatta": raggruppa contenuti senza bordo/sfondo, per non annidare scatole.
  sectionFlat: 'space-y-3',
  // Mini-card interna senza bordo, solo sfondo tenue: usata per i periodi.
  cardInner: 'bg-slate-50 rounded-lg p-3 space-y-2',
  groupLabel: 'text-xs font-semibold text-slate-500 uppercase tracking-wide',

  // --- Tipografia ---
  h2: 'text-xl font-semibold text-slate-900',
  h3: 'text-base font-semibold text-slate-800',
  labelSmall: 'block text-xs font-medium text-slate-600',
  helpText: 'text-xs text-slate-500',
  // Blocco di testo preformattato (specifica di importazione, esempi JSON)
  codeBlock: 'max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800',
  // Link inline per applicare un valore suggerito a un campo
  btnSuggerimento: 'text-xs font-medium text-blue-600 underline-offset-2 transition-colors hover:text-blue-800 hover:underline',

  // --- Blocco richiudibile (es. fatture importate) ---
  collapseTrigger: 'flex min-w-0 items-center gap-1.5 text-left text-sm font-semibold text-slate-800 hover:text-blue-700',
  collapseBody: 'mt-3 space-y-3',
  // Barra di azioni sotto una tabella o un riepilogo
  actionBar: 'flex flex-wrap items-center gap-2',
  // Conferma in pagina di un'azione distruttiva (al posto del dialog del browser)
  confirmInline: 'flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700',
  // Celle numeriche di tabella e riga di totale
  cellNumero: 'text-right tabular-nums whitespace-nowrap',
  tableTotalRow: 'border-t border-slate-200 bg-slate-50 font-semibold',
  // Scelta a opzioni affiancate (es. destinazione di un credito)
  choiceGroup: 'inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white text-xs',
  choiceItem: 'border-r border-slate-200 px-2.5 py-1 font-medium text-slate-600 transition-colors last:border-r-0 hover:bg-slate-50',
  choiceItemActive: 'bg-blue-50 text-blue-700 hover:bg-blue-50',
  // Etichetta breve su una riga di tabella (es. nota di credito)
  tagInline: 'inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600',
  // Messaggi di esito di un'azione
  feedbackOk: 'text-xs text-emerald-700',
  feedbackWarn: 'text-xs text-amber-700',

  // --- Bottoni icona (azioni inline nei card) ---
  btnIcon: 'inline-flex items-center justify-center rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700',
  btnIconDanger: 'inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600',
  // Bottone icona con bordo, per azioni evidenti nelle tabelle (es. rateazione)
  btnIconOutline:
    'inline-flex items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-500 ' +
    'transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600',
  btnIconOutlineActive:
    'inline-flex items-center justify-center rounded-md border border-blue-300 bg-blue-50 p-1.5 text-blue-600 ' +
    'transition-colors hover:bg-blue-100',

  // --- Sezione di form con intestazione (dentro il modal anno) ---
  formSection: 'space-y-3',
  formSectionTitle: 'flex items-center gap-2 text-sm font-semibold text-slate-800',

  // --- Righe riepilogo ---
  row: 'flex items-center justify-between text-sm',
  rowLabel: 'text-slate-600',
  rowValue: 'font-medium text-slate-900',
  rowTotal: 'flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-semibold',

  // --- Evidenze numeriche ---
  metricValue: 'text-lg font-bold tabular-nums',
  metricLabel: 'text-xs text-slate-500',
  highlightBox: 'rounded-lg bg-slate-50 p-4 text-center border border-slate-200',

  // --- Diagramma di flusso (Sankey) ---
  // Il wrapper scorre DENTRO di sé come le tabelle (vedi tableTheme.root.wrapper):
  // su schermi stretti il diagramma non spinge la pagina in orizzontale.
  flowWrap: 'relative max-w-full overflow-x-auto overflow-y-hidden',
  // min-w garantisce leggibilità delle etichette anche sotto i 400px di viewport
  flowSvg: 'block h-auto w-full min-w-[560px]',
  flowHeader: 'mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1',
  flowCaption: 'text-xs text-slate-400',
  flowEmpty: 'rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500',
  // Legenda testuale sotto il diagramma: i valori restano leggibili senza colore
  flowLegend: 'mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3',
  flowLegendItem: 'flex items-center gap-1.5 text-xs text-slate-600',
  flowLegendDot: 'inline-flex h-2 w-2 shrink-0 rounded-full',
  flowLegendValore: 'font-medium tabular-nums text-slate-800',
  flowLegendQuota: 'tabular-nums text-slate-400',

  // --- Evidenziazione al passaggio del mouse / focus da tastiera ---
  // Si agisce SOLO su opacity: nessuna geometria cambia, quindi nessun reflow
  // e nessun layout shift. `motion-reduce:transition-none` disattiva la
  // transizione quando l'utente chiede meno animazioni (prefers-reduced-motion):
  // l'evidenziazione resta, diventa istantanea.
  flowInterattivo:
    'cursor-pointer transition-opacity duration-200 ease-out outline-none motion-reduce:transition-none ' +
    'focus-visible:opacity-100 [&:focus-visible]:[stroke:currentColor] [&:focus-visible]:[stroke-width:1.5]',
  // Stati di evidenziazione: l'elemento correlato resta pieno, gli altri sbiadiscono.
  flowAttenuato: 'opacity-25',
  flowEvidenziato: 'opacity-100',
  // Le etichette non si attenuano mai: il testo è sempre leggibile, così
  // l'evidenziazione non è l'unico veicolo dell'informazione.
  flowEtichetta: 'pointer-events-none',
  flowNome: 'fill-current text-[11px] font-medium',
  flowValore: 'fill-current text-[11px] tabular-nums opacity-80',
} as const

/**
 * Override del tema Flowbite per `<Table>`. Neutralizza lo "shadow" assoluto a
 * piena dimensione (che, dentro colonne strette, genera barre di scorrimento
 * spurie) e riduce il padding delle celle da px-6 a px-3 così la tabella sta
 * nello spazio disponibile senza scroll. Passare con `theme={tableTheme}`.
 */
/** Elenco di avvisi di coerenza (non bloccanti) sotto un campo. */
export const avvisiTheme = {
  lista: 'mt-2 space-y-1',
  voce: 'flex items-start gap-2 text-xs text-amber-700',
  voceConAzione: 'flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-700',
  icona: 'mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600',
} as const

export const tableTheme = {
  // wrapper: overflow-x-auto + max-w-full così una tabella più larga della
  // colonna scorre DENTRO di sé, senza spingere la pagina (niente scroll
  // orizzontale del body su mobile). overflow-y-hidden esplicito perché con
  // overflow-x auto l'asse y diventerebbe anch'esso auto (spec CSS) e ogni
  // sbordo verticale (es. la bolla di un tooltip su hover) farebbe comparire
  // una barra di scorrimento verticale spuria.
  root: { shadow: 'hidden', wrapper: 'relative max-w-full overflow-x-auto overflow-y-hidden' },
  body: { cell: { base: 'px-3 py-2.5 align-top' } },
  head: { cell: { base: 'bg-slate-50 px-3 py-2' } },
} as const

/**
 * Accenti di colore semantici, riutilizzati per icone, importi e bordi.
 * Mappa un "intent" alle relative classi così i componenti non hardcodano colori.
 */
export const intent = {
  neutral: { text: 'text-slate-700', icon: 'text-slate-500', amount: 'text-slate-900', badge: 'bg-slate-100 text-slate-600' },
  income: { text: 'text-emerald-700', icon: 'text-emerald-600', amount: 'text-emerald-700', badge: 'bg-emerald-100 text-emerald-700' },
  cost: { text: 'text-red-700', icon: 'text-red-600', amount: 'text-red-700', badge: 'bg-red-100 text-red-700' },
  warning: { text: 'text-amber-700', icon: 'text-amber-600', amount: 'text-amber-700', badge: 'bg-amber-100 text-amber-700' },
  info: { text: 'text-blue-700', icon: 'text-blue-600', amount: 'text-blue-700', badge: 'bg-blue-100 text-blue-700' },
} as const

export type Intent = keyof typeof intent

/**
 * Colori del diagramma di flusso, per le cinque voci del percorso del fatturato.
 * Dentro l'SVG servono classi `fill-*` (nodi e nastri) e `text-*` (etichette),
 * più un `bg-*` per il pallino della legenda. Le tonalità riprendono gli accenti
 * `intent`: neutro = slate, imponibile = blue/info, contributi = amber/warning,
 * imposta = red/cost, netto = emerald/income.
 */
export const flowColore = {
  neutro: { nodo: 'fill-slate-400', nastro: 'fill-slate-300', testo: 'text-slate-500', dot: 'bg-slate-400' },
  imponibile: { nodo: 'fill-blue-500', nastro: 'fill-blue-300', testo: 'text-blue-700', dot: 'bg-blue-500' },
  contributi: { nodo: 'fill-amber-500', nastro: 'fill-amber-300', testo: 'text-amber-700', dot: 'bg-amber-500' },
  imposta: { nodo: 'fill-red-500', nastro: 'fill-red-300', testo: 'text-red-700', dot: 'bg-red-500' },
  netto: { nodo: 'fill-emerald-500', nastro: 'fill-emerald-300', testo: 'text-emerald-700', dot: 'bg-emerald-500' },
} as const

/**
 * Superfici colorate (sfondo + bordo + testo) per blocchi evidenziati,
 * es. la metrica chiave. Tonalità tenui coerenti con gli accenti `intent`.
 */
export const intentSurface = {
  neutral: { bg: 'bg-slate-50', border: 'border-slate-200', text: 'text-slate-900', label: 'text-slate-500' },
  income: { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700', label: 'text-emerald-600' },
  cost: { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', label: 'text-red-600' },
  warning: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', label: 'text-amber-600' },
  info: { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', label: 'text-blue-600' },
} as const
