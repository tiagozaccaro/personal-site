import * as React from "react"
import { Button } from "./button"
import { cn } from "@/lib/utils"

type FileContextType = {
  files: File[]
  addFiles: (f: FileList | File[] | null) => void
  removeFile: (index: number) => void
  clear: () => void
}

const FileContext = React.createContext<FileContextType | null>(null)

export function FileProvider({ children }: { children: React.ReactNode }) {
  const [files, setFiles] = React.useState<File[]>([])

  function addFiles(f: FileList | File[] | null) {
    if (!f) return
    const arr = Array.from(f as File[] | FileList) as File[]
    setFiles((cur) => [...cur, ...arr])
  }

  function removeFile(index: number) {
    setFiles((cur) => cur.filter((_, i) => i !== index))
  }

  function clear() {
    setFiles([])
  }

  return (
    <FileContext.Provider value={{ files, addFiles, removeFile, clear }}>
      {children}
    </FileContext.Provider>
  )
}

export function useFiles() {
  const ctx = React.useContext(FileContext)
  if (!ctx) throw new Error("useFiles must be used within FileProvider")
  return ctx
}

// InputFile wrapper
export function InputFile({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <div className={cn("w-full", className)}>{children}</div>
}

export function InputFileField({ accept, multiple }: { accept?: string; multiple?: boolean }) {
  const inputRef = React.useRef<HTMLInputElement | null>(null)
  const { addFiles } = useFiles()

  function onClick() {
    inputRef.current?.click()
  }

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    addFiles(e.target.files)
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    addFiles(e.dataTransfer.files)
  }

  return (
    <div
      onClick={onClick}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      className={cn("w-full rounded-lg border border-dashed p-4 text-center cursor-pointer")}
    >
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={onChange}
      />
      <div data-slot="input-file-content">Click or drag files to upload</div>
    </div>
  )
}

export function InputFileList() {
  const { files, removeFile } = useFiles()
  return (
    <div className="mt-2 space-y-2">
      {files.map((f, i) => (
        <div key={`${f.name}-${i}`} className="flex items-center justify-between rounded-md border px-2 py-1">
          <div className="truncate">{f.name}</div>
          <div className="text-sm text-muted-foreground">{Math.round(f.size / 1024)} KB</div>
          <Button variant="ghost" size="icon" onClick={() => removeFile(i)}>
            ×
          </Button>
        </div>
      ))}
    </div>
  )
}

export function InputFileSubmit({ onSubmit }: { onSubmit?: (files: File[]) => void }) {
  const { files, clear } = useFiles()
  function handle() {
    onSubmit?.(files)
    clear()
  }
  return (
    <div className="mt-3">
      <Button onClick={handle}>Upload</Button>
    </div>
  )
}
