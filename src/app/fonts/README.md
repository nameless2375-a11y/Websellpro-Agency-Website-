# Self-hosted fonts

`next/font/google` fetches its CSS from `fonts.googleapis.com` during `next build`.
Its loader parses every returned font-file URL with
`/\.(woff|woff2|eot|ttf|otf)$/.exec(url)[1]` and crashes when Google returns a URL
without a known extension (`TypeError: Cannot read properties of null (reading '1')`,
`@next/font/dist/google/loader.js:122`) — this broke the Vercel Preview builds.
These local files keep the exact typefaces with no network dependency at build time.

## Files

| File | Family | Weight | Bytes | SHA-256 |
|---|---|---|---|---|
| `inter-var.woff2` | Inter (variable) | 100–900 | 56,332 | `DE8F1250DCDC566E0AA39F713B9250B704E7B9503EA4B623D603A6CCC75AF992` |
| `instrument-serif-400.woff2` | Instrument Serif | 400 | 22,292 | `A3B68FD4B3B32C695CC7FD7AC2CCA6C9D44697CBAF5A8BBBA254C1652B654AD1` |
| `geist-mono-400.woff2` | Geist Mono | 400 | 10,848 | `6E22CE1AE35968747F0FD6858DA9C6B087F1DC6A63EB022CC784F68436601FA0` |
| `geist-mono-500.woff2` | Geist Mono | 500 | 11,112 | `8E6BBA19568F54EFD33CFC1117AB061B3E10EA7DC5652158054FA604CB6C1A46` |

## Sources and licenses

All three families are licensed under the SIL Open Font License 1.1 (full texts in
`OFL.txt`):

- **Inter** — https://github.com/google/fonts/tree/main/ofl/inter (`Inter[opsz,wght].ttf`),
  Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter).
- **Instrument Serif** — https://github.com/google/fonts/tree/main/ofl/instrumentserif,
  Copyright 2022 The Instrument Serif Project Authors (https://github.com/Instrument/instrument-serif).
- **Geist Mono** — https://github.com/google/fonts/tree/main/ofl/geistmono,
  Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font).

## Reproducing

Built 2026-12-18 with fontTools 4.69.1 + brotli. The unicode set and layout features
are shared by all four files:

```
--unicodes=U+0000-017F,U+2000-206F,U+20A0-20CF,U+2190-21FF,U+2212
--layout-features=kern,liga,calt,ccmp,locl,mark,mkmk,rlig,frac,numr,dnom
--flavor=woff2
```

```
# Inter: keep wght 100-900, instance the optical-size axis at the UI size
python -m fontTools.varLib.instancer Inter[opsz,wght].ttf opsz=16 -o inter-wght.ttf
pyftsubset inter-wght.ttf <unicode set> <features> --flavor=woff2 --output-file=inter-var.woff2

# Instrument Serif 400 / Geist Mono 400 and 500: static TTFs subset the same way
pyftsubset InstrumentSerif-Regular.ttf ... --output-file=instrument-serif-400.woff2
pyftsubset GeistMono-Regular.ttf      ... --output-file=geist-mono-400.woff2
pyftsubset GeistMono-Medium.ttf       ... --output-file=geist-mono-500.woff2
```

The Geist Mono and Instrument Serif sources were the TTFs Google Fonts serves to a
client with no `User-Agent` header; Inter came from the upstream variable font.

## Coverage and decisions

- Covers Latin (Basic, Latin-1 Supplement, Extended-A), general punctuation
  (dashes, curly quotes, ellipsis), currency (including ₹), arrows and the minus
  sign. Inter and Geist Mono contain every non-ASCII character used in `src/`.
  Instrument Serif has no ₹ or arrow glyphs upstream, so those fall back to the
  serif stack exactly as they did before this change.
- Inter's `opsz` axis is instanced at 16 (UI/body sizes) while `wght` stays
  variable: about 30 KB smaller than keeping both axes.
- `preload` is left at the Next.js default for all three families, matching the
  previous `next/font/google` behavior.
