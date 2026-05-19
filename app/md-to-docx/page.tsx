"use client"

import React, { useState } from "react"

import { Button } from "@/components/ui/button"
import { FileProvider, InputFile, InputFileField, InputFileList, InputFileSubmit } from "@/components/ui/input-file"

import { generateDocx, mergeWithTemplateAndDownload } from "./processor"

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
  const [templateFile, setTemplateFile] = useState<File | null>(null)
  const [mdFileName, setMdFileName] = useState<string | null>(null)

  async function exportDocx() {
    try {
      setStatus("Generating...")
      const outputBlob = await generateDocx(md)
      await mergeWithTemplateAndDownload(outputBlob, templateFile)
      setStatus("Downloaded: document.docx" + (templateFile ? " (using template)" : ""))
    } catch (err) {
      console.error(err)
      setStatus(
        "Failed. Install: pnpm add mdast2docx unified remark-parse @m2d/mermaid @m2d/image pizzip (or use your package manager)"
      )
    }
  }

  return (
    <div className="p-4 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold mb-4">Export Markdown to DOCX</h1>
      <FileProvider>
        <div className="mb-2">
          <div className="text-sm font-medium mb-1">Upload Markdown (.md)</div>
          <InputFile>
            <InputFileField accept=",.md,.markdown,text/markdown" multiple={false} />
            <InputFileList />
            <InputFileSubmit onSubmit={(files) => {
              const f = files?.[0]
              if (f) {
                setMdFileName(f.name)
                const reader = new FileReader()
                reader.onload = (ev) => setMd(String(ev.target?.result ?? ""))
                reader.readAsText(f)
              }
            }} />
          </InputFile>
          {mdFileName && <div className="text-sm text-muted-foreground mt-1">Selected: {mdFileName}</div>}
        </div>
      </FileProvider>

      <FileProvider>
        <div className="mb-4">
          <div className="text-sm font-medium mb-1">Upload DOCX Template (.docx)</div>
          <div className="text-xs text-muted-foreground mb-2">Place the token [[MD_INSERT]] where you want the markdown inserted. This is the recommended method.</div>
          <InputFile>
            <InputFileField accept=".docx" multiple={false} />
            <InputFileList />
            <InputFileSubmit onSubmit={(files) => {
              const f = files?.[0]
              if (f) setTemplateFile(f)
            }} />
          </InputFile>
          {templateFile && (
            <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
              <span>Selected: {templateFile.name}</span>
              <button
                type="button"
                onClick={() => { setTemplateFile(null); setStatus("Template cleared") }}
                className="text-sm text-red-600 underline"
              >
                Remove
              </button>
            </div>
          )}
        </div>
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
