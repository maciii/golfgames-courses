/** Hlavní stránka: mapa zemí a regionů, hledání, filtry a seznam. */
import { count, current, decimal, dot, el, load, page, played, settings, star, t } from './spolecne.js'
import { enabled, ratings } from './ucet.js'
import { centre, clusterIcon, europe, flagIcon, L, onPick, outline, pin, shade, shluky, shortName, tally, zalozMapu, zalozPanel } from './mapa-zaklad.js'
import { slug } from './slug.js'

const byId = (id) => document.getElementById(id)
const narrow = matchMedia('(max-width: 760px)')
const PAGE = 30
const names = new Intl.DisplayNames([settings.locale], { type: 'region' })
const country = (code) => (code ? names.of(code) : t('no_country'))
const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const query = new URLSearchParams(location.search)
const state = {
  q: query.get('q') ?? '', country: query.get('country') ?? '', region: query.get('region') ?? '',
  holes: query.get('holes') ?? '', card: query.get('card') ?? '', age: query.get('age') ?? '', stars: query.get('stars') ?? '',
  sort: query.get('sort') ?? 'name', course: current(query.get('course') ?? ''), limit: PAGE,
}
let courses = []
let cards = {}
let regions = null
let view
let shown = []
let filtered = false
let sheet
let fitLater = false

const place = (course) => [course.r, country(course.c)].filter(Boolean).join(', ')
const month = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(settings.locale, { timeZone: 'UTC', month: 'numeric', year: 'numeric' })
const fact = (course) => el('span', { className: 'fact' }, dot(course.h), [course.h && count('holes', course.h), course.a && `${t('par').toLowerCase()} ${course.a}${course.g ? ` (${count('holes', course.g)})` : ''}`].filter(Boolean).join(', '))
const mark = (course) => (course.s ? el('span', { className: 'fact' }, star(), decimal(course.s)) : null)
const deal = (course) => (course.d ? el('span', { className: 'tag' }, course.d.map((id) => cards[id]).join(', ')) : null)

const HOLES = { 9: (n) => n <= 9, 18: (n) => n > 9 && n <= 18, 27: (n) => n > 18 }
const label = {
  country: () => country(state.country),
  region: () => state.region,
  holes: () => (state.holes === '27' ? t('or_more', { n: 27 }) : count('holes', +state.holes)),
  card: () => cards[state.card],
  stars: () => t('better', { n: decimal(+state.stars) }),
  age: () => t(state.age === 'ok' ? 'age_ok' : 'age_none'),
}

function vyber() {
  const words = plain(state.q).split(/\s+/).filter(Boolean)
  const year = Date.now() - 365 * 864e5
  const list = courses.filter((course) =>
    (!state.country || course.c === state.country) &&
    (!state.region || course.r === state.region) &&
    (!state.holes || HOLES[state.holes](course.h)) &&
    (!state.stars || course.s >= +state.stars) &&
    (!state.card || course.d?.includes(state.card)) &&
    (state.age !== 'ok' || (course.u && Date.parse(course.u) >= year)) &&
    (state.age !== 'none' || !course.u) &&
    words.every((word) => course.search.includes(word)))
  if (state.sort === 'rating') return list.sort((a, b) => (b.s ?? 0) - (a.s ?? 0))
  return state.sort === 'new' ? list.sort((a, b) => (b.u ?? '').localeCompare(a.u ?? '')) : list
}

/** Stav hledání je v adrese, takže jde poslat odkazem a přežije návrat zpět. */
function adresa() {
  const next = new URLSearchParams()
  for (const key of ['q', 'country', 'region', 'holes', 'card', 'age', 'stars', 'course']) if (state[key]) next.set(key, state[key])
  if (state.sort !== 'name') next.set('sort', state.sort)
  const text = next.toString()
  history.replaceState(null, '', text ? `?${text}` : location.pathname)
}

function seznam() {
  const list = byId('seznam')
  // Přestavba seznamu nesmí vzít fokus řádku, na kterém člověk stojí.
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.id : null
  list.replaceChildren(...shown.slice(0, state.limit).map((course) => {
    const row = el('button', { type: 'button' },
      el('b', {}, course.n), el('span', { className: 'place' }, place(course)), fact(course),
      mark(course) ?? (course.u ? el('span', { className: 'ok' }, t('verified', { d: month(course.u) })) : null), deal(course))
    row.dataset.id = course.id
    row.setAttribute('aria-pressed', String(course.id === state.course))
    row.addEventListener('click', () => otevri(course, true))
    return el('li', {}, row)
  }))
  if (focused) list.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true })
  const lost = shown.filter((course) => !course.p).length
  byId('bezpolohy').textContent = lost ? t('without_gps', { n: lost }) : ''
  const end = byId('konec')
  if (shown.length === 0) end.replaceChildren(el('strong', {}, t('empty_h')), el('span', {}, t('empty_p')))
  else if (shown.length > state.limit) {
    const more = el('button', { type: 'button', className: 'btn plain' }, t('more'))
    more.addEventListener('click', () => {
      const from = state.limit
      state.limit += PAGE
      seznam()
      list.children[from]?.firstChild.focus({ preventScroll: true })
    })
    end.replaceChildren(more)
  } else end.replaceChildren()
}

function moznosti() {
  const fill = (select, first, entries, value) => {
    select.replaceChildren(el('option', { value: '' }, first), ...entries.map(([key, text]) => el('option', { value: key }, text)))
    select.value = value
  }
  fill(byId('zeme'), t('all_countries'),
    [...tally(courses, 'c')].map(([code, n]) => [code, `${country(code)} (${n})`]).sort((a, b) => a[1].localeCompare(b[1], settings.locale)), state.country)
  const own = [...tally(courses.filter((course) => course.c === state.country), 'r')]
  fill(byId('region'), t('all_regions'),
    own.sort((a, b) => a[0].localeCompare(b[0], settings.locale)).map(([name, n]) => [name, `${name} (${n})`]), state.region)
  byId('region').disabled = !state.country || own.length === 0
}

/** Země a regiony, jejichž jméno odpovídá hledání. Vedou rovnou na svou stránku. */
function mista() {
  const words = plain(state.q).split(/\s+/).filter(Boolean)
  const fits = (name) => words.every((word) => plain(name).includes(word))
  const row = (code, region, n) => el('li', {}, el('a', { href: stranka(code, region) },
    el('span', {}, [region, country(code)].filter(Boolean).join(', ')), el('small', {}, String(n))))
  const found = []
  if (words.length > 0) {
    for (const [code, n] of tally(courses, 'c')) if (fits(country(code))) found.push([code, '', n])
    for (const [key, n] of tally(courses, 'area')) {
      const [code, name] = [key.slice(0, 2), key.slice(3)]
      if (fits(name)) found.push([code, name, n])
    }
  }
  byId('nalezena').replaceChildren(...found.sort((a, b) => Boolean(a[1]) - Boolean(b[1]) || b[2] - a[2]).slice(0, 5).map((item) => row(...item)))
}

function filtry() {
  const active = Object.keys(label).filter((key) => state[key])
  for (const chip of document.querySelectorAll('[data-filter]')) {
    chip.setAttribute('aria-pressed', String(state[chip.dataset.filter] === chip.dataset.value))
  }
  byId('filtry').textContent = active.length > 0 ? `${t('filters')} (${active.length})` : t('filters')
  byId('ukaz').textContent = t('show', { x: count('courses', shown.length) })
  byId('aktivni').replaceChildren(...active.map((key) => {
    const chip = el('button', { type: 'button', ariaLabel: t('remove', { x: label[key]() }) }, label[key](), ' ×')
    chip.addEventListener('click', () => zmen({ [key]: '', ...(key === 'country' ? { region: '' } : {}) }, key === 'country' || key === 'region'))
    return chip
  }), ...(active.length > 0 ? [reset()] : []))
  // Po otevření je seznam zemí sbalený, hřiště se vypíšou až při hledání.
  const before = filtered
  filtered = Boolean(active.length > 0 || state.q)
  if (filtered) sheet.show()
  else if (before) sheet.hide()
  byId('mista').hidden = filtered
  byId('vysledky').hidden = !filtered
  mista()
  byId('nadpis').textContent = filtered
    ? count('courses', shown.length)
    : t('h1_map', { n: courses.length })
}
function reset() {
  const button = el('button', { type: 'button' }, t('clear'))
  button.addEventListener('click', zrus)
  return button
}
const zrus = () => zmen({ country: '', region: '', holes: '', card: '', age: '', stars: '' }, true)

/* ---------- mapa ---------- */
const layers = { pins: L.layerGroup(), world: L.layerGroup(), names: L.layerGroup(), flag: null }

/** Shluky se počítají pro celý výběr při daném přiblížení, posun je tedy nemění. */
let groups = []
function spendliky() {
  layers.pins.clearLayers()
  groups = shluky(view.map, shown, view.map.getZoom())
  vykresli()
}

/** Do mapy jdou jen shluky ve výřezu a kousek kolem, tisíce značek by mobil brzdily. */
function vykresli() {
  const { map } = view
  const zoom = map.getZoom()
  const area = map.getBounds().pad(0.25)
  const mine = played()
  for (const group of groups) {
    group.place ??= map.unproject(group.at, zoom)
    const visible = area.contains(group.place)
    if (group.marker) {
      // Značku s fokusem posun nesmí odebrat.
      if (!visible && group.marker.getElement() !== document.activeElement) layers.pins.removeLayer(group.marker)
      else layers.pins.addLayer(group.marker)
      continue
    }
    if (!visible) continue
    const [first] = group.list
    const one = group.list.length === 1
    const text = one ? [first.n, first.h && count('holes', first.h)].filter(Boolean).join(', ') : count('courses', group.list.length)
    const marker = L.marker(group.place, { icon: one ? pin(first.h, { size: mine[first.id] ? 24 : 20, played: mine[first.id] }) : clusterIcon(group.list), title: text, alt: text, riseOnHover: true })
    group.marker = marker
    onPick(marker, () => {
      if (one) return otevri(first)
      const bounds = L.latLngBounds(group.list.map((course) => course.p))
      // Dvě hřiště jednoho areálu mívají stejnou polohu, tam přiblížení nepomůže.
      if (zoom >= 14.5 || bounds.getNorthEast().distanceTo(bounds.getSouthWest()) < 60) {
        const next = group.list[(group.list.findIndex((course) => course.id === state.course) + 1) % group.list.length]
        return otevri(next)
      }
      map.fitBounds(bounds, { ...okraje(), maxZoom: 15 })
      // Shluk po přiblížení zmizí, fokus zůstane aspoň na mapě.
      map.getContainer().focus({ preventScroll: true })
    })
    layers.pins.addLayer(marker)
  }
}

/** Kolik mapy zdola zakrývá na mobilu panel nebo karta hřiště. */
function zakryto() {
  if (!narrow.matches) return 0
  const card = byId('karta')
  return card.hidden ? byId('panel').offsetHeight : card.offsetHeight + 24
}
/** Místo, které na mapě zabírá karta hřiště a ovládání. */
function okraje(edge = 30) {
  if (narrow.matches) return { paddingTopLeft: [edge, edge], paddingBottomRight: [60, zakryto() + edge] }
  const card = !byId('karta').hidden && innerWidth > 1000
  return { paddingTopLeft: [card ? 420 : 80, 50], paddingBottomRight: [byId('panel').offsetWidth + 50, 50] }
}

/** Plochy regionů jsou vidět od začátku, obarvené podle počtu hřišť ve výběru. Země bez regionů je jedna plocha. */
let places = []
let lines = []
let numbers = new Map()
let areas = new Map()
const stranka = (code, region) => page(`regions/${code.toLowerCase()}/${region ? `${slug(region)}/` : ''}`)
/** Zdálky je region moc malý na trefení, ukazuje se a otevírá celá země. */
const near = () => view.map.getZoom() >= 6
const wanted = ({ code, region }) => (region && (near() || code === state.country) ? region : '')
const empty = ({ code }) => !(numbers.get(code) > 0)
/** Klepnutí otevře stránku země nebo regionu. Při hledání výběr jen zúží, jinak by se ztratil. */
function vyberPlochu(item) {
  const region = wanted(item)
  if (empty(item) || (region && item.code === state.country && region === state.region)) return
  if (filtered) zmen({ country: item.code, region }, true)
  // Region bez hřišť vlastní stránku nemá.
  else location.href = stranka(item.code, areas.get(`${item.code} ${region}`) > 0 ? region : '')
}
function popis(item) {
  if (empty(item)) return country(item.code)
  const region = wanted(item)
  const n = region ? areas.get(`${item.code} ${region}`) : numbers.get(item.code)
  return `${region || country(item.code)}: ${count('courses', n ?? 0)}`
}

function plochy(shapes) {
  const fills = L.canvas({ pane: 'regions', padding: 0.4 })
  const known = new Set(courses.map((course) => course.c))
  const area = (code, region, rings, unit, options) => {
    const item = { code, region, layer: L.polygon(outline(rings, unit), { renderer: fills, pane: 'regions', ...options }) }
    item.layer.on('click', () => vyberPlochu(item))
    item.layer.on('mouseover', () => view.map.getContainer().classList.toggle('still', empty(item)))
    item.layer.bindTooltip(() => popis(item), { sticky: true })
    return item
  }
  const add = (...shape) => places.push(area(...shape))
  // Název ukáže každá země, i když v ní žádné hřiště není. Viditelné plochy leží nad touhle vrstvou.
  for (const shape of shapes) layers.world.addLayer(area(shape.c, '', shape.p, 100, { stroke: false, fillOpacity: 0 }).layer)
  for (const shape of shapes) if (known.has(shape.c) && !regions[shape.c]) add(shape.c, '', shape.p, 100)
  for (const [code, list] of Object.entries(regions)) for (const shape of list) add(code, shape.n, shape.p, 1000)
  // Hranice zemí jdou nad regiony, aby se v nich země neztratily.
  lines = shapes.filter((shape) => regions[shape.c]).map((shape) => L.polygon(outline(shape.p, 100), { renderer: fills, pane: 'regions', interactive: false, fill: false }))
  for (const { layer } of places) layers.world.addLayer(layer)
}

/** Barvy se mění jen s výběrem a podkladem, posun a přiblížení plochy nepřestavují. */
function obarvi() {
  if (!regions) return
  const own = view.isOwn()
  const line = own ? view.colours.line : '#7A5C8A'
  const close = view.map.getZoom() >= 7
  const top = Math.max(1, ...areas.values())
  // Celá země se měří se zeměmi, mezi regiony by vyšla vždy nejsvětlejší.
  const most = Math.max(1, ...numbers.values())
  for (const { code, region, layer } of places) {
    const n = (region ? areas.get(`${code} ${region}`) : numbers.get(code)) ?? 0
    const picked = Boolean(region) && code === state.country && region === state.region
    layer.setStyle({
      color: line, weight: view.borders() ? (close ? 1.1 : 0.5) : 0,
      fillColor: picked ? view.colours.region : n > 0 ? (own ? shade(n / (region ? top : most)) : view.colours.land) : filtered ? view.colours.dim : view.colours.land,
      fillOpacity: own ? 1 : picked ? 0.45 : 0.08,
    })
  }
  for (const layer of lines) layer.setStyle({ color: line, weight: 1.8 })
  hranice()
}

/** Obrysy zemí jsou hrubší než regiony, zblízka by se rozcházely. */
function hranice() {
  if (!regions) return
  const close = view.map.getZoom() >= 7
  if (close !== hranice.close) { hranice.close = close; return obarvi() }
  for (const layer of lines) close ? layer.remove() : layers.world.addLayer(layer)
  for (const [code, layer] of view.countries) layer.setStyle({ weight: close && regions[code] ? 0 : 1.2 })
  layers.names.clearLayers()
  if (state.country) popisky(regions[state.country] ?? [])
}

/** Jména regionů jen tam, kde nepřekryjí špendlíky ani jiné jméno. */
function popisky(shapes) {
  const { map } = view
  const count = (shape) => areas.get(`${state.country} ${shape.n}`) ?? 0
  const taken = layers.pins.getLayers().map((marker) => ({ at: map.latLngToContainerPoint(marker.getLatLng()), w: marker.options.icon.options.iconSize[0] / 2, h: marker.options.icon.options.iconSize[0] / 2 }))
  for (const shape of shapes.filter(count).sort((a, b) => count(b) - count(a))) {
    const name = shortName(shape.n)
    const w = name.length * 4.2
    const base = map.latLngToContainerPoint(centre(shape))
    for (const dy of [0, 30, -30, 46, -46]) {
      const at = base.add([0, dy])
      if (taken.some((other) => Math.abs(other.at.x - at.x) < other.w + w + 2 && Math.abs(other.at.y - at.y) < other.h + 10)) continue
      taken.push({ at, w, h: 9 })
      const box = el('div', {}, el('span', {}, name))
      layers.names.addLayer(L.marker(map.containerPointToLatLng(at), { pane: 'names', interactive: false, keyboard: false, icon: L.divIcon({ className: 'name', html: box.innerHTML }) }))
      break
    }
  }
}

function prizpusob() {
  const located = shown.filter((course) => course.p)
  if (!state.country && !state.q && !state.card) {
    return view.map.fitBounds(europe(narrow.matches), okraje(14))
  }
  if (located.length > 0) view.map.fitBounds(L.latLngBounds(located.map((course) => course.p)), { ...okraje(), maxZoom: 12 })
}

/* ---------- karta hřiště ---------- */
function otevri(course, move = false) {
  state.course = course.id
  const close = el('button', { type: 'button', className: 'icon', ariaLabel: t('close') })
  close.innerHTML = '<svg aria-hidden="true" width="16" height="16"><path d="M2 2l12 12M14 2 2 14" stroke="#10241B" stroke-width="2.2"/></svg>'
  close.addEventListener('click', zavri)
  const card = byId('karta')
  card.replaceChildren(...[
    course.f ? fotka(course) : null,
    el('div', {}, el('h2', {}, course.n),
      el('span', { className: 'place' }, [course.k, place(course)].filter(Boolean).join(', ')), fact(course), mark(course), deal(course),
      course.p ? null : el('span', {}, t('no_gps')),
      el('a', { className: 'btn', href: page(`course/${course.id}/`) }, t('open_detail'))),
    close].filter(Boolean))
  card.hidden = false
  // Na mobilu karta panel vystřídá, fokus jde s ní.
  if (move && narrow.matches) close.focus({ preventScroll: true })
  praporek(course)
  if (move && course.p) {
    const zoom = Math.max(view.map.getZoom(), 9)
    const shift = [0, zakryto() / 2]
    view.map.setView(view.map.unproject(view.map.project(course.p, zoom).add(shift), zoom), zoom)
  }
  oznac()
  adresa()
}
function fotka(course) {
  const image = el('img', { src: course.f.includes('wikimedia.org') ? `${course.f}?width=500` : course.f, alt: '', referrerPolicy: 'no-referrer' })
  image.addEventListener('error', () => image.remove())
  return image
}
function zavri() {
  const row = byId('karta').contains(document.activeElement) && document.querySelector(`#seznam [data-id="${CSS.escape(state.course)}"]`)
  state.course = ''
  byId('karta').hidden = true
  if (row) row.focus({ preventScroll: true })
  praporek(null)
  oznac()
  adresa()
}
function oznac() {
  for (const row of document.querySelectorAll('#seznam button')) row.setAttribute('aria-pressed', String(row.dataset.id === state.course))
}
function praporek(course) {
  layers.flag?.remove()
  layers.flag = course?.p ? L.marker(course.p, { icon: flagIcon(), interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(view.map) : null
}

function zmen(change, fit = false) {
  Object.assign(state, change, { limit: PAGE })
  shown = vyber()
  numbers = tally(shown, 'c')
  areas = tally(shown, 'area')
  if ('country' in change) moznosti()
  // Otevřená karta by jinak ukazovala hřiště, které výběru neodpovídá.
  if (state.course && !shown.some((course) => course.id === state.course)) zavri()
  filtry(); seznam(); spendliky()
  // Otevřené filtry na mobilu zakrývají skoro celou mapu, přiblíží se až po zavření.
  if (fit && !byId('panel-filtru').hidden) fitLater = true
  else if (fit) prizpusob()
  obarvi()
  adresa()
}

function ovladani() {
  let timer
  byId('hledat').value = state.q
  byId('hledat').addEventListener('input', (event) => {
    clearTimeout(timer)
    timer = setTimeout(() => zmen({ q: event.target.value.trim() }, true), 200)
  })
  byId('zeme').addEventListener('change', (event) => zmen({ country: event.target.value, region: '' }, true))
  byId('region').addEventListener('change', (event) => zmen({ region: event.target.value }, true))
  byId('razeni').value = state.sort
  byId('razeni').addEventListener('change', (event) => zmen({ sort: event.target.value }))
  for (const chip of document.querySelectorAll('[data-filter]')) {
    chip.addEventListener('click', () => {
      const { filter, value } = chip.dataset
      zmen({ [filter]: state[filter] === value ? '' : value }, filter === 'card')
    })
  }
  const panel = byId('panel-filtru')
  const open = (on) => {
    panel.hidden = !on
    byId('filtry').setAttribute('aria-expanded', String(on))
    if (on) panel.querySelector('[data-close]').focus()
    else byId('filtry').focus()
    if (!on && fitLater) { fitLater = false; prizpusob() }
  }
  byId('filtry').addEventListener('click', () => open(true))
  for (const button of panel.querySelectorAll('[data-close]')) button.addEventListener('click', () => open(false))
  panel.querySelector('[data-reset]').addEventListener('click', zrus)
  panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') open(false) })
  // Text o původu mapy, logo podkladu a nabídka podkladů zůstávají nad panelem.
  const size = new ResizeObserver(() => document.querySelector('.finder').style.setProperty('--dole', `${zakryto()}px`))
  size.observe(byId('panel'))
  size.observe(byId('karta'))
}

async function start() {
  const outlines = load('geo/regiony.json')
  const [data, marks, shapes] = await Promise.all([load('katalog.json'), ratings(), load('geo/zeme.json')])
  cards = Object.fromEntries(data.cards.map((card) => [card.id, card.nameKey ? t(card.nameKey) : card.name]))
  courses = data.courses
  for (const course of courses) course.s = marks[course.id]?.average
  for (const course of courses) if (course.c && course.r) course.area = `${course.c} ${course.r}`
  for (const course of courses) course.search = plain([course.n, course.k, course.r, country(course.c)].filter(Boolean).join(' '))
  // Adresu může poslat kdokoli, neznámé hodnoty se zahodí.
  if (!courses.some((course) => course.c === state.country)) state.country = ''
  if (!courses.some((course) => course.c === state.country && course.r === state.region)) state.region = ''
  if (!HOLES[state.holes]) state.holes = ''
  if (!cards[state.card]) state.card = ''
  if (!['ok', 'none'].includes(state.age)) state.age = ''
  if (!['new', ...(enabled ? ['rating'] : [])].includes(state.sort)) state.sort = 'name'
  if (!enabled || !['4', '4.5'].includes(state.stars)) state.stars = ''

  view = zalozMapu(byId('mapa'), { tools: 'topleft', onWhole: prizpusob })
  const list = byId('mista')
  sheet = zalozPanel(byId('panel'), byId('uchyt'), (open) => { list.open = open })
  list.addEventListener('toggle', () => { if (!filtered) list.open ? sheet.show() : sheet.hide() })
  sheet.hide()
  for (const layer of [layers.world, layers.pins, layers.names]) layer.addTo(view.map)
  shown = vyber()
  moznosti()
  prizpusob()
  view.map.on('zoomend', spendliky)
  view.map.on('moveend', vykresli)
  view.map.on('moveend', hranice)
  view.onBase(obarvi)
  ovladani()
  const opened = shown.find((course) => course.id === state.course)
  zmen({ course: opened ? state.course : '' })
  if (opened) otevri(opened, !state.country)
  // Regiony jsou největší soubor, na ně špendlíky ani hledání nečekají.
  const [all] = await Promise.all([outlines, view.ready()])
  regions = all
  plochy(shapes)
  obarvi()
}
start().catch((error) => {
  console.error(error)
  byId('konec').replaceChildren(el('span', {}, t('load_err')))
})
