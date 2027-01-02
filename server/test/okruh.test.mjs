import assert from 'node:assert/strict'
import { test } from 'node:test'
import { opakovanyOkruh, zkontrolujOkruh, zkontrolujZmenyJamek } from '../../scripts/okruh.mjs'

const devitka = [4, 5, 3, 3, 3, 4, 3, 4, 4]
const po2 = [9, 1, 11, 3, 17, 13, 5, 15, 7, 10, 2, 12, 4, 18, 14, 6, 16, 8]
const hriste = (pars, strokeIndex, extra) => ({ holeCount: pars.length, pars, strokeIndex, ...extra })

test('devítka hraná dvakrát', () => {
  assert.deepEqual(opakovanyOkruh(hriste([...devitka, ...devitka], po2)), { okruh: 9, jiste: true })
  assert.deepEqual(opakovanyOkruh(hriste([...devitka, ...devitka])), { okruh: 9, jiste: false })
})

test('šestka hraná třikrát', () => {
  const index = [2, 7, 4, 16, 10, 13, 1, 8, 5, 17, 11, 14, 3, 9, 6, 18, 12, 15]
  assert.deepEqual(opakovanyOkruh(hriste(Array(18).fill(3), index)), { okruh: 6, jiste: true })
})

test('různé devítky a skutečná devítka projdou', () => {
  assert.equal(opakovanyOkruh(hriste([...devitka, ...devitka.toReversed()], po2)), null)
  assert.equal(opakovanyOkruh(hriste(devitka, [9, 1, 11, 3, 17, 13, 5, 15, 7])), null)
  assert.equal(opakovanyOkruh({ holeCount: 18 }), null)
})

test('ověřená osmnáctka neupozorňuje, neúplné ověření je chyba', () => {
  const pars = [...devitka, ...devitka]
  assert.equal(zkontrolujOkruh(hriste(pars, po2)).warnings.length, 1)
  const dobre = { holeCountVerified: { checked: '2027-01-02', source: 'https://example.com/hriste' } }
  assert.deepEqual(zkontrolujOkruh(hriste(pars, po2, dobre)), { errors: [], warnings: [] })
  assert.equal(zkontrolujOkruh(hriste(pars, po2, { holeCountVerified: {} })).errors.length, 2)
})

test('seznam oprav musí sedět na katalog', () => {
  const zmeny = { a: { from: 18, to: 9, date: '2027-01-02' } }
  assert.deepEqual(zkontrolujZmenyJamek(zmeny, new Map([['a', 9]])), [])
  assert.deepEqual(zkontrolujZmenyJamek(zmeny, new Map()), [])
  assert.equal(zkontrolujZmenyJamek(zmeny, new Map([['a', 18]])).length, 1)
  assert.equal(zkontrolujZmenyJamek({ a: { from: 9, to: 9 } }, new Map([['a', 9]])).length, 2)
})

test('physicalHoles u karty delší než hřiště', () => {
  const pars = Array(18).fill(3)
  const chyby = (extra) => zkontrolujOkruh(hriste(pars, undefined, extra)).errors.length
  assert.deepEqual(zkontrolujOkruh(hriste(pars, undefined, { physicalHoles: 6 })), { errors: [], warnings: [] })
  assert.equal(chyby({ physicalHoles: 18 }), 1)
  assert.equal(chyby({ physicalHoleOrder: null }), 1)
  assert.equal(chyby({ physicalHoles: 6, holeCountVerified: { checked: '2027-01-02', source: 'x' } }), 1)
  const dokola = Array.from({ length: 18 }, (_, i) => (i % 12) + 1)
  assert.equal(chyby({ physicalHoles: 12, physicalHoleOrder: dokola }), 1)
  assert.equal(chyby({ physicalHoles: 12, physicalHoleOrder: [...dokola.slice(0, 12), 7, 8, 9, 10, 11, 12] }), 0)
  assert.equal(chyby({ physicalHoles: 12, physicalHoleOrder: null }), 0)
  assert.equal(chyby({ physicalHoles: 12, physicalHoleOrder: [1, 2] }), 1)
})
