import type { ParseXml } from '@/data/importFatture'

/**
 * Parser XML minimale per i test, che girano in Node dove non esiste DOMParser.
 * Espone solo la parte di DOM usata da importFatture (documentElement,
 * childNodes, nodeType, nodeName, localName, textContent). Gestisce elementi,
 * testo, CDATA, commenti, dichiarazioni ed entità base; un XML non ben formato
 * (tag non chiuso o in eccesso) lancia, come farebbe un parser reale.
 */
interface NodoProva {
  nodeType: 1 | 3
  nodeName: string
  localName: string
  childNodes: NodoProva[]
  data: string
  readonly textContent: string
}

const decodifica = (s: string): string =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

function nodo(nome: string, tipo: 1 | 3 = 1, data = ''): NodoProva {
  const n: NodoProva = {
    nodeType: tipo,
    nodeName: nome,
    localName: nome.replace(/^.*:/, ''),
    childNodes: [],
    data,
    get textContent(): string {
      return tipo === 3 ? this.data : this.childNodes.map((c) => c.textContent).join('')
    },
  }
  return n
}

export const parseXmlDiProva: ParseXml = (src) => {
  const radice = nodo('#document')
  const pila: NodoProva[] = [radice]
  let i = 0
  while (i < src.length) {
    if (src.startsWith('<?', i)) i = src.indexOf('?>', i) + 2
    else if (src.startsWith('<!--', i)) i = src.indexOf('-->', i) + 3
    else if (src.startsWith('<![CDATA[', i)) {
      const fine = src.indexOf(']]>', i)
      pila[pila.length - 1].childNodes.push(nodo('#text', 3, src.slice(i + 9, fine)))
      i = fine + 3
    } else if (src.startsWith('</', i)) {
      const nome = src.slice(i + 2, src.indexOf('>', i)).trim()
      if (pila.length < 2 || pila[pila.length - 1].nodeName !== nome) throw new Error(`Tag di chiusura inatteso: ${nome}`)
      pila.pop()
      i = src.indexOf('>', i) + 1
    } else if (src[i] === '<') {
      const fine = src.indexOf('>', i)
      if (fine === -1) throw new Error('Tag non terminato')
      const grezzo = src.slice(i + 1, fine)
      const autochiuso = grezzo.endsWith('/')
      const el = nodo(grezzo.replace(/\/$/, '').trim().split(/\s+/)[0])
      pila[pila.length - 1].childNodes.push(el)
      if (!autochiuso) pila.push(el)
      i = fine + 1
    } else {
      const fine = src.indexOf('<', i)
      const testo = src.slice(i, fine === -1 ? undefined : fine)
      if (testo.trim() !== '') pila[pila.length - 1].childNodes.push(nodo('#text', 3, decodifica(testo)))
      i = fine === -1 ? src.length : fine
    }
  }
  if (pila.length !== 1) throw new Error('Tag non chiuso')
  const documentElement = radice.childNodes.find((c) => c.nodeType === 1)
  if (!documentElement) throw new Error('Documento vuoto')
  return { documentElement } as unknown as Document
}
