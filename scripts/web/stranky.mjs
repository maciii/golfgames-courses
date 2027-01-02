/** Šablony stránek. Vrací `{ path, html }`, cesty jsou uvnitř jazyka a končí lomítkem. */
import { LANGS, slug } from './data.mjs'
import { obrazekPolohy } from './poloha.mjs'

const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
/** JSON uvnitř <script> nesmí obsahovat `</script>`. */
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c')
/** Odkazy z katalogu jen na web, ne `javascript:` a podobně. */
const safeUrl = (url) => (/^https?:\/\//.test(url ?? '') ? url : '')

/** Wikimedia umí poslat zmenšenou podobu, vlastní fotky už zmenšené jsou. */
const photoUrl = (url, width) => (url.includes('wikimedia.org') ? `${url}?width=${width}` : url)

const kind = (holes) => (!holes ? 'j0' : holes <= 9 ? 'j9' : holes <= 18 ? 'j18' : 'j27')
const dot = (holes) => `<i class="dot ${kind(holes)}" aria-hidden="true"></i>`
const countryPath = (code) => `regions/${code ? code.toLowerCase() : 'unknown'}/`
const regionPath = (code, region) => `${countryPath(code)}${slug(region)}/`

const ACCOUNT_TEXTS = 'signin signout signin_err mine_h e_server e_many'
const COURSE_TEXTS = 'length hcp_out no_rating'
const RATING_TEXTS = 'votes no_votes signin_rate star_of been unrate thanks'

/**
 * Nastavení, které mají všechny stránky jazyka stejné. Je v jednom souboru:
 * v každé z desítek tisíc stránek by zabralo desítky megabajtů.
 */
export const nastaveniJazyka = ({ l, config, moved }) => `window.FSGC=${json({
  lang: l.lang, locale: l.locale, moved, mapyKey: config.mapyKey, googleKey: config.googleKey,
  ...(config.ucet ? { ucet: config.ucet } : {}),
  t: pick(l.dictionary, `${COURSE_TEXTS}${config.ucet ? ` ${ACCOUNT_TEXTS} ${RATING_TEXTS}` : ''}`),
})}\n`

function rozvrzeni(ctx, page) {
  const { l, version, dataVersion, suffix, config } = ctx
  const { t, lang } = l
  // Všechny odkazy jsou relativní, aby web běžel i v podadresáři nebo v náhledu.
  const inner = page.path.split('/').length - 1
  const toLang = '../'.repeat(inner)
  const toRoot = '../'.repeat(inner + (lang === 'cs' ? 0 : 1))
  const href = (path) => (page.absolute ? `/${path}` : `${toLang}${path}` || './') + (path === '' || path.endsWith('/') ? suffix : '')
  const langHref = (code, path) => {
    const target = (code === 'cs' ? '' : `${code}/`) + path
    return (page.absolute ? `/${target}` : `${toRoot}${target}` || './') + suffix
  }
  const asset = (name) => `${page.absolute ? '/' : toRoot}assets/${name}?v=${version}`
  const canonical = (code) => `${config.url}/${code === 'cs' ? '' : `${code}/`}${page.path}`
  const nav = [['', 'nav_map', 'map'], ['cards/', 'cards', 'cards'], ...(config.ucet ? [['contribute/', 'nav_add', 'add']] : []), ['data/', 'nav_data', 'data']]
  const body = page.body({ href, asset })
  const settings = { root: page.absolute ? '/' : toRoot || './', base: page.absolute ? '/' : toLang || './', version, suffix, ...(page.data ? { data: dataVersion } : {}), ...page.settings }

  return `<!doctype html>
<html lang="${lang === 'no' ? 'nb' : lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
<meta name="theme-color" content="#123F33">
${page.absolute || page.hidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical(lang)}">
${Object.keys(LANGS).map((code) => `<link rel="alternate" hreflang="${code === 'no' ? 'nb' : code}" href="${canonical(code)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${canonical('en')}">
<meta property="og:title" content="${esc(page.title)}"><meta property="og:description" content="${esc(page.description)}"><meta property="og:type" content="website"><meta property="og:url" content="${canonical(lang)}">${page.image ? `<meta property="og:image" content="${esc(page.image)}">` : ''}`}
<link rel="icon" href="${asset('ikony/favicon.ico')}" sizes="32x32">
<link rel="icon" href="${asset('ikony/favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${asset('ikony/apple-touch-icon.png')}">
<link rel="manifest" href="${asset('manifest.json')}">
<link rel="preload" href="${asset('fonts/sofia-sans-latin-wght-normal.woff2').split('?')[0]}" as="font" type="font/woff2" crossorigin>
${page.leaflet ? `<link rel="stylesheet" href="${asset('leaflet/leaflet.css')}">\n` : ''}<link rel="stylesheet" href="${asset('app.css')}">
${page.jsonLd ? `<script type="application/ld+json">${json(page.jsonLd)}</script>\n` : ''}</head>
<body class="${page.kind}">
<header class="top">
<a class="brand" href="${href('')}"><img src="${asset('ikony/icon.svg')}" alt="" width="32" height="32">FairSome Golf Courses</a>
<nav class="menu" aria-label="${esc(t('nav_main'))}">${nav.map(([path, key, id]) => `<a href="${href(path)}"${id === page.nav ? ' aria-current="page"' : ''}>${esc(t(key))}</a>`).join('')}</nav>
<details class="lang"><summary aria-label="${esc(t('language'))}: ${LANGS[lang]}"><span class="full">${LANGS[lang]}</span><span class="short">${lang.toUpperCase()}</span></summary><div>${Object.entries(LANGS).map(([code, name]) => `<a lang="${code}" href="${langHref(code, page.absolute || page.hidden ? '' : page.path)}"${code === lang ? ' aria-current="true"' : ''}>${name}</a>`).join('')}</div></details>${config.ucet ? '\n<div class="account" id="ucet"></div>' : ''}
</header>
${body}
<script type="application/json" id="nastaveni">${json(settings)}</script>
<script defer src="${asset(`jazyk/${lang}.js`)}"></script>
${page.leaflet ? `<script defer src="${asset('leaflet/leaflet.js')}"></script>\n` : ''}<script type="module" src="${asset(page.script === 'spolecne.js' && config.ucet ? 'ucet.js' : page.script)}"></script>
</body>
</html>
`
}

const pick = (dictionary, keys) => Object.fromEntries(keys.split(' ').map((key) => [key, dictionary[key]]))
const MAP_TEXTS = 'zoom_in zoom_out basemap borders bm_own bm_aerial outlines holes or_more close load_err'

function mapa(ctx) {
  const { l, courses, countries } = ctx
  const { t } = l
  const chip = (filter, value, text, label = '') => `<button class="chip" type="button" aria-pressed="false"${label ? ` aria-label="${esc(label)}"` : ''} data-filter="${filter}" data-value="${esc(value)}">${text}</button>`
  return {
    path: '', kind: 'map-page', nav: 'map', leaflet: true, script: 'mapa.js', data: true,
    title: `${t('nav_map')} | FairSome Golf Courses`,
    description: t('desc_map'),
    settings: {
      t: pick(l.dictionary, `${MAP_TEXTS} courses h1_map all_countries filters show remove clear all_regions verified open_detail no_gps without_gps whole empty_h empty_p more age_ok age_none no_country par ${ctx.config.ucet ? 'better' : ''} ${ctx.cards.filter((card) => card.nameKey).map((card) => card.nameKey).join(' ')}`),
    },
    body: ({ href }) => `<main class="finder browse">
<section class="panel" id="panel" aria-label="${esc(t('nav_map'))}">
<button class="grip" id="uchyt" type="button" aria-hidden="true" tabindex="-1"></button>
<div class="search">
<h1 id="nadpis" aria-live="polite">${esc(t('h1_map', { n: courses.length }))}</h1>
<div class="row"><label class="grow"><span class="sr">${esc(t('search'))}</span><input id="hledat" type="search" autocomplete="off" placeholder="${esc(t('search_ph'))}"></label>
<button class="btn plain" id="filtry" type="button" aria-expanded="false" aria-controls="panel-filtru">${esc(t('filters'))}</button></div>
<div class="active" id="aktivni"></div>
</div>
<noscript><p class="pad">${esc(t('js_off'))}</p></noscript>
<details class="results" id="mista"><summary>${esc(l.count('n_countries', countries.filter((item) => item.code).length))}</summary><ul class="places">${countries.map((item) => radek(href(countryPath(item.code)), l.country(item.code), item.courses.length)).join('')}</ul></details>
<div class="results" id="vysledky" hidden>
<ul class="places" id="nalezena"></ul>
<div class="sort"><span id="bezpolohy"></span><label>${esc(t('sort'))} <select id="razeni"><option value="name">${esc(t('sort_name'))}</option><option value="new">${esc(t('sort_new'))}</option>${ctx.config.ucet ? `<option value="rating">${esc(t('sort_rating'))}</option>` : ''}</select></label></div>
<ul id="seznam"></ul>
<div class="pad" id="konec"></div>
</div>
<div class="filters" id="panel-filtru" role="dialog" aria-label="${esc(t('filters'))}" hidden>
<div class="head"><h2>${esc(t('filters'))}</h2><button class="icon" type="button" data-close aria-label="${esc(t('close'))}">${CROSS}</button></div>
<div class="body">
<fieldset><legend>${esc(t('holes_count'))}</legend><div class="chips">${[['9', l.count('holes', 9)], ['18', l.count('holes', 18)], ['27', '27+', t('or_more', { n: 27 })]].map(([value, text, label]) => chip('holes', value, `${dot(+value)}${esc(text)}`, label)).join('')}</div></fieldset>
<div class="row half"><label><b>${esc(t('country'))}</b><select id="zeme"><option value="">${esc(t('all_countries'))}</option></select></label>
<label><b>${esc(t('region'))}</b><select id="region" disabled><option value="">${esc(t('all_regions'))}</option></select></label></div>
${ctx.config.ucet ? `<fieldset><legend>${esc(t('rated_h'))}</legend><div class="chips">${[4, 4.5].map((n) => chip('stars', n, esc(t('better', { n: l.number(n, 1) })))).join('')}</div></fieldset>\n` : ''}<fieldset><legend>${esc(t('cards'))}</legend><div class="chips">${ctx.cards.map((card) => chip('card', card.id, `${esc(l.cardName(card))} <small>${Object.keys(card.courses).length}</small>`)).join('')}</div><p class="note"><a href="${href('cards/')}">${esc(t('c_all'))}</a></p></fieldset>
<fieldset><legend>${esc(t('age'))}</legend><div class="chips">${[['ok', 'age_ok'], ['none', 'age_none']].map(([value, key]) => chip('age', value, esc(t(key)))).join('')}</div></fieldset>
</div>
<div class="foot"><button class="btn plain" type="button" data-reset>${esc(t('clear'))}</button><button class="btn grow" type="button" data-close id="ukaz"></button></div>
</div>
</section>
<section class="mapbox" aria-label="${esc(t('map'))}"><div id="mapa"></div><article class="card" id="karta" hidden></article></section>
</main>`,
  }
}

const CROSS = '<svg aria-hidden="true" width="18" height="18"><path d="M2 2l14 14M16 2 2 16" stroke="#10241B" stroke-width="2.3"/></svg>'

function vyhoda(l, perk, today) {
  const valid = l.perkValidity(perk, today)
  return `<div class="deal perk"><strong>${l.perkRules(perk).map(esc).join('<br>')}</strong><span>${esc(l.perkFor(perk))}<br><b class="${valid.ok ? 'ok' : 'warn'}">${esc(valid.text)}</b> ${esc(l.t('verified', { d: l.date(perk.checked) }))}</span><a href="${esc(perk.url)}" rel="noopener">${esc(new URL(perk.url).hostname.replace(/^www\./, ''))}</a></div>`
}

const cardPath = (card) => `cards/${card.id}/`

function karta(l, card, today, href, extra = '') {
  const valid = l.cardValidity(card, today)
  return `<div class="deal"><strong><a href="${href(cardPath(card))}">${esc(l.cardName(card))}</a></strong><span>${extra ? `<b>${esc(extra)}</b><br>` : ''}${esc(l.cardTerms(card))}<br><b class="${valid.ok ? 'ok' : 'warn'}">${esc(valid.text)}</b> ${esc(l.t('verified', { d: l.date(card.checked) }))}</span><a href="${esc(card.url)}" rel="noopener">${esc(new URL(card.url).hostname.replace(/^www\./, ''))}</a></div>`
}

function cisla(items) {
  return `<dl class="figures">${items.map(([value, text, attribute = '']) => `<div><dt>${esc(text)}</dt><dd${attribute}>${value}</dd></div>`).join('')}</dl>`
}

/** Řádek panelu: odkaz, pruh s podílem a počet. */
const radek = (href, name, n, max) =>
  `<li><a href="${href}"><span>${esc(name)}</span>${max ? `<span class="bar" aria-hidden="true"><i style="width:${Math.round((n / max) * 100)}%"></i></span>` : ''}<small>${n}</small></a></li>`

/** Praporky odehraných hřišť a známky doplní `regiony.js`, bez skriptu by stejně nefungovaly. */
const radkyHrist = ({ l }, courses, href) =>
  courses.map((course) => `<li><a href="${href(`course/${course.id}/`)}">${esc(course.name)}<small>${dot(course.physicalHoles ?? course.holeCount)} ${[course.physicalHoles ?? course.holeCount, course.par && `${esc(l.t('par').toLowerCase())} ${course.par}${course.physicalHoles ? ` (${esc(l.count('holes', course.holeCount))})` : ''}`].filter(Boolean).join(', ')}</small></a></li>`).join('')

/** Mapa pokračuje z hlavní stránky do země a do regionu. Každý krok má vlastní adresu. */
function regiony(ctx) {
  const { l, countries } = ctx
  const { t, country, count } = l
  const page = ({ path, title, heading, sum, crumbs = [], find, list, note = '', more = '', settings = {} }) => ({
    path, kind: 'map-page', nav: 'map', leaflet: true, script: 'regiony.js', data: true,
    title, description: t('desc_reg', { r: heading }),
    settings: { country: '', region: '', ...settings, t: pick(l.dictionary, `${MAP_TEXTS} whole courses played${ctx.config.ucet ? ' played_acc played_note' : ''}`) },
    body: ({ href }) => `<main class="finder browse">
<div class="mapbox"><div id="mapa" role="region" aria-label="${esc(t('map'))}"></div></div>
<section class="panel" id="panel" aria-label="${esc(t('nav_regions'))}">
<button class="grip" id="uchyt" type="button" aria-hidden="true" tabindex="-1"></button>
<div class="search">${crumbs.length > 0 ? `<nav class="crumbs">${crumbs.map(([to, name]) => `<a href="${href(to)}">${esc(name)}</a>`).join('<span aria-hidden="true">/</span>')}</nav>` : ''}
<h1>${esc(heading)}</h1><p class="note">${esc(sum)}</p>
${find ? `<label><span class="sr">${esc(find)}</span><input id="hledat" type="search" autocomplete="off" placeholder="${esc(find)}"></label>` : ''}</div>
<div class="results" id="mista"><ul class="places">${list(href)}</ul><p class="pad" id="konec" hidden>${esc(t('empty_h'))}</p>${more ? more(href) : ''}${note}</div>
</section></main>`,
  })

  const pages = []
  for (const item of countries) {
    const list = [...item.regions]
      .map(([name, courses]) => ({ name, courses }))
      .sort((a, b) => b.courses.length - a.courses.length || a.name.localeCompare(b.name, l.locale))
    const unknown = item.courses.filter((course) => !course.region)
    const settings = { country: item.code, links: Object.fromEntries(list.map((entry) => [entry.name, slug(entry.name)])) }
    const name = country(item.code)
    const playedNote = `<p class="note pad" id="odehrano-text">${esc(t('played_note'))}</p>`
    pages.push(page({
      path: countryPath(item.code), title: `${name}: ${count('courses', item.courses.length)} | FairSome Golf Courses`, heading: name,
      sum: [count('courses', item.courses.length), ...(list.length > 0 ? [count('n_regions', list.length)] : [])].join(', '),
      crumbs: [['', t('all_countries')]], find: list.length > 5 ? t('find_region') : '', settings,
      list: (href) => list.map((entry) => radek(href(regionPath(item.code, entry.name)), entry.name, entry.courses.length, list[0].courses.length)).join(''),
      more: unknown.length > 0 && ((href) => `${list.length > 0 ? `<h2>${esc(t('no_region'))}</h2>` : ''}<ul class="places own">${radkyHrist(ctx, unknown, href)}</ul>`),
      note: unknown.length > 0 ? playedNote : '',
    }))
    for (const region of list) {
      pages.push(page({
        path: regionPath(item.code, region.name), title: `${region.name}, ${name}: ${count('courses', region.courses.length)} | FairSome Golf Courses`,
        heading: region.name, sum: count('courses', region.courses.length),
        crumbs: [['', t('all_countries')], [countryPath(item.code), name]], settings: { ...settings, region: region.name },
        list: () => '', more: (href) => `<ul class="places own">${radkyHrist(ctx, region.courses, href)}</ul>${dealy(ctx, region.courses, href)}`,
        note: playedNote,
      }))
    }
  }
  return pages
}

function dealy({ l, cards, today }, courses, href) {
  const used = cards.map((card) => [card, courses.filter((course) => course.cards.includes(card)).length]).filter(([, n]) => n > 0)
  if (used.length === 0) return ''
  return `<div class="deals"><h3>${esc(l.t('cards_region'))}</h3>${used.map(([card, n]) => karta(l, card, today, href, l.t('n_of_m', { n, m: courses.length }))).join('')}</div>`
}

const COLOURS = { white: '#fff', yellow: '#FFD21F', blue: '#2F6FD0', red: '#D93A2B', black: '#1B1B1B', orange: '#F08A24', green: '#3E8E5A', gold: '#C9A13B', silver: '#B9BEC2' }

/** Jamky po devítkách: hlavička, par, index. */
function scorekarta(l, pars, index, first = 1) {
  const { t } = l
  const rows = []
  for (let from = 0; from < pars.length; from += 9) {
    const part = pars.slice(from, from + 9)
    const si = index?.slice(from, from + 9)
    rows.push(`<div class="scroll"><table class="score"><thead><tr><th scope="col">${esc(t('hole'))}</th>${part.map((_, i) => `<th scope="col">${first + from + i}</th>`).join('')}<th scope="col">${esc(t('total'))}</th></tr></thead><tbody><tr class="pars"><th scope="row">${esc(t('par'))}</th>${part.map((par) => `<td>${par}</td>`).join('')}<td>${part.reduce((a, b) => a + b, 0)}</td></tr>${si?.length ? `<tr><th scope="row">Index</th>${si.map((value) => `<td>${value}</td>`).join('')}<td></td></tr>` : ''}</tbody></table></div>`)
  }
  return rows.join('')
}

/** Norma odpaliště pro obě pohlaví. Bez `ratings` nevíme, pro koho platí, tak ji ukazujeme oběma. */
function normy(tee, par) {
  const own = { cr: tee.courseRating, sr: tee.slopeRating, par: tee.par ?? par, h: tee.holeCount }
  const of = (rating) => (rating ? { cr: rating.courseRating, sr: rating.slopeRating, par: rating.par ?? tee.par ?? par, h: rating.holeCount ?? tee.holeCount } : null)
  const both = tee.ratings ? { men: of(tee.ratings.men), women: of(tee.ratings.women) } : { men: own, women: own }
  return { id: tee.id, name: tee.name, m: tee.distance ?? null, ...both }
}

function detail(ctx, course) {
  const { l, today } = ctx
  const { t } = l
  const loops = course.loops?.length > 0 ? course.loops : null
  const parts = []
  let start = 0
  for (const loop of loops ?? [{ holeCount: course.holeCount, tees: course.tees }]) {
    const end = start + loop.holeCount
    const pars = (course.pars ?? []).slice(start, end)
    const index = course.strokeIndex?.slice(start, end)
    const women = course.women && {
      pars: (course.women.pars ?? course.pars).slice(start, end),
      index: (course.women.strokeIndex ?? course.strokeIndex)?.slice(start, end),
    }
    const par = course.pars ? pars.reduce((a, b) => a + b, 0) : course.par
    parts.push({ name: loop.name, holes: loop.holeCount, par, pars, index, women, tees: (loop.tees ?? []).map((tee) => normy(tee, par)) })
    start = end
  }
  const split = Boolean(course.women) || [...(course.tees ?? []), ...(loops ?? []).flatMap((loop) => loop.tees ?? [])].some((tee) => tee.ratings)
  const first = parts[0].tees[0]
  const shown = first?.men ?? first?.women
  const rating = (value, digits) => (value === undefined || value === null ? '–' : l.number(value, digits))
  const photo = course.photos?.find((item) => safeUrl(item.url))
  const picture = !photo && obrazekPolohy(ctx, course)
  const club = course.club && course.club !== course.name ? course.club : ''
  const place = l.place(course)
  const fresh = course.verified && (Date.parse(today) - Date.parse(course.verified)) / 864e5 <= 365
  const source = course.attribution?.match(/https?:\/\/[^\s;,)]+/)?.[0]
  const contact = course.contact ?? {}
  const position = course.located ? `${l.number(course.lat, 4)}, ${l.number(course.lon, 4)}` : ''
  const google = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([course.name, club, course.country ? l.country(course.country) : ''].filter(Boolean).join(' '))}`
  const foreign = l.lang === 'cs' ? '' : ' lang="cs"'
  const { history } = course

  return {
    path: `course/${course.id}/`, kind: 'text-page', script: 'hriste.js',
    title: `${course.name}, ${place} | FairSome Golf Courses`,
    description: t('desc_course', { x: `${course.name}, ${place}` }),
    image: photo ? photoUrl(photo.url, 1280) : '',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'GolfCourse', name: course.name,
      ...(safeUrl(contact.web) ? { url: contact.web } : {}), ...(contact.phone ? { telephone: contact.phone } : {}),
      ...(course.country ? { address: { '@type': 'PostalAddress', addressCountry: course.country, ...(course.region ? { addressRegion: course.region } : {}) } } : {}),
      ...(course.located ? { geo: { '@type': 'GeoCoordinates', latitude: course.lat, longitude: course.lon } } : {}),
    },
    settings: {
      ...(course.women?.pars && !loops ? { par: { men: parts[0].par, women: course.women.pars.reduce((a, b) => a + b, 0) } } : {}),
      parts: parts.map(({ name, tees, women }) => ({ name, tees, women: Boolean(women) })),
      course: course.id,
    },
    body: ({ href, asset }) => {
      // Server zná jen hřiště z index.json, návrh ani známku k hřišti bez parů nepřijme.
      const ucet = ctx.config.ucet && course.pars
      const add = (kind, key) => (ucet ? `<p><a href="${href('contribute/')}?kind=${kind}&amp;course=${esc(course.id)}">${esc(t(key))}</a></p>` : '')
      return `<main>
<div class="hero">
${photo ? `<figure><img src="${esc(photoUrl(photo.url, 1280))}" alt="${esc(course.name)}" referrerpolicy="no-referrer"><figcaption>${esc(t('photo', { a: photo.author }))}, ${photo.url.includes('wikimedia.org') ? `<a href="${esc(safeUrl(photo.page) || photo.url)}" rel="noopener">Wikimedia Commons</a>, ` : ''}${esc(photo.license)}</figcaption></figure>` : picture ? `<img class="place" src="${asset(`poloha/${course.id}.svg`)}" alt="${esc(`${t('map')}: ${place}`)}">` : ''}
<div class="wrap heading"><div class="grow"><a class="back" href="${href('')}">${esc(t('map_btn'))}</a><h1>${esc(course.name)}</h1><p>${esc([club, place].filter(Boolean).join(', '))}</p></div>
${cisla([
  [course.physicalHoles ?? (loops ? course.holeCount : parts[0].holes) ?? '–', t('col_holes')],
  [(loops ? course.par : parts[0].par) ?? '–', course.physicalHoles ? `${t('par')} (${l.count('holes', course.holeCount)})` : t('par'), ' id="par"'],
  ...(first ? [[first.m ? `${l.number(first.m)} m` : '–', [parts[0].name, first.name, t('length')].filter(Boolean).join(', '), ' id="delka"'], [rating(shown?.cr, 1), 'Course Rating', ' id="cr"'], [rating(shown?.sr), 'Slope Rating', ' id="sr"']] : []),
])}</div></div>
<div class="wrap columns"><div class="content">
<section><h2>${esc(t('scorecard'))}</h2>
${loops ? `<div class="chips" role="group" aria-label="${esc(t('loop'))}">${parts.map((part, i) => `<button class="chip" type="button" data-part="${i}" aria-pressed="${i === 0}">${esc(part.name)}</button>`).join('')}</div>` : ''}
${split ? `<div class="chips" role="group">${['men', 'women'].map((sex) => `<button class="chip" type="button" data-sex="${sex}" aria-pressed="${sex === 'men'}">${esc(t(sex))}</button>`).join('')}</div>` : ''}
${parts.map((part, i) => `<div class="part stack" data-part-body="${i}">
<div class="tees" role="group" aria-label="${esc(t('tees'))}">${part.tees.map((tee, j) => `<button type="button" data-tee="${j}" aria-pressed="${j === 0}"><i style="background:${COLOURS[tee.id.split('-')[0]] ?? '#DCE5DD'}" aria-hidden="true"></i>${esc(tee.name)} <span>${tee.men?.sr ? `${rating(tee.men.cr, 1)} / ${rating(tee.men.sr)}` : esc(t('no_rating'))}</span></button>`).join('')}</div>
<div data-card="men">${scorekarta(l, part.pars, part.index)}</div>${part.women ? `<div data-card="women">${scorekarta(l, part.women.pars, part.women.index)}</div>` : ''}</div>`).join('')}
${course.strokeIndex?.length ? '' : `<p class="note">${esc(t(course.pars ? 'no_si' : 'no_pars'))}</p>`}${add('oprava', 'suggest')}</section>
<section><h2>${esc(t('cards'))}</h2>${course.cards.map((card) => karta(l, card, today, href, l.cardDays(card.courses[course.id]))).join('') || `<p>${esc(t('no_cards'))}</p>`}${course.cards.length > 0 ? `<p class="note">${esc(t('cards_note'))}</p>` : ''}${add('karta', 'know_card')}</section>
${course.perks.length > 0 ? `<section><h2>${esc(t('v_h'))}</h2>${course.perks.map((perk) => vyhoda(l, perk, today)).join('')}<p class="note">${esc(t('v_note'))}</p></section>` : ''}
${ucet ? `<section><h2>${esc(t('rated_h'))}</h2><div class="mark" id="znamka"></div><div class="mine"><strong>${esc(t('been'))}</strong><span id="moje"></span></div></section>` : ''}
${history?.founded || history?.notes || history?.architect ? `<section><h2>${esc(t('history'))}</h2>${history.founded ? `<p class="year">${esc(t('founded', { y: history.founded }))}</p>` : ''}${history.architect ? `<p>${esc(t('architect', { x: history.architect }))}</p>` : ''}${history.notes ? `<p${foreign}>${esc(history.notes)}</p>` : ''}${safeUrl(history.source) ? `<a href="${esc(history.source)}" rel="noopener">${esc(t('hist_src'))}</a>` : ''}</section>` : ''}
<section class="inline"><h2>${esc(t('google_h'))}</h2><a class="btn plain" href="${esc(google)}" rel="noopener">${esc(t('open_google'))}</a></section>
</div>
<aside>
${!loops && course.holeCount === 18 ? `<section class="hcp" id="hcp" hidden><h2>${esc(t('hcp_h'))}</h2><label>${esc(t('hcp_in'))}<input id="hi" inputmode="decimal" autocomplete="off" value="${l.number(18.4, 1)}"></label><p><output id="rany" for="hi"></output> <span id="rany-text"></span></p></section>` : ''}
<section><h2>${esc(t('contact_h'))}</h2><dl class="facts">${[
  ['web', contact.web, safeUrl(contact.web), contact.web?.replace(/^https?:\/\/(www\.)?|\/$/g, '')],
  ['phone', contact.phone, `tel:${contact.phone?.replace(/[^+\d]/g, '')}`, contact.phone],
  ['email', contact.email, `mailto:${contact.email}`, contact.email],
  ['map', position, `https://www.openstreetmap.org/?mlat=${course.lat}&mlon=${course.lon}#map=15/${course.lat}/${course.lon}`, position],
].filter(([, value]) => value).map(([key, , url, text]) => `<div><dt>${esc(t(key))}</dt><dd>${url ? `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>` : esc(text)}</dd></div>`).join('')}</dl>${course.contact ? '' : `<p class="note">${esc(t('no_contact'))}</p>`}${course.located ? '' : `<p class="note">${esc(t('no_gps'))}</p>`}</section>
${course.nearby.length > 0 ? `<section><h2>${esc(t('nearby'))}</h2><ul class="near">${course.nearby.map(({ course: other, km }) => `<li><a href="${href(`course/${other.id}/`)}">${esc(other.name)}</a><span>${l.number(Math.round(km))} km</span></li>`).join('')}</ul></section>` : ''}
<section><h2>${esc(t('age_h'))}</h2><p><b>${esc(t('a_pars'))}</b><br>${course.verified ? `${esc(l.date(course.verified))}. <span class="${fresh ? 'ok' : 'old'}">${esc(t(fresh ? 'a_ok' : 'a_old'))}</span>` : `<span class="old">${esc(t('a_none'))}</span>`}</p>${course.attribution ? `<p class="note"${foreign}>${esc(course.attribution.replace(/:?\s*https?:\/\/[^\s;,)]+/, ''))}</p>` : ''}${source ? `<a href="${esc(source)}" rel="noopener">${esc(t('open_src'))}</a>` : ''}</section>
</aside></div></main>`
    },
  }
}

/** Přehled slevových karet a stránka každé z nich. */
function karty(ctx) {
  const { l, cards, courses, countries, today } = ctx
  const { t } = l
  const used = cards
    .map((card) => ({ card, list: courses.filter((course) => course.cards.includes(card)) }))
    .sort((a, b) => b.list.length - a.list.length)
  const index = {
    path: 'cards/', kind: 'text-page', nav: 'cards', script: 'spolecne.js',
    title: `${t('cards')} | FairSome Golf Courses`, description: used.map(({ card }) => l.cardName(card)).join(', '),
    body: ({ href }) => `<main class="wrap"><h1>${esc(t('cards'))}</h1><div class="stack">${used.map(({ card, list }) => karta(l, card, today, href, l.count('courses', list.length))).join('')}</div><p class="note">${esc(t('cards_note'))}</p></main>`,
  }

  return [index, ...used.map(({ card, list }) => {
    const name = l.cardName(card)
    const valid = l.cardValidity(card, today)
    const places = countries
      .map((item) => ({ code: item.code, courses: list.filter((course) => (course.country ?? '') === item.code) }))
      .filter((item) => item.courses.length > 0)
      .sort((a, b) => b.courses.length - a.courses.length)
    const terms = new Map(list.map((course) => [course, l.cardDays(card.courses[course.id])]))
    const withTerms = [...terms.values()].some(Boolean)
    const buy = safeUrl(card.buy?.url)
    return {
      path: cardPath(card), kind: 'text-page', nav: 'cards', script: 'spolecne.js',
      title: `${name} | FairSome Golf Courses`, description: t('c_desc', { x: name }),
      body: ({ href }) => `<main><div class="hero"><div class="wrap heading tall"><div class="grow"><a class="back" href="${href('cards/')}">${esc(t('c_all'))}</a><h1>${esc(name)}</h1><p class="lead">${esc(l.cardTerms(card))}</p><p>${esc(valid.text)}</p><p class="row wraprow">${buy ? `<a class="btn" href="${esc(buy)}" rel="noopener">${esc(t(card.buy.own ? 'c_buy_own' : 'c_buy'))}</a>` : ''}<a class="btn plain" href="${href('')}?card=${esc(card.id)}">${esc(t('c_map'))}</a></p></div>${cisla([
        ...(card.price ? [[esc(l.price(card.price)), t('c_price')]] : []),
        [list.length, t('in_cat')], [places.length, t('c_countries')],
      ])}</div></div>
<div class="wrap"><div class="title"><h2 class="big">${esc(t('c_where'))}</h2><a href="${esc(card.url)}" rel="noopener">${esc(t('c_site'))}</a><span class="note">${esc(t('verified', { d: l.date(card.checked) }))}</span></div>
<p class="note">${esc(t('c_missing'))} ${esc(t('cards_note'))}</p>
${places.map((item, i) => `<details class="land"${places.length <= 3 || (i === 0 && item.courses.length <= 60) ? ' open' : ''}><summary>${esc(l.country(item.code))} <small>${item.courses.length}</small></summary><div class="scroll"><table class="list"><thead><tr><th scope="col">${esc(t('course'))}</th><th scope="col" class="wide">${esc(t('region'))}</th>${withTerms ? `<th scope="col">${esc(t('c_terms'))}</th>` : ''}</tr></thead><tbody>${item.courses.map((course) => `<tr><td><a href="${href(`course/${course.id}/`)}">${esc(course.name)}</a></td><td class="wide">${esc(course.region || '–')}</td>${withTerms ? `<td>${esc(terms.get(course) || t('c_daily'))}</td>` : ''}</tr>`).join('')}</tbody></table></div></details>`).join('')}</div></main>`,
    }
  })]
}

function popis(ctx) {
  const { l, courses, countries } = ctx
  const { t } = l
  const rated = courses.filter((course) => [...(course.tees ?? []), ...(course.loops ?? []).flatMap((loop) => loop.tees ?? [])].some((tee) => tee.slopeRating))
  const max = countries[0].courses.length
  return {
    path: 'data/', kind: 'text-page', nav: 'data', script: 'spolecne.js',
    title: `${t('d_h1')} | FairSome Golf Courses`, description: t('d_p'),
    body: ({ href, asset }) => {
      const root = asset('').replace(/assets\/.*$/, '') || './'
      const file = (url, name, key) => `<p><a href="${root}${url}"><code>/${name}</code></a><br>${esc(t(key))}</p>`
      return `<main><div class="hero"><div class="wrap heading tall"><div class="grow"><h1>${esc(t('d_h1'))}</h1><p class="lead">${esc(t('d_p'))}</p><p class="row wraprow"><a class="btn" href="${root}index.json">${esc(t('d_json'))}</a><a class="btn plain" href="https://github.com/maciii/golf-courses" rel="noopener">${esc(t('d_git'))}</a></p></div>${cisla([[courses.length, t('in_cat')], [courses.filter((course) => course.located).length, t('with_gps')], [rated.length, t('with_slope')]])}</div></div>
<div class="wrap columns"><section class="content"><h2>${esc(t('d_cov'))}</h2><nav class="bars" aria-label="${esc(t('d_cov'))}">${countries.map((item) => `<a href="${href(countryPath(item.code))}"><span>${esc(l.country(item.code))}</span><span class="bar" aria-hidden="true"><i style="width:${((item.courses.length / max) * 100).toFixed(1)}%"></i></span><strong>${item.courses.length}</strong></a>`).join('')}</nav></section>
<aside><section><h2>${esc(t('d_where'))}</h2>${file('index.json', 'index.json', 'd_index')}${file('course/achensee.json', 'course/achensee.json', 'd_course')}${file('meta.json', 'meta.json', 'd_meta')}</section><section><h2>${esc(t('lic_h'))}</h2><p>${esc(t('lic_p'))}</p></section>${ctx.config.ucet ? `<section class="cta"><h2>${esc(t('cta_h'))}</h2><p>${esc(t('cta_p'))}</p><a class="btn" href="${href('contribute/')}?kind=nove">${esc(t('k_new'))}</a></section>` : ''}</aside></div></main>`
    },
  }
}

function prispet(ctx) {
  const { l } = ctx
  const { t } = l
  const kinds = [['oprava', 'k_fix'], ['karta', 'k_card'], ['nove', 'k_new'], ['fotka', 'k_photo']]
  const field = (name, key, attributes = '') => `<label>${esc(t(key))}<input name="${name}" autocomplete="off" ${attributes}></label>`
  return {
    path: 'contribute/', kind: 'text-page', nav: 'add', script: 'prispet.js', data: true,
    title: `${t('nav_add')} | FairSome Golf Courses`, description: `${t('add_h')}. ${t('add_p')}`,
    settings: {
      cards: ctx.cards.map((card) => ({ id: card.id, name: l.cardName(card) })),
      t: pick(l.dictionary, 'men women k_card k_new k_photo missing none_yet lat lon web phone email no_country c_daily d_week d_weekend s_pending s_question s_approved s_rejected answer reply sent f_photo f_file f_pick e_nothing e_range e_location e_contact e_source e_name e_rights e_file load_err'),
    },
    body: () => `<main class="wrap contribute"><div><h1>${esc(t('add_h'))}</h1><p>${esc(t('add_p'))}</p></div>
<noscript><p>${esc(t('js_off'))}</p></noscript>
<section class="gate" id="brana" hidden><div class="grow"><h2>${esc(t('first_h'))}</h2><p>${esc(t('first_p'))}</p></div><button class="btn" type="button" id="prihlasit">${esc(t('signin_google'))}</button></section>
<div class="stack" id="uvnitr" hidden>
<form id="navrh" class="proposal" novalidate>
<div class="chips" role="group" aria-label="${esc(t('what'))}">${kinds.map(([id, key]) => `<button class="chip" type="button" data-kind="${id}" aria-pressed="false">${esc(t(key))}</button>`).join('')}</div>
<div class="fields">
<label data-for="oprava karta fotka">${esc(t('course'))}<input id="p-hriste" list="hriste" autocomplete="off" placeholder="${esc(t('f_pick'))}"><datalist id="hriste"></datalist></label>
<div class="stack" data-for="oprava" id="udaje"><fieldset><legend>${esc(t('f_norms'))}</legend><div id="normy"></div></fieldset><fieldset><legend>${esc(t('f_loc'))}</legend><div class="pair" id="kontakt"></div></fieldset></div>
<div class="pair" data-for="karta"><label>${esc(t('f_card'))}<select name="card">${ctx.cards.map((card) => `<option value="${esc(card.id)}">${esc(l.cardName(card))}</option>`).join('')}<option value="">${esc(t('f_other'))}</option></select></label><label id="p-jina" hidden>${esc(t('f_cardname'))}<input name="cardName" maxlength="120"></label>${field('percent', 'f_percent', 'inputmode="numeric"')}<label>${esc(t('f_days'))}<select name="days"><option value="all">${esc(t('c_daily'))}</option><option value="week">${esc(t('d_week'))}</option><option value="weekend">${esc(t('d_weekend'))}</option></select></label>${field('url', 'f_url', 'type="url" maxlength="200" placeholder="https://"')}</div>
<div class="pair" data-for="nove">${field('name', 'f_name', 'maxlength="120"')}${field('region', 'f_place', 'maxlength="200"')}${field('web', 'f_web', 'type="url" maxlength="200" placeholder="https://"')}</div>
<div class="stack" data-for="fotka">${field('author', 'f_author', 'maxlength="120"')}<label class="check"><input type="checkbox" name="rights"><span>${esc(t('f_rights'))}</span></label></div>
<label class="drop"><span id="p-soubor">${esc(t('f_file'))}</span><input type="file" name="file" accept="image/*,application/pdf"></label>
${field('source', 'f_source', 'maxlength="500"')}
</div>
<aside><h2>${esc(t('changes_h'))}</h2><dl id="zmeny"></dl><p class="warn" id="chyba" role="alert"></p><button class="btn" id="odeslat">${esc(t('send'))}</button><p class="done" id="hotovo" role="status" hidden>${esc(t('sent'))}</p><p class="note">${esc(t('odbl'))}</p></aside>
</form>
<section class="stack" id="mine" hidden><h2>${esc(t('mine_h'))}</h2><ul class="proposals" id="moje"></ul></section>
<section class="stack" id="smazani"><h2>${esc(t('acc_h'))}</h2><p>${esc(t('acc_p'))}</p><details><summary>${esc(t('acc_del'))}</summary><p>${esc(t('acc_sure'))}</p><button class="btn plain danger" type="button" id="smazat">${esc(t('acc_yes'))}</button></details></section>
</div></main>`,
  }
}

/** Správa je jen česky a pro vyhledávače neviditelná. Data vydá server jen správci. */
function sprava(ctx) {
  const cards = ctx.cards.map((card) => ({
    name: ctx.l.cardName(card), count: Object.keys(card.courses).length, ...ctx.l.cardValidity(card, ctx.today),
  }))
  return {
    path: 'sprava/', kind: 'text-page', script: 'sprava.js', data: true, hidden: true,
    title: 'Správa katalogu', description: 'Správa katalogu', settings: { cards },
    body: () => `<main><div class="adminbar"><strong>Správa katalogu</strong><div class="chips" role="group" aria-label="Část správy">${[['navrhy', 'Návrhy'], ['znamky', 'Známky'], ['stari', 'Stáří údajů']].map(([id, name]) => `<button class="chip" type="button" data-tab="${id}" aria-pressed="false">${name}</button>`).join('')}</div></div><div id="sprava"><p class="wrap">Načítám…</p></div></main>`,
  }
}

export function stranky(ctx) {
  const { l } = ctx
  const pages = [mapa(ctx), ...regiony(ctx), ...karty(ctx), ...ctx.courses.map((course) => detail(ctx, course)), popis(ctx)]
  if (ctx.config.ucet) pages.push(prispet(ctx), ...(l.lang === 'cs' ? [sprava(ctx)] : []))
  // Hosting má jednu chybovou stránku pro celý web, stačí tedy anglicky.
  if (l.lang === 'en') {
    pages.push({
      path: '404/', file: '404.html', absolute: true, kind: 'text-page', script: 'spolecne.js',
      title: `404 | FairSome Golf Courses`, description: '',
      body: ({ href }) => `<main class="wrap"><h1>${esc(l.t('nf_h'))}</h1><p><a class="btn" href="${href('en/')}">${esc(l.t('map_btn'))}</a></p></main>`,
    })
  }
  return pages.map((page) => ({ path: page.path, file: page.file, hidden: page.hidden, html: rozvrzeni(ctx, page) }))
}

