"use client"

import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { FileProvider, InputFile, InputFileField, InputFileList, InputFileSubmit } from "@/components/ui/input-file"

const defaultMd = `# Sample Document

This is a paragraph with **bold** and _italic_ text.

> A blockquote.

* List Item 1
* List Item 2

[Visit example](https://example.com)
`

export default function Page() {
  const [md, setMd] = useState(defaultMd)
  const [status, setStatus] = useState<string | null>(null)

  async function exportDocx() {
    setStatus("Generating...")
    try {
      type Processor = { use: (plugin: unknown) => { parse: (s: string) => unknown } }
      type ProcessorFactory = () => Processor

      const unifiedModule = await import("unified")
      const maybeFactory = (unifiedModule as unknown as Record<string, unknown>).unified ?? (unifiedModule as unknown as Record<string, unknown>).default ?? unifiedModule
      const remarkParseModule = (await import("remark-parse")) as unknown
      const remarkParse = (remarkParseModule as { default?: unknown }).default ?? remarkParseModule
      const m2d = (await import("mdast2docx")) as unknown

      let processor: Processor
      if (typeof maybeFactory === "function") {
        processor = (maybeFactory as ProcessorFactory)()
      } else if (typeof (maybeFactory as Record<string, unknown>).unified === "function") {
        processor = ((maybeFactory as Record<string, unknown>).unified as ProcessorFactory)()
      } else {
        throw new Error("unified processor factory not found")
      }

      const mdast = processor.use(remarkParse).parse(md)

      const plugins: unknown[] = []

      async function tryLoad(name: string, exportName?: string): Promise<unknown | null> {
        try {
          // Map known optional packages to static imports so the bundler can resolve them
          switch (name) {
            case "@m2d/mermaid": {
              const mod = (await import("@m2d/mermaid")) as unknown
              const factory = exportName
                ? ((mod as Record<string, unknown>)[exportName] ?? (mod as { default?: unknown }).default ?? mod)
                : ((mod as { default?: unknown }).default ?? mod)
              return typeof factory === "function" ? (factory as (...args: unknown[]) => unknown)() : factory
            }
            case "@m2d/html": {
              const mod = (await import("@m2d/html")) as unknown
              const factory = exportName
                ? ((mod as Record<string, unknown>)[exportName] ?? (mod as { default?: unknown }).default ?? mod)
                : ((mod as { default?: unknown }).default ?? mod)
              return typeof factory === "function" ? (factory as (...args: unknown[]) => unknown)() : factory
            }
            case "@m2d/image": {
              const mod = (await import("@m2d/image")) as unknown
              const factory = exportName
                ? ((mod as Record<string, unknown>)[exportName] ?? (mod as { default?: unknown }).default ?? mod)
                : ((mod as { default?: unknown }).default ?? mod)
              return typeof factory === "function" ? (factory as (...args: unknown[]) => unknown)() : factory
            }
            default:
              // Unknown/unsupported dynamic import — return null so the feature is skipped
              return null
          }
        } catch {
          return null
        }
      }

      const mermaid = await tryLoad("@m2d/mermaid", "mermaidPlugin")
      const html = await tryLoad("@m2d/html", "htmlPlugin")
      // Load image plugin but prefer creating it with a fixGeneratedSvg hook
      let image: unknown | null = null
      try {
        const mod = await import("@m2d/image") as unknown
        const factory = (mod as Record<string, unknown>).imagePlugin ?? (mod as { default?: unknown }).default ?? mod
        if (typeof factory === "function") {
          // Create plugin instance with SVG-fixer to extract inner <svg> when wrapped
          image = (factory as (...args: unknown[]) => unknown)({
            fixGeneratedSvg: (svg: string) => {
              // Extract first <svg>...</svg>
              const m = svg.match(/<svg[\s\S]*?<\/svg>/i)
              let candidate = m ? m[0] : svg
              // Replace HTML-style <br> with self-closing <br/> to be SVG-compliant
              candidate = candidate.replace(/<br(?!\s*\/)>/gi, "<br/>")
              // Remove any leading non-xml chars before <svg>
              const idx = candidate.search(/<svg/i)
              if (idx > 0) candidate = candidate.slice(idx)
              return candidate
            },
          })
        } else {
          image = factory
        }
      } catch {
        image = await tryLoad("@m2d/image", "imagePlugin")
      }

      if (mermaid) plugins.push(mermaid)
      if (html) plugins.push(html)
      if (image) plugins.push(image)

      const m2dToDocx = (m2d as { toDocx?: (a: unknown, b?: unknown, c?: { plugins?: unknown[] }) => Promise<Blob> }).toDocx
      if (!m2dToDocx) throw new Error("mdast2docx.toDocx not found")
      let outputBlob: Blob | null = null
      try {
        outputBlob = await m2dToDocx(mdast, undefined, { plugins })
      } catch (errAny) {
        const msg = errAny instanceof Error ? errAny.message : String(errAny)
        if (msg.includes("Invalid SVG") && plugins.length > 0) {
          const filtered = plugins.filter((p) => p !== mermaid && p !== image && p !== html)
          outputBlob = await m2dToDocx(mdast, undefined, { plugins: filtered })
        } else {
          throw errAny
        }
      }

      const blob = outputBlob as Blob
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "document.docx"
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)

      setStatus("Downloaded: document.docx")
    } catch (err) {
      console.error(err)
      setStatus(
        "Failed. Install: pnpm add mdast2docx unified remark-parse @m2d/mermaid @m2d/image (or use your package manager)"
      )
    }
  }

  return (
    <div className="p-4 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-4">Export Markdown to DOCX</h1>
      <FileProvider>
        <InputFile className="mb-2">
          <InputFileField accept=".md,.markdown,text/markdown" multiple={false} />
          <InputFileList />
          <InputFileSubmit onSubmit={(files) => {
            const f = files?.[0]
            if (f) {
              const reader = new FileReader()
              reader.onload = (ev) => setMd(String(ev.target?.result ?? ""))
              reader.readAsText(f)
            }
          }} />
        </InputFile>
      </FileProvider>
      <textarea
        className="w-full h-64 p-2 border rounded mb-3 font-mono"
        value={md}
        onChange={(e) => setMd(e.target.value)}
      />
      <div className="flex gap-2 items-center">
        <Button onClick={exportDocx}>Export DOCX</Button>
        {status && <span className="text-sm text-muted-foreground">{status}</span>}
      </div>

      <p className="mt-4 text-sm text-muted-foreground">
        This page attempts to dynamically import mdast2docx + unified + remark-parse in the browser.
        If imports fail, install the packages and reload the page.
      </p>
    </div>
  )
}
