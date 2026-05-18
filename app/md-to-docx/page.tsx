"use client"

import React, { useState } from "react"
import { Button } from "@/components/ui/button"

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
      const unified = await import("unified")
      // remark-parse has a default export
      const remarkParseModule: any = await import("remark-parse")
      const remarkParse = remarkParseModule.default ?? remarkParseModule
      const m2d: any = await import("mdast2docx")

      const mdast = unified.unified().use(remarkParse).parse(md)
      const output = await m2d.toDocx(mdast)

      const blob = output as Blob
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "document.docx"
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)

      setStatus("Downloaded: document.docx")
    } catch (err: any) {
      console.error(err)
      setStatus(
        "Failed. Install: pnpm add mdast2docx unified remark-parse (or use your package manager)"
      )
    }
  }

  return (
    <div className="p-4 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-4">Export Markdown to DOCX</h1>
      <input
        type="file"
        accept=".md,.markdown,text/markdown"
        className="mb-2"
        onChange={(e) => {
          const f = (e.target as HTMLInputElement).files?.[0]
          if (f) {
            const reader = new FileReader()
            reader.onload = (ev) => setMd(String(ev.target?.result ?? ""))
            reader.readAsText(f)
          }
        }}
      />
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
