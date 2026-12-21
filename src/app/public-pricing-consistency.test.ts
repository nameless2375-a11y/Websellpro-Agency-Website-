import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const STALE_PRICE = /₹4,999|Rs 4,999|₹4999/

function productionFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return productionFiles(path)
    if (/\.test\.(ts|tsx)$/.test(entry.name)) return []
    return /\.(ts|tsx|css)$/.test(entry.name) ? [path] : []
  })
}

const sources = productionFiles(join(process.cwd(), 'src'))
  .map((path) => ({ path, text: readFileSync(path, 'utf8') }))
const llms = readFileSync(join(process.cwd(), 'public/llms.txt'), 'utf8')
const guide = readFileSync(join(process.cwd(), 'src/app/guides/website-development-cost-in-india/page.tsx'), 'utf8')
const schema = readFileSync(join(process.cwd(), 'src/lib/schema.ts'), 'utf8')
const privacy = readFileSync(join(process.cwd(), 'src/app/privacy-policy/page.tsx'), 'utf8')
const content = readFileSync(join(process.cwd(), 'src/lib/content.ts'), 'utf8')

describe('public pricing consistency', () => {
  it('removes every obsolete public price', () => {
    const stale = sources.filter((file) => STALE_PRICE.test(file.text)).map((file) => file.path)
    expect(stale).toEqual([])
    expect(STALE_PRICE.test(llms)).toBe(false)
  })

  it('publishes the official three-package structure in the content source, cost guide and llms.txt', () => {
    for (const name of ['Local Launch', 'Business Growth', 'Custom Studio']) {
      expect(content).toContain(name)
      expect(guide).toContain(name)
      expect(llms).toContain(name)
    }
    for (const price of ['₹9,999', '₹19,999', '₹34,999']) {
      expect(content).toContain(price)
      expect(guide).toContain(price)
      expect(llms).toContain(price)
    }
  })

  it('keeps structured data and privacy disclosure accurate', () => {
    expect(schema).toContain('₹9999')
    expect(schema).not.toMatch(/4999/)
    expect(llms).toContain('https://www.websellpro.si/contact')
    expect(llms).toContain('https://www.websellpro.si/whatsapp')
    expect(privacy).toMatch(/package/i)
    expect(privacy).toMatch(/budget/i)
  })
})
