import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CTA_IDS } from './analytics'

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [path] : []
  })
}

describe('CTA identifier contract', () => {
  it('uses exactly the disclosed identifiers in production source', () => {
    const identifiers = sourceFiles(join(process.cwd(), 'src')).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/\b(?:data-cta|cta|ctaId)=["']([^"']+)["']/g)].map(
        (match) => match[1]
      )
    )

    expect([...new Set(identifiers)].sort()).toEqual([...CTA_IDS].sort())
  })
})
