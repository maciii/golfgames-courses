#!/usr/bin/env node
/**
 * Sestaví publikovanou podobu katalogu ze zdrojových souborů.
 *
 *   courses/<id>.json   ->   dist/index.json
 *                            dist/index/countries.json, dist/index/<KÓD>.json
 *                            dist/course/<id>.json
 *                            dist/meta.json
 *                            dist/bez-karty/<KÓD>.json (hřiště bez parů podle zemí)
 *                            dist/chybi.json, dist/chybi/ (co hřištím chybí)
 *                            dist/index.html a další stránky webu (web.mjs)
 *
 * Zdrojem pravdy jsou soubory v `courses/`, které se upravují ručně. `dist/`
 * je odvozený a při každém buildu se přepisuje - nikdy se needituje.
 *
 * Rejstřík vychází dvakrát: celý v `index.json` a rozdělený podle zemí
 * v `index/`, aby telefon nemusel stahovat hřiště celého světa.
 */

import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sestavChybi } from './chybi.mjs'
import { sestavWeb } from './web.mjs'

// fileURLToPath, ne .pathname - na Windows by z toho vypadlo "/D:/...".
const root = fileURLToPath(new URL('..', import.meta.url))
const sourceDir = join(root, 'courses')
const distDir = join(root, 'dist')

rmSync(distDir, { recursive: true, force: true })
mkdirSync(join(distDir, 'course'), { recursive: true })

const files = readdirSync(sourceDir)
  .filter((name) => name.endsWith('.json'))
  .sort()
const index = []
const bezKarty = {}
const courses = []

for (const file of files) {
  const course = JSON.parse(readFileSync(join(sourceDir, file), 'utf8'))

  courses.push(course)

  // Aplikace bez parů hřiště nenačte, takže v jejím rejstříku být nesmí. Po
  // doplnění parů se v něm objeví pod stejným ID.
  if (course.pars === undefined) {
    const { id, name, club, country, lat, lon, holeCount, par, updatedAt } = course
    ;(bezKarty[country] ??= []).push({ id, name, ...(club && club !== name ? { club } : {}), country, lat, lon, holeCount, par, updatedAt })
    continue
  }

  // Důvody chybějících údajů patří do chybi.json, scorekarta pro aplikaci je nenese.
  // Doklad o počtu jamek je jen pro kontrolu katalogu.
  const { gaps, holeCountVerified, ...scorecard } = course
  writeFileSync(join(distDir, 'course', `${course.id}.json`), JSON.stringify(scorecard))

  // Rejstřík nese jen to, podle čeho se hřiště hledá a vybírá. Scorekarta se
  // stahuje až u zvoleného hřiště, aby telefon netahal data, která neuvidí.
  index.push({
    id: course.id,
    name: course.name,
    ...(course.club && course.club !== course.name ? { club: course.club } : {}),
    ...(course.country ? { country: course.country } : {}),
    ...(course.lat !== undefined && course.lon !== undefined
      ? { lat: course.lat, lon: course.lon }
      : {}),
    holeCount: course.holeCount,
    // Skutečný počet jamek, když je karta na delší kolo.
    ...(course.physicalHoles !== undefined ? { physicalHoles: course.physicalHoles } : {}),
    // Kolik má hřiště devítek - podle toho je v nabídce poznat resort, ze
    // kterého se kolo teprve skládá, ještě před stažením scorekarty.
    ...(Array.isArray(course.loops) && course.loops.length > 0
      ? { loops: course.loops.length }
      : {}),
    tees: (course.tees ?? []).length,
    // Bez normy odpaliště se hrací handicap nedá spočítat z indexu, takže je
    // užitečné to poznat ještě před stažením.
    rated:
      (course.tees ?? []).some((tee) => tee.slopeRating !== undefined) ||
      (course.loops ?? []).some((loop) =>
        (loop.tees ?? []).some((tee) => tee.slopeRating !== undefined),
      ),
  })
}

writeFileSync(join(distDir, 'index.json'), JSON.stringify(index))
mkdirSync(join(distDir, 'bez-karty'))
for (const [country, list] of Object.entries(bezKarty)) {
  writeFileSync(join(distDir, 'bez-karty', `${country}.json`), JSON.stringify(list))
}
// Které země soubor mají a kolik hřišť v něm je.
const pocty = Object.fromEntries(Object.entries(bezKarty).map(([country, list]) => [country, list.length]))
writeFileSync(join(distDir, 'bez-karty', 'index.json'), JSON.stringify(pocty))

// Země bez kódu mají `ZZ`, soubor vychází vždy. `cells` jsou stupňové čtverce
// s aspoň jedním hřištěm, podle nich telefon pozná i sousední země. Hřiště bez
// polohy je v `count`, v `cells` ne. `hash` se mění jen se souborem dané země.
const byCountry = new Map([['ZZ', []]])
for (const item of index) {
  const code = item.country ?? 'ZZ'
  if (!byCountry.has(code)) byCountry.set(code, [])
  byCountry.get(code).push(item)
}
mkdirSync(join(distDir, 'index'))
const countries = [...byCountry].sort(([a], [b]) => (a < b ? -1 : 1)).map(([code, items]) => {
  const text = JSON.stringify(items)
  writeFileSync(join(distDir, 'index', `${code}.json`), text)
  const cells = new Set(items.filter((item) => item.lat !== undefined).map((item) => `${Math.floor(item.lat)},${Math.floor(item.lon)}`))
  return { code, count: items.length, hash: createHash('sha256').update(text).digest('hex').slice(0, 12), cells: [...cells].sort() }
})
writeFileSync(join(distDir, 'index', 'countries.json'), JSON.stringify(countries))
writeFileSync(
  join(distDir, 'meta.json'),
  JSON.stringify(
    {
      builtAt: new Date().toISOString(),
      courses: index.length,
      license: 'ODbL-1.0',
      source: 'https://github.com/maciii/golf-courses',
    },
    null,
    2,
  ),
)

// Katalog čte aplikace z jiné domény; Pages posílají hvězdičkový CORS samy,
// tenhle soubor je jen pojistka pro jiný hosting.
writeFileSync(join(distDir, '_headers'), 'https://*\n  Access-Control-Allow-Origin: *\n')

const bytes = JSON.stringify(index).length
console.log(`hřišť:     ${index.length}`)
console.log(`bez karty: ${Object.values(pocty).reduce((a, b) => a + b, 0)}`)
console.log(`rejstřík:  ${(bytes / 1024).toFixed(1)} kB`)

// Web až nakonec: data pro aplikaci jsou v tu chvíli hotová a na webu nezávisí.
sestavWeb(root, distDir)
sestavChybi(courses, distDir)
