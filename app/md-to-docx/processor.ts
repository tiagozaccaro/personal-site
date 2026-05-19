export type Processor = { use: (plugin: unknown) => { parse: (s: string) => unknown } }
export type MdastNode = { type?: string; value?: string; lang?: string; children?: MdastNode[] }

export function escapeForRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")
}

function xmlEscape(s: string) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

// Lightweight Python tokenizer used as a fallback highlighting strategy.
function tokenizePythonLines(code: string): Array<Array<{ text: string; color?: string }>> {
  const keywords = new Set(
    (
      "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield"
    ).split(/\s+/)
  )
  const builtins = new Set(("print len range dict list set tuple int str float bool super self" ).split(/\s+/))
  const kwColor = "#b48ead"
  const builtinColor = "#88c0d0"
  const strColor = "#a3be8c"
  const commentColor = "#616e88"
  const numColor = "#d08770"
  const decoratorColor = "#81a1c1"

  const lines = String(code ?? "").split(/\r?\n/)
  return lines.map((line) => {
    const tokens: { text: string; color?: string }[] = []
    let i = 0
    while (i < line.length) {
      const rest = line.slice(i)
      // comment
      if (rest.startsWith('#')) {
        tokens.push({ text: rest, color: commentColor })
        break
      }

      // decorator
      const decoratorMatch = rest.match(/^\s*@\w+/)
      if (decoratorMatch) {
        tokens.push({ text: decoratorMatch[0], color: decoratorColor })
        i += decoratorMatch[0].length
        continue
      }

      // triple-quoted strings (approximate)
      if (rest.startsWith('"""') || rest.startsWith("''")) {
        const quote = rest.startsWith('"""') ? '"""' : "'''"
        const endIdx = rest.indexOf(quote, quote.length)
        const sliceEnd = endIdx === -1 ? rest.length : endIdx + quote.length
        tokens.push({ text: rest.slice(0, sliceEnd), color: strColor })
        i += sliceEnd
        continue
      }

      // single-quoted or double-quoted string
      if (rest[0] === '"' || rest[0] === "'") {
        const q = rest[0]
        let j = 1
        let closed = false
        while (j < rest.length) {
          if (rest[j] === "\\") { j += 2; continue }
          if (rest[j] === q) { closed = true; j++; break }
          j++
        }
        tokens.push({ text: rest.slice(0, closed ? j : rest.length), color: strColor })
        i += closed ? j : rest.length
        continue
      }

      // number
      const numMatch = rest.match(/^\d+(?:\.\d+)?/)
      if (numMatch) {
        tokens.push({ text: numMatch[0], color: numColor })
        i += numMatch[0].length
        continue
      }

      // identifier / keyword / builtin
      const idMatch = rest.match(/^[A-Za-z_][A-Za-z_0-9]*/)
      if (idMatch) {
        const id = idMatch[0]
        if (keywords.has(id)) tokens.push({ text: id, color: kwColor })
        else if (builtins.has(id)) tokens.push({ text: id, color: builtinColor })
        else tokens.push({ text: id })
        i += id.length
        continue
      }

      // whitespace
      const wsMatch = rest.match(/^\s+/)
      if (wsMatch) {
        tokens.push({ text: wsMatch[0] })
        i += wsMatch[0].length
        continue
      }

      // other single char
      tokens.push({ text: rest[0] })
      i += 1
    }
    return tokens
  })
}

/**
 * Render code into an SVG string. Tries shiki for highlighting (HTML or tokens),
 * falls back to a simple Python tokenizer when lang is 'python', otherwise plain text.
 */
export async function renderCodeToSvg(code: string, lang?: string) {
  const linesArr = String(code ?? "").replace(/\t/g, "    ").split(/\r?\n/)
  const estCharWidth = 7
  const padding = 16
  const fontSize = 12
  const lineHeight = Math.round(fontSize * 1.4)

  const buildSvg = (tokenLines: Array<Array<{ text: string; color?: string }>>) => {
    const maxLineLength = tokenLines.reduce((m, l) => Math.max(m, l.reduce((mm, t) => mm + t.text.length, 0)), 0)
    const contentWidth = Math.round(maxLineLength * estCharWidth)
    const cardPadding = padding
    const topBarHeight = 34
    const radius = 12
    const widthPx = Math.min(1400, Math.max(320, contentWidth + cardPadding * 2))
    const heightPx = Math.max(60, tokenLines.length * lineHeight + cardPadding * 2 + topBarHeight)

    const cardBg = "#2E3440"
    const topBarBg = "#3B4252"
    const defaultFg = "#D8DEE9"
    const accent = "#A3BE8C"

    const codeGroup = tokenLines
      .map((tokens, i) => {
        const y = cardPadding + topBarHeight + i * lineHeight + fontSize
        const tspans = tokens.map((t) => {
          const colorAttr = t.color ? ` fill=\"${t.color}\"` : ""
          return `<tspan${colorAttr}>${xmlEscape(t.text)}</tspan>`
        }).join("")
        return `<text xml:space=\"preserve\" x=\"${cardPadding}\" y=\"${y}\" font-family=\"ui-monospace, SFMono-Regular, Menlo, Monaco, 'Roboto Mono', 'Courier New', monospace\" font-size=\"${fontSize}px\" fill=\"${defaultFg}\">${tspans}</text>`
      })
      .join("\n")

    const windowDots = `
      <g transform=\"translate(${cardPadding + 12}, ${topBarHeight / 2})\" fill=\"#E06C75\">\n        <circle cx=\"0\" cy=\"0\" r=\"6\" fill=\"#FF5F56\" />\n        <circle cx=\"18\" cy=\"0\" r=\"6\" fill=\"#FFBD2E\" />\n        <circle cx=\"36\" cy=\"0\" r=\"6\" fill=\"#27C93F\" />\n      </g>`

    const langLabel = (lang ?? 'code').toString()
    const langText = `<text x=\"${widthPx - cardPadding}\" y=\"${topBarHeight / 2 + 6}\" font-family=\"ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial\" font-size=\"12px\" fill=\"${defaultFg}\" text-anchor=\"end\">${xmlEscape(langTextFallback(langText ?? langLabel))}</text>`

    // helper to ensure a short label
    function langTextFallback(s: string) { try { return String(s).split(/\s|\//)[0].toUpperCase() } catch { return String(s) } }

    const svg = `<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"${widthPx}\" height=\"${heightPx}\" viewBox=\"0 0 ${widthPx} ${heightPx}\">\n  <defs>\n    <filter id=\"shadow\" x=\"-50%\" y=\"-50%\" width=\"200%\" height=\"200%\">\n      <feDropShadow dx=\"0\" dy=\"6\" stdDeviation=\"12\" flood-color=\"#000000\" flood-opacity=\"0.5\"/>\n    </filter>\n  </defs>\n  <rect x=\"0\" y=\"0\" width=\"${widthPx}\" height=\"${heightPx}\" rx=\"${radius}\" fill=\"${cardBg}\" filter=\"url(#shadow)\" />\n  <rect x=\"0\" y=\"0\" width=\"${widthPx}\" height=\"${topBarHeight}\" rx=\"${radius}\" ry=\"${radius}\" fill=\"${topBarBg}\" />\n  ${windowDots}\n  <g>
    ${codeGroup}
  </g>\n  <text x=\"${widthPx - cardPadding}\" y=\"${topBarHeight / 2 + 6}\" font-family=\"ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial\" font-size=\"12px\" fill=\"${defaultFg}\" text-anchor=\"end\">${xmlEscape(langTextFallback(langLabel))}</text>\n</svg>`

    return svg
  }

  // Attempt to use shiki for highlighted HTML first; extract computed colors
  try {
    const shikiMod = await new Function('return import("shiki")')()
    // Support multiple shiki entry points / API names across versions
    const getHighlighter = (shikiMod as any).getHighlighter ?? (shikiMod as any).createHighlighter ?? (shikiMod as any).createBundledHighlighter ?? (shikiMod as any).getSingletonHighlighter ?? (shikiMod as any).createSingletonHighlighter ?? (shikiMod as any).default?.getHighlighter ?? (shikiMod as any).default?.createHighlighter
    if (typeof getHighlighter === 'function') {
      const highlighter = await (getHighlighter as (opts?: any) => Promise<any>)({ theme: 'nord' })
      const codeToHtml = (highlighter as any).codeToHtml as ((c: string, o?: { lang?: string }) => string) | undefined
      if (typeof codeToHtml === 'function') {
        try {
          const html = codeToHtml(code, { lang: (lang ?? '').toLowerCase() })
          // Create an offscreen container, append to body, measure computed colors
          if (typeof document !== 'undefined') {
            const container = document.createElement('div')
            container.style.position = 'absolute'
            container.style.left = '-9999px'
            container.style.top = '0'
            container.style.visibility = 'hidden'
            container.innerHTML = html
            document.body.appendChild(container)

            try {
              const pre = container.querySelector('pre') ?? container
              const lines: Array<Array<{ text: string; color?: string }>> = [[]]
              function pushText(txt: string, color?: string) {
                const parts = String(txt).split(/\r?\n/)
                for (let i = 0; i < parts.length; i++) {
                  if (i > 0) lines.push([])
                  if (parts[i].length > 0) lines[lines.length - 1].push({ text: parts[i], color })
                }
              }
              function walk(node: Node, inherited?: string) {
                if (node.nodeType === Node.TEXT_NODE) {
                  pushText((node as Text).data, inherited)
                  return
                }
                if (node.nodeType === Node.ELEMENT_NODE) {
                  const el = node as Element
                  const cs = window.getComputedStyle(el)
                  const color = cs && cs.color ? cs.color : inherited
                  if (el.tagName.toLowerCase() === 'br') { lines.push([]); return }
                  for (let i = 0; i < el.childNodes.length; i++) walk(el.childNodes[i], color)
                }
              }
              walk(pre, undefined)
              if (lines.length === 0) lines.push([])
              document.body.removeChild(container)
              return buildSvg(lines)
            } catch (e) {
              try { document.body.removeChild(container) } catch {}
            }
          }
        } catch {
          // fallthrough
        }
      }

      // If tokens API exists, try to use it for precise coloring
      const tokensApi = (highlighter as any).codeToThemedTokens ?? (highlighter as any).codeToThemedLines ?? (highlighter as any).codeToLines ?? (highlighter as any).codeToTokens ?? (highlighter as any).codeToTokensWithThemes
      if (typeof tokensApi === 'function') {
        try {
          const raw = (tokensApi as unknown as ((...args: unknown[]) => unknown))(code, (lang ?? '').toLowerCase()) as unknown
          const normalized = (raw as unknown[]).map((line) =>
            (line as unknown[]).map((tok) => {
              if (tok == null) return { text: '', color: undefined }
              if (typeof tok === 'string') return { text: tok, color: undefined }
              if (typeof (tok as any).content === 'string') return { text: (tok as any).content as string, color: (tok as any).color ?? (tok as any).fg }
              if (Array.isArray(tok) && typeof (tok as any)[0] === 'string') return { text: (tok as any)[0] as string, color: (tok as any)[1] }
              return { text: String(tok), color: undefined }
            })
          ) as Array<Array<{ text: string; color?: string }>>
          return buildSvg(normalized)
        } catch {
          // fallthrough
        }
      }
    }
  } catch {
    // shiki not available
  }

  // If language is python, use simple tokenizer fallback for colors
  const langNormalized = (lang ?? '').toLowerCase().trim()
  if (langNormalized === 'python' || langNormalized.startsWith('py') || langNormalized.includes('python')) {
    return buildSvg(tokenizePythonLines(code))
  }

  // final plain-text fallback
  return buildSvg(linesArr.map((ln) => [{ text: ln }]))
}

/**
 * Convert an SVG string into a PNG data URL when running in a browser.
 * Returns null if conversion isn't possible.
 */
export async function svgToPngDataUrl(svg: string, scale = 2): Promise<string | null> {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') throw new Error('no-dom')

    try {
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
      const win = window as unknown as { createImageBitmap?: (b: Blob) => Promise<ImageBitmap> }
      if (typeof win.createImageBitmap === 'function') {
        const bitmap = await win.createImageBitmap(blob)
        const w = bitmap.width ?? 800
        const h = bitmap.height ?? 600
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(w * scale))
        canvas.height = Math.max(1, Math.round(h * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('no-canvas-context')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(bitmap as unknown as CanvasImageSource, 0, 0, canvas.width, canvas.height)
        return canvas.toDataURL('image/png')
      }
    } catch {
      // fallback to Image
    }

    const b64 = typeof window !== 'undefined' && typeof window.btoa === 'function'
      ? window.btoa(unescape(encodeURIComponent(svg)))
      : Buffer.from(svg, 'utf8').toString('base64')
    const svgUrl = 'data:image/svg+xml;base64,' + b64

    const widthMatch = svg.match(/<svg[^>]*\swidth=\"?(\d+)(?:px)?\"?/i)
    const heightMatch = svg.match(/<svg[^>]*\sheight=\"?(\d+)(?:px)?\"?/i)
    const parsedW = widthMatch ? Number(widthMatch[1]) : undefined
    const parsedH = heightMatch ? Number(heightMatch[1]) : undefined

    return await new Promise((resolve, reject) => {
      const img = new Image()
      if (parsedW) img.width = parsedW
      if (parsedH) img.height = parsedH

      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || 800
          const h = img.naturalHeight || img.height || 600
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(w * scale))
          canvas.height = Math.max(1, Math.round(h * scale))
          const ctx = canvas.getContext('2d')
          if (!ctx) return reject(new Error('no-canvas-context'))
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          resolve(canvas.toDataURL('image/png'))
        } catch (err) {
          reject(err)
        }
      }
      img.onerror = () => reject(new Error('image-load-failed'))

      try { (img as HTMLImageElement & { crossOrigin?: string }).crossOrigin = 'anonymous' } catch {}
      img.src = svgUrl
    })
  } catch {
    return null
  }
}

export async function replaceCodeBlocksWithImages(tree: MdastNode) {
  const promises: Promise<void>[] = []
  function visit(node: MdastNode | undefined, parent: MdastNode | null, index: number | null) {
    if (!node) return
    if (node.type === 'code') {
      if ((node.lang ?? '').toLowerCase() === 'mermaid') return
      const p = (async () => {
        try {
          const svg = await renderCodeToSvg(node.value ?? '', node.lang)
          let dataUrl: string
          const png = await svgToPngDataUrl(svg)
          if (png) dataUrl = png
          else {
            const b64 = typeof window !== 'undefined' && typeof window.btoa === 'function'
              ? window.btoa(unescape(encodeURIComponent(svg)))
              : Buffer.from(svg, 'utf8').toString('base64')
            dataUrl = 'data:image/svg+xml;base64,' + b64
          }
          if (parent && Array.isArray(parent.children) && typeof index === 'number') {
            parent.children![index] = {
              type: 'paragraph',
              children: [{ type: 'image', url: dataUrl, title: null, alt: node.lang ?? 'code' } as unknown as MdastNode],
            } as unknown as MdastNode
          }
        } catch {
          // leave code block as-is on failure
        }
      })()
      promises.push(p)
    } else if (Array.isArray(node.children)) node.children.forEach((child, idx) => visit(child, node, idx))
  }
  visit(tree, null, null)
  await Promise.all(promises)
}

async function tryLoad(name: string, exportName?: string): Promise<unknown | null> {
  try {
    switch (name) {
      case '@m2d/mermaid': {
        const mod = (await import('@m2d/mermaid')) as unknown
        const factory = exportName ? ((mod as Record<string, unknown>)[exportName] ?? (mod as { default?: unknown }).default ?? mod) : ((mod as { default?: unknown }).default ?? mod)
        return typeof factory === 'function' ? (factory as (...args: unknown[]) => unknown)() : factory
      }
      case '@m2d/html': {
        const mod = (await import('@m2d/html')) as unknown
        const factory = exportName ? ((mod as Record<string, unknown>)[exportName] ?? (mod as { default?: unknown }).default ?? mod) : ((mod as { default?: unknown }).default ?? mod)
        return typeof factory === 'function' ? (factory as (...args: unknown[]) => unknown)() : factory
      }
      case '@m2d/image': {
        const mod = (await import('@m2d/image')) as unknown
        const factory = exportName ? ((mod as Record<string, unknown>)[exportName] ?? (mod as { default?: unknown }).default ?? mod) : ((mod as { default?: unknown }).default ?? mod)
        return typeof factory === 'function' ? (factory as (...args: unknown[]) => unknown)() : factory
      }
      default:
        return null
    }
  } catch {
    return null
  }
}

export async function generateDocx(mdText: string) {
  const unifiedModule = await import('unified')
  const maybeFactory = (unifiedModule as unknown as Record<string, unknown>).unified ?? (unifiedModule as unknown as Record<string, unknown>).default ?? unifiedModule
  const remarkParseModule = (await import('remark-parse')) as unknown
  const remarkParse = (remarkParseModule as { default?: unknown }).default ?? remarkParseModule
  const m2d = (await import('mdast2docx')) as unknown

  let processor: Processor
  if (typeof maybeFactory === 'function') processor = (maybeFactory as () => Processor)()
  else if (typeof (maybeFactory as Record<string, unknown>).unified === 'function') processor = ((maybeFactory as Record<string, unknown>).unified as () => Processor)()
  else throw new Error('unified processor factory not found')

  const mdast = processor.use(remarkParse).parse(mdText)
  const plugins: unknown[] = []
  try { await replaceCodeBlocksWithImages(mdast as unknown as MdastNode) } catch {}

  const mermaid = await tryLoad('@m2d/mermaid', 'mermaidPlugin')
  const html = await tryLoad('@m2d/html', 'htmlPlugin')
  let image: unknown | null = null
  try {
    const mod = (await import('@m2d/image')) as unknown
    const factory = (mod as Record<string, unknown>).imagePlugin ?? (mod as { default?: unknown }).default ?? mod
    if (typeof factory === 'function') image = (factory as (...args: unknown[]) => unknown)({
      fixGeneratedSvg: (svg: string) => {
        const m = svg.match(/<svg[\s\S]*?<\/svg>/i)
        let candidate = m ? m[0] : svg
        candidate = candidate.replace(/<br(?!\s*\/)>/gi, '<br/>')
        const idx = candidate.search(/<svg/i)
        if (idx > 0) candidate = candidate.slice(idx)
        return candidate
      },
    })
    else image = factory
  } catch {
    image = await tryLoad('@m2d/image', 'imagePlugin')
  }

  if (mermaid) plugins.push(mermaid)
  if (html) plugins.push(html)
  if (image) plugins.push(image)

  const m2dToDocx = (m2d as { toDocx?: (a: unknown, b?: unknown, c?: { plugins?: unknown[] }) => Promise<Blob> }).toDocx
  if (!m2dToDocx) throw new Error('mdast2docx.toDocx not found')
  let outputBlob: Blob | null = null
  try { outputBlob = await m2dToDocx(mdast, undefined, { plugins }) } catch (errAny) {
    const msg = errAny instanceof Error ? errAny.message : String(errAny)
    if (msg.includes('Invalid SVG') && plugins.length > 0) {
      const filtered = plugins.filter((p) => p !== mermaid && p !== image && p !== html)
      outputBlob = await m2dToDocx(mdast, undefined, { plugins: filtered })
    } else throw errAny
  }

  return outputBlob
}

export async function mergeWithTemplateAndDownload(outputBlob: Blob | null, template: File | null) {
  if (!outputBlob) throw new Error('No output from mdast2docx')
  if (!template) { downloadBlob(outputBlob, 'document.docx'); return }

  const PizZipModule = await import('pizzip')
  interface PizZipInstanceEntry { asText: () => string; asUint8Array?: () => Uint8Array }
  interface PizZipInstance { file: { (path: string): PizZipInstanceEntry | null; (path: string, data: string | Uint8Array): void }; files: Record<string, { dir: boolean }>; generate: (opts: { type: string }) => Blob }

  const PizZipCtor = ((PizZipModule as unknown) as { default?: new (buf?: ArrayBuffer | Uint8Array) => unknown }).default
  const PizZip = (PizZipCtor ?? (PizZipModule as unknown as new (buf?: ArrayBuffer | Uint8Array) => unknown)) as new (buf?: ArrayBuffer | Uint8Array) => unknown

  const genBuf = await outputBlob.arrayBuffer()
  const tmplBuf = await template.arrayBuffer()
  const genZip = new PizZip(genBuf) as unknown as PizZipInstance
  const tmplZip = new PizZip(tmplBuf) as unknown as PizZipInstance

  const genDocPath = 'word/document.xml'
  const genRelsPath = 'word/_rels/document.xml.rels'
  const tmplDocPath = 'word/document.xml'
  const tmplRelsPath = 'word/_rels/document.xml.rels'

  let genDocXml = genZip.file(genDocPath)?.asText() ?? null
  const genRelsXml = genZip.file(genRelsPath)?.asText() ?? null
  let tmplDocXml = tmplZip.file(tmplDocPath)?.asText() ?? null
  const tmplRelsXml = tmplZip.file(tmplRelsPath)?.asText() ?? null

  if (!genDocXml || !tmplDocXml) throw new Error('Missing document.xml in generated or template file')

  let genBody = ''
  let genParagraphs: string[] = []
  try {
    const parser = new DOMParser()
    const doc = parser.parseFromString(genDocXml, 'application/xml')
    const paras = Array.from(doc.getElementsByTagName('w:p'))
    genParagraphs = paras.map((p) => p.textContent ?? '')
    const xmlEscapeLocal = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;').replace(/'/g, '&apos;')
    genBody = genParagraphs.map((text) => {
      const lines = text.split(/\r\n|\n|\r/)
      const runParts: string[] = []
      for (let i = 0; i < lines.length; i++) {
        if (i > 0) runParts.push('<w:br/>')
        runParts.push(`<w:t xml:space=\"preserve\">${xmlEscapeLocal(lines[i])}</w:t>`)
      }
      return `<w:p><w:r>${runParts.join('')}</w:r></w:p>`
    }).join('')
    const sectMatch = genDocXml.match(/<w:sectPr[\s\S]*<\/w:sectPr>\s*$/)
    if (sectMatch) genParagraphs.push(sectMatch[0])
  } catch { genBody = genDocXml.replace(/^[\s\S]*?<w:body[^>]*>/i, '').replace(/<\/w:body>[\s\S]*$/i, '') }

  const parseRels = (relsXml: string | null) => { if (!relsXml) return [] as { Id: string; Type: string; Target: string }[]; const arr: { Id: string; Type: string; Target: string }[] = []; const re = /<Relationship\s+[^>]*Id="([^"]+)"\s+Type="([^"]+)"\s+Target="([^"]+)"[^>]*\/?\s*>/g; let m: RegExpExecArray | null; while ((m = re.exec(relsXml))) arr.push({ Id: m[1], Type: m[2], Target: m[3] }); return arr }

  const tmplRels = parseRels(tmplRelsXml)
  const genRels = parseRels(genRelsXml)

  const existingTargetsToId = new Map<string, string>()
  tmplRels.forEach((r) => existingTargetsToId.set(r.Target, r.Id))

  let maxIdNum = 0
  tmplRels.forEach((r) => { const m = r.Id.match(/^rId(\d+)$/); if (m) maxIdNum = Math.max(maxIdNum, Number(m[1])) })
  let nextId = maxIdNum + 1

  const genIdMap = new Map<string, string>()
  const newRelsToAdd: string[] = []

  genRels.forEach((r) => {
    if (existingTargetsToId.has(r.Target)) genIdMap.set(r.Id, existingTargetsToId.get(r.Target)!)
    else { const newId = `rId${nextId++}`; genIdMap.set(r.Id, newId); newRelsToAdd.push(`<Relationship Id=\"${newId}\" Type=\"${r.Type}\" Target=\"${r.Target}\"/>`) }
  })

  genIdMap.forEach((newId, oldId) => {
    const escOld = escapeForRegex(oldId)
    const re1 = new RegExp(`(r:embed|r:id)\\s*=\\s*(\"|')${escOld}\\2`, 'g')
    genBody = genBody.replace(re1, (_m: string, attr: string, quote: string) => `${attr}=${quote}${newId}${quote}`)
    if (genDocXml) genDocXml = genDocXml.replace(re1, (_m: string, attr: string, quote: string) => `${attr}=${quote}${newId}${quote}`)
  })

  try {
    const token = '[[MD_INSERT]]'
    const tIdx = tmplDocXml.indexOf(token)
    if (tIdx >= 0) {
      const paraStart = tmplDocXml.lastIndexOf('<w:p', tIdx)
      const paraEndIdx = tmplDocXml.indexOf('</w:p>', tIdx + token.length)
      if (paraStart >= 0 && paraEndIdx >= 0) tmplDocXml = tmplDocXml.slice(0, paraStart) + genBody + tmplDocXml.slice(paraEndIdx + '</w:p>'.length)
      else tmplDocXml = tmplDocXml.replace(/<\/w:body>/i, genBody + '$&')
    } else {
      const runRe = /<w:t[^>]*>[\s\S]*?<\/w:t>/g
      const runs: { full: string; text: string; idx: number }[] = []
      let m: RegExpExecArray | null
      while ((m = runRe.exec(tmplDocXml))) runs.push({ full: m[0], text: m[0].replace(/<[^>]+>/g, ''), idx: m.index })
      let inserted = false
      for (let i = 0; i < runs.length && !inserted; i++) {
        let acc = ''
        for (let j = i; j < runs.length && acc.length < token.length + 1000; j++) {
          acc += runs[j].text
          if (acc.indexOf(token) >= 0) {
            const startIdx = runs[i].idx
            const endIdx = runs[j].idx + runs[j].full.length
            const paraStart = tmplDocXml.lastIndexOf('<w:p', startIdx)
            const paraEndIdx = tmplDocXml.indexOf('</w:p>', endIdx)
            if (paraStart >= 0 && paraEndIdx >= 0) tmplDocXml = tmplDocXml.slice(0, paraStart) + genBody + tmplDocXml.slice(paraEndIdx + '</w:p>'.length)
            else tmplDocXml = tmplDocXml.replace(/<\/w:body>/i, genBody + '$&')
            inserted = true
            break
          }
        }
      }
    }
  } catch { tmplDocXml = tmplDocXml.replace(/<\/w:body>/i, genBody + '$&') }

  tmplZip.file(tmplDocPath, tmplDocXml)

  if (newRelsToAdd.length > 0) {
    const tmplRelsEntry = tmplZip.file(tmplRelsPath)
    if (tmplRelsEntry) {
      let tmplRelsText = tmplRelsEntry.asText()
      tmplRelsText = tmplRelsText.replace(/<\/Relationships>/, newRelsToAdd.join('\n') + '\n</Relationships>')
      tmplZip.file(tmplRelsPath, tmplRelsText)
    } else tmplZip.file(tmplRelsPath, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n${newRelsToAdd.join('\n')}\n</Relationships>`) }

  const genFiles = Object.keys(genZip.files).filter((k) => !genZip.files[k].dir)
  const mediaPrefix = 'word/media/'
  const genMediaFiles = genFiles.filter((f) => f.startsWith(mediaPrefix))
  for (const mf of genMediaFiles) {
    if (!tmplZip.file(mf)) {
      const genEntry = genZip.file(mf)
      if (genEntry) {
        const data = genEntry.asUint8Array ? genEntry.asUint8Array() : undefined
        if (data) tmplZip.file(mf, data)
      }
    }
  }

  const genContentTypes = genZip.file('[Content_Types].xml')?.asText() ?? null
  const tmplContentEntry = tmplZip.file('[Content_Types].xml')
  if (genContentTypes && tmplContentEntry) {
    const tmplContent = tmplContentEntry.asText()
    const genOverridesMatches = Array.from((genContentTypes as string).matchAll(/<Override [^>]*\/?\>/g)) as RegExpMatchArray[]
    const genOverrides: string[] = genOverridesMatches.map((m) => m[0])
    const tmplOverridesMatches = Array.from(tmplContent.matchAll(/<Override [^>]*\/?\>/g)) as RegExpMatchArray[]
    const tmplOverrides: string[] = tmplOverridesMatches.map((m) => m[0])
    const missingParts: string[] = genOverrides.filter((go) => { const partMatch = go.match(/PartName="([^"]+)"/); const part = partMatch ? partMatch[1] : null; return !tmplOverrides.some((to: string) => to.includes(part ?? '')) })
    if (missingParts.length > 0) tmplZip.file('[Content_Types].xml', tmplContent.replace(/<\/Types>/, missingParts.join('\n') + '\n</Types>'))
  }

  const mergedBlob = tmplZip.generate({ type: 'blob' })
  downloadBlob(mergedBlob as Blob, 'document.docx')
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
