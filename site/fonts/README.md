# Fonts

Four WOFF2 files, copied unchanged from [fontsource](https://fontsource.org)
packages on the jsDelivr CDN. All three families are licensed under the SIL
Open Font License 1.1; see [OFL.txt](OFL.txt).

| File | Family and subset | Axes | Version |
|---|---|---|---|
| `archivo.woff2` | Archivo, Latin | weight 100 to 900, width 62 to 125 | 5.3.1 |
| `stix-two-text.woff2` | STIX Two Text, Latin, roman | weight 400 to 700 | 5.3.1 |
| `stix-two-text-italic.woff2` | STIX Two Text, Latin, italic | weight 400 to 700 | 5.3.1 |
| `stix-two-math.woff2` | STIX Two Math, with its `MATH` table | none | 5.3.1 |

Sources:

- `archivo.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource-variable/archivo@5.3.1/files/archivo-latin-wdth-normal.woff2>
- `stix-two-text.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource-variable/stix-two-text@5.3.1/files/stix-two-text-latin-wght-normal.woff2>
- `stix-two-text-italic.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource-variable/stix-two-text@5.3.1/files/stix-two-text-latin-wght-italic.woff2>
- `stix-two-math.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource/stix-two-math@5.3.1/files/stix-two-math-latin-400-normal.woff2>

SHA-256, in the format `sha256sum --check` reads:

```
e3a28eade21a900c7155a247757f4b2834c07bb7ef07ad7efa55cebaac1e8f5e  archivo.woff2
204888e44da6eecf702a33dc8324b367fb7548f1f6750a64d5860ea859715f83  stix-two-text.woff2
cc3847053e99bb9c229778eec8bae120583d95c328d56cffb21f4a3aa5867eea  stix-two-text-italic.woff2
8b2a6834cfe1f4e0f3724ffa59fe92000013fc5a4c41e6a3f438006c26c60f0d  stix-two-math.woff2
```

`test/fonts.test.mjs` checks the hashes, the axes and the `MATH` table.
