/**
 * Sestaví veřejný web do `dist/` vedle dat pro aplikaci.
 *
 * Volá se na konci `build.mjs`. Vznikají obyčejné HTML soubory pro každý jazyk
 * bez serveru a bez závislostí, takže web poběží na GitHub Pages, Cloudflare
 * i na vlastním serveru. `index.json`, `course/<id>.json` a `meta.json` patří
 * aplikaci a tenhle skript na ně nesahá.
 *
 *   /                      mapa, hledání a seznam zemí (česky, ostatní jazyky v /en/, /de/ …)
 *   /regions/at/tirol/     země a regiony, samotné /regions/ vede na hlavní stránku
 *   /course/achensee/      detail hřiště, hned vedle course/achensee.json
 *   /data/                 popis dat a licence
 *   /presmerovani.json     zrušená ID hřišť a jejich platné náhrady
 *
 * WEB_UCET=dev zapne účet se zkušebním přihlášením, používá ho místní náhled.
 * WEB_INDEX=1 píše odkazy včetně `index.html`, pro prohlížení bez serveru,
 * který by ho doplnil.
 */
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { jazyk, LANGS, nacti } from './web/data.mjs'
import { obrazekPolohy } from './web/poloha.mjs'
import { nastaveniJazyka, stranky } from './web/stranky.mjs'

/** Statický hosting neumí odpovědět 301, vyhledávače berou okamžité obnovení stejně. */
const odkazJinam = (href, canonical) =>
  `<!doctype html><meta charset="utf-8"><title>FairSome Golf Courses</title><link rel="canonical" href="${canonical}"><meta http-equiv="refresh" content="0;url=${href}"><a href="${href}">${canonical}</a>\n`

export function sestavWeb(root, distDir) {
  const data = nacti(root)
  if (process.env.WEB_UCET === 'dev') data.config.ucet = { api: '/api', dev: true }
  const web = join(root, 'web')
  const assets = join(distDir, 'assets')
  mkdirSync(assets, { recursive: true })
  for (const [from, to] of [
    ['src', ''], ['geo', 'geo'], ['ikony', 'ikony'], ['fotky', 'fotky'], ['vendor/leaflet', 'leaflet'], ['vendor/fonts', 'fonts'],
  ]) {
    if (existsSync(join(web, from))) cpSync(join(web, from), join(assets, to), { recursive: true })
  }

  const catalogue = {
    courses: data.courses.map((course) => ({
      id: course.id,
      n: course.name,
      ...(course.club && course.club !== course.name ? { k: course.club } : {}),
      ...(course.country ? { c: course.country } : {}),
      ...(course.region ? { r: course.region } : {}),
      ...(course.located ? { p: [+course.lat.toFixed(5), +course.lon.toFixed(5)] } : {}),
      ...(course.holeCount ? { h: course.physicalHoles ?? course.holeCount } : {}),
      // Par je za celou kartu, tak k němu patří i její délka.
      ...(course.physicalHoles ? { g: course.holeCount } : {}),
      ...(course.par ? { a: course.par } : {}),
      ...(course.pars ? {} : { x: 1 }),
      ...(course.verified ? { u: course.verified } : {}),
      ...(course.cards.length > 0 ? { d: course.cards.map((card) => card.id) } : {}),
      ...(course.photos?.length > 0 ? { f: course.photos[0].url } : {}),
    })),
    cards: data.cards.map(({ id, name, nameKey }) => ({ id, name, nameKey })),
  }
  writeFileSync(join(assets, 'katalog.json'), JSON.stringify(catalogue))
  // Server účtů z katalogu potřebuje jen karty, kvůli nim nemá číst všechna hřiště.
  writeFileSync(join(assets, 'karty.json'), JSON.stringify(data.cards.map((card) => ({
    id: card.id, name: card.name, courses: catalogue.courses.filter((course) => course.d?.includes(card.id)).map((course) => course.id),
  }))))

  const icon = (name, size, purpose = 'any') => ({ src: `ikony/${name}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose })
  writeFileSync(join(assets, 'manifest.json'), JSON.stringify({
    name: 'FairSome Golf Courses', short_name: 'Golf Courses', start_url: '../', scope: '../', display: 'browser',
    background_color: '#ffffff', theme_color: '#123F33',
    icons: [icon('icon-192', 192), icon('icon-512', 512), icon('icon-512-maskable', 512, 'maskable')],
  }))

  // Otisk obsahu v adrese: po vydání prohlížeč nesmí míchat starý skript s novými daty.
  // Data mají vlastní otisk a znají ho jen stránky, které je načítají (`data: true`).
  // Stránky hřišť se tak s každým novým hřištěm nemění a server je nemusí ukládat znovu.
  const otisk = (hash) => hash.digest('hex').slice(0, 8)
  const dataHash = createHash('sha256')
  for (const name of ['katalog.json', 'geo/regiony.json', 'geo/zeme.json']) dataHash.update(readFileSync(join(assets, name)))
  const dataVersion = otisk(dataHash)
  const scripts = readdirSync(join(web, 'src')).filter((name) => name.endsWith('.js'))
  const hash = createHash('sha256')
  for (const name of [...scripts, 'app.css']) {
    hash.update(readFileSync(join(assets, name)))
  }
  mkdirSync(join(assets, 'jazyk'))
  for (const lang of Object.keys(LANGS)) {
    const text = nastaveniJazyka({ ...data, l: jazyk(lang, data.texts[lang]) })
    hash.update(text)
    writeFileSync(join(assets, 'jazyk', `${lang}.js`), text)
  }
  mkdirSync(join(assets, 'poloha'))
  for (const course of data.courses) {
    const picture = obrazekPolohy(data, course)
    if (picture) writeFileSync(join(assets, 'poloha', `${course.id}.svg`), picture)
  }
  const version = otisk(hash)
  // Moduly se importují navzájem, takže otisk patří i do jejich importů.
  for (const name of scripts) {
    const path = join(assets, name)
    writeFileSync(path, readFileSync(path, 'utf8').replace(/(from '\.\/[\w-]+\.js)'/g, `$1?v=${version}'`))
  }

  // Pevné rozhraní: čte ho server při převodu známek a aplikace u uložených hřišť.
  writeFileSync(join(distDir, 'presmerovani.json'), JSON.stringify(data.moved))

  const suffix = process.env.WEB_INDEX ? 'index.html' : ''
  const today = new Date().toISOString().slice(0, 10)
  const urls = []
  let pages = 0
  for (const lang of Object.keys(LANGS)) {
    const context = { ...data, l: jazyk(lang, data.texts[lang]), version, dataVersion, suffix, today }
    for (const page of stranky(context)) {
      const path = (lang === 'cs' ? '' : `${lang}/`) + page.path
      const file = join(distDir, page.file ?? join(path, 'index.html'))
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, page.html)
      if (!page.file && !page.hidden) urls.push(path)
      pages++
    }
    const home = `${data.config.url}/${lang === 'cs' ? '' : `${lang}/`}`
    writeFileSync(join(distDir, lang === 'cs' ? '' : lang, 'regions', 'index.html'), odkazJinam(`../${suffix}`, home))
    for (const [old, { id: to }] of Object.entries(data.moved)) {
      const dir = join(distDir, lang === 'cs' ? '' : lang, 'course', old)
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'index.html'), odkazJinam(`../${to}/${suffix}`, `${home}course/${to}/`))
    }
  }

  const { url } = data.config
  // Jeden soubor smí mít nejvýš 50 000 adres, sitemap.xml je proto jen seznam částí.
  const sitemap = (name, tag, item, paths) => writeFileSync(
    join(distDir, name),
    `<?xml version="1.0" encoding="UTF-8"?>\n<${tag} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
      .map((path) => `<${item}><loc>${url}/${path}</loc></${item}>`)
      .join('\n')}\n</${tag}>\n`,
  )
  const parts = []
  for (let from = 0; from < urls.length; from += 40000) {
    parts.push(`sitemap-${parts.length + 1}.xml`)
    sitemap(parts.at(-1), 'urlset', 'url', urls.slice(from, from + 40000))
  }
  sitemap('sitemap.xml', 'sitemapindex', 'sitemap', parts)
  writeFileSync(join(distDir, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${url}/sitemap.xml\n`)
  console.log(`web:       ${pages} stránek, ${Object.keys(LANGS).length} jazyků`)
}
