import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { MemoryStorage } from "./harness.ts"

interface StoredRow {
  readonly vibeSessionId?: string
  readonly seen?: { readonly count: number; readonly hash: string }
  readonly inflight?: { readonly count: number; readonly hash: string }
}

export class FileStorage extends MemoryStorage {
  readonly dir: string

  constructor(dir: string) {
    super()
    this.dir = dir
    mkdirSync(dir, { recursive: true })
  }

  private path(key: string) {
    return join(this.dir, encodeURIComponent(key) + ".json")
  }

  override async get(key: string): Promise<StoredRow | undefined> {
    try {
      const row: StoredRow = JSON.parse(readFileSync(this.path(key), "utf8"))
      return row
    } catch {
      return undefined
    }
  }

  override async set(key: string, value: StoredRow): Promise<void> {
    const path = this.path(key)
    const temp = path + "." + process.pid + ".tmp"
    writeFileSync(temp, JSON.stringify(value), "utf8")
    renameSync(temp, path)
  }

  override async remove(key: string): Promise<void> {
    rmSync(this.path(key), { force: true })
  }
}
