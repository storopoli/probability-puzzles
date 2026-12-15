# Fonts

Five WOFF2 files, copied unchanged from [fontsource](https://fontsource.org)
packages on the jsDelivr CDN. All four families are licensed under the SIL
Open Font License 1.1; see [OFL.txt](OFL.txt).

| File | Family and subset | Axes | Version |
|---|---|---|---|
| `chango.woff2` | Chango, Latin | none | 5.3.1 |
| `figtree.woff2` | Figtree, Latin | weight 300 to 900 | 5.3.1 |
| `stix-two-text.woff2` | STIX Two Text, Latin, roman | weight 400 to 700 | 5.3.1 |
| `stix-two-text-italic.woff2` | STIX Two Text, Latin, italic | weight 400 to 700 | 5.3.1 |
| `stix-two-math.woff2` | STIX Two Math, with its `MATH` table | none | 5.3.1 |

Sources:

- `chango.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource/chango@5.3.1/files/chango-latin-400-normal.woff2>
- `figtree.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource-variable/figtree@5.3.1/files/figtree-latin-wght-normal.woff2>
- `stix-two-text.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource-variable/stix-two-text@5.3.1/files/stix-two-text-latin-wght-normal.woff2>
- `stix-two-text-italic.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource-variable/stix-two-text@5.3.1/files/stix-two-text-latin-wght-italic.woff2>
- `stix-two-math.woff2`:
  <https://cdn.jsdelivr.net/npm/@fontsource/stix-two-math@5.3.1/files/stix-two-math-latin-400-normal.woff2>

SHA-256, in the format `sha256sum --check` reads:

```
850d1124738b23ae1ae0c45c95bb3402595d8b42773f470528f58f3bfac33146  chango.woff2
4ba7d3d096695818fe0686be4f1e82c6b05134e18a22260336130335027462dd  figtree.woff2
204888e44da6eecf702a33dc8324b367fb7548f1f6750a64d5860ea859715f83  stix-two-text.woff2
cc3847053e99bb9c229778eec8bae120583d95c328d56cffb21f4a3aa5867eea  stix-two-text-italic.woff2
8b2a6834cfe1f4e0f3724ffa59fe92000013fc5a4c41e6a3f438006c26c60f0d  stix-two-math.woff2
```

`test/fonts.test.mjs` checks the hashes, the axes and the `MATH` table.
