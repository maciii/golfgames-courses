/**
 * Je hřiště vedené s více jamkami, než kolik jich opravdu má?
 *
 * Krátký okruh (9, 6 nebo 3 jamky) se na normu hraje dokola a karta pak vypadá jako
 * osmnáctka: pary se opakují a stroke index jde po dvojicích (11/12) nebo trojicích.
 * Shoda je jen podezření. Skutečnou osmnáctku potvrdí pole `holeCountVerified`.
 */

/** Jdou indexy téže jamky v jednotlivých kolech po sobě? */
function indexPoKolech(strokeIndex, okruh) {
  const kol = strokeIndex.length / okruh
  return strokeIndex.slice(0, okruh).every((_, i) => {
    const hodnoty = Array.from({ length: kol }, (__, k) => strokeIndex[i + k * okruh])
    return Math.max(...hodnoty) - Math.min(...hodnoty) === kol - 1
  })
}

/** Délka okruhu, po kterém se karta opakuje, nebo `null`. `jiste`: potvrzuje ho i stroke index. */
export function opakovanyOkruh({ holeCount, pars, strokeIndex }) {
  if (!Array.isArray(pars) || (holeCount !== 18 && holeCount !== 12)) return null
  const uplny = strokeIndex?.length === holeCount && new Set(strokeIndex).size === holeCount
  for (const okruh of [3, 6, 9]) {
    if (holeCount % okruh !== 0 || okruh === holeCount) continue
    if (!pars.every((par, i) => par === pars[i % okruh])) continue
    const jiste = uplny && indexPoKolech(strokeIndex, okruh)
    // Kratší okruh než devítka jen s potvrzením: samé pary 3 se opakují vždycky.
    if (jiste || (okruh === 9 && holeCount === 18)) return { okruh, jiste }
  }
  return null
}

/** Kontrola polí `physicalHoles` a `physicalHoleOrder`: kolik jamek má hřiště, když je karta delší. */
function zkontrolujSkutecneJamky({ holeCount, physicalHoles, physicalHoleOrder: poradi, holeCountVerified }) {
  if (physicalHoles === undefined) {
    return poradi === undefined ? [] : ['physicalHoleOrder je bez physicalHoles']
  }
  const errors = []
  if (!Number.isInteger(physicalHoles) || physicalHoles < 1 || physicalHoles >= holeCount) {
    errors.push(`physicalHoles musí být celé číslo od 1 do ${holeCount - 1}`)
  }
  if (holeCountVerified !== undefined) errors.push('physicalHoles a holeCountVerified si odporují')
  if (poradi !== undefined && poradi !== null) {
    if (!Array.isArray(poradi) || poradi.length !== holeCount) errors.push(`physicalHoleOrder nemá délku ${holeCount}`)
    else if (!poradi.every((jamka) => Number.isInteger(jamka) && jamka >= 1 && jamka <= physicalHoles)) {
      errors.push(`physicalHoleOrder smí mít jen čísla jamek 1 až ${physicalHoles}`)
    } else if (new Set(poradi).size !== physicalHoles) errors.push('physicalHoleOrder nemá všechny jamky hřiště')
    else if (poradi.every((jamka, i) => jamka === (i % physicalHoles) + 1)) {
      errors.push('physicalHoleOrder jde dokola, pole vynechat')
    }
  }
  return errors
}

/** Kontrola pole `holeCountVerified` a podezření na opakovaný okruh. */
export function zkontrolujOkruh(course) {
  const errors = zkontrolujSkutecneJamky(course)
  const warnings = []
  const overeno = course.holeCountVerified
  if (overeno !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(overeno?.checked ?? '')) errors.push('holeCountVerified: checked není datum RRRR-MM-DD')
    if (typeof overeno?.source !== 'string' || !overeno.source) errors.push('holeCountVerified: chybí source')
  }
  const nalez = opakovanyOkruh(course)
  if (nalez && overeno === undefined && course.physicalHoles === undefined) {
    warnings.push(
      `pary se po ${nalez.okruh} jamkách opakují${nalez.jiste ? ' a stroke index také' : ''} - ` +
        `nemá hřiště jen ${nalez.okruh} jamek? Ověřit, kratší okruh zapsat podle README, skutečných ${course.holeCount} do holeCountVerified`,
    )
  }
  return { errors, warnings }
}

/** Seznam opravených počtů jamek jedné země: { id: { from, to, date } }. Vrací chyby. */
export function zkontrolujZmenyJamek(zmeny, pocetJamek) {
  const errors = []
  for (const [id, { from, to, date }] of Object.entries(zmeny)) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from === to) errors.push(`${id}: from a to musí být různá celá čísla`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) errors.push(`${id}: date není datum RRRR-MM-DD`)
    // Zrušené hřiště v seznamu zůstává, seznam je trvalý.
    if (pocetJamek.has(id) && pocetJamek.get(id) !== to) errors.push(`${id}: hřiště má ${pocetJamek.get(id)} jamek, seznam uvádí ${to}`)
  }
  return errors
}
