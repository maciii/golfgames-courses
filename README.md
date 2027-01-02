# Golf Games – databáze hřišť

Katalog golfových hřišť pro aplikaci [Golf Games](https://golf.kubecka.cz):
pary jamek, stroke indexy a parametry odpališť včetně Course Ratingu
a Slope Ratingu.

Je to **samostatný projekt**, protože data mají jiný životní cyklus než
aplikace. Hřiště se mění po měsících (typicky přenormováním), aplikace po
dnech. Katalog se proto aktualizuje bez nasazování aplikace a naopak.

**Publikovaný katalog:** https://courses.fairsome.golf/

## Obsah

438 hřišť, z toho 120 českých a 25 slovenských.

| Země                | Hřišť |
| ------------------- | ----- |
| Česko               | 120   |
| Rakousko            | 128   |
| Španělsko           | 54    |
| USA                 | 25    |
| Slovensko           | 25    |
| Turecko             | 16    |
| ostatní a neuvedeno | 70    |

## Jak to funguje

```
courses/<id>.json     zdroj pravdy, upravuje se ručně
      │
      ├─ scripts/validate.mjs   kontrola (běží v CI před buildem)
      └─ scripts/build.mjs      sestavení publikované podoby
                │
                ▼
dist/index.json          rejstřík pro hledání, všechna hřiště
dist/index/              týž rejstřík podle zemí: countries.json a <KÓD>.json
dist/course/<id>.json    scorekarta jednoho hřiště
dist/meta.json           datum sestavení, počty, licence
dist/chybi.json          co kterému hřišti chybí, viz níže
dist/**/index.html       veřejný web, viz níže
```

**Zdrojem pravdy je `courses/`**, `dist/` je odvozený a při každém buildu se
přepisuje – nikdy se needituje ručně.

Aplikace si stáhne rejstřík, nechá v něm hledat a **scorekartu stahuje až
u hřiště, které si někdo vybral**. Telefon tak netahá data, která neuvidí,
a jednou stažené hřiště v něm zůstane natrvalo i bez signálu.

Rejstřík je zatím jeden soubor. Při stovkách hřišť má desítky kilobajtů, takže
dělení podle polohy by byla složitost bez užitku; až katalog vyroste na tisíce,
rozdělí se podle geohashe.

## Web

Vedle dat vzniká při stejném buildu i veřejný web: mapa, regiony, detail každého
hřiště a popis dat, ve 13 jazycích. Jsou to hotové statické stránky bez
serverové části, takže běží na jakémkoli hostingu i na vlastním serveru.
Adresy a tvar `index.json`, `course/<id>.json` a `meta.json` se tím nemění.

```bash
npm run preview            # sestaví a spustí na http://localhost:4173/
npm run preview -- --lan   # totéž, dostupné i z telefonu ve stejné síti
```

```
scripts/web.mjs          sestavení webu, volá ho scripts/build.mjs
scripts/web/             šablony stránek, texty, přiřazení regionů
web/src/                 skripty a styly pro prohlížeč, bez překladače
web/i18n/<jazyk>.json    texty; tvary množného čísla odděluje ~
web/config.json          adresa webu, klíče k mapám zůstávají prázdné
web/karty.json           slevové karty, jejich podmínky, odkaz na nákup (buy) a hřiště
web/vyhody.json          výhody mezi kluby a slevy bez karty: hřiště, pro koho, přínos, platnost, odkaz
web/geo/                 zjednodušené obrysy zemí a regionů
web/regiony-vyjimky.json hřiště u hranice, která by podle obrysu vyšla jinam
web/vendor/              Leaflet a písma, uložené v repozitáři
```

Region se bere z pole `region`. Když chybí, dopočítá se z polohy; do dat se
nezapisuje. Odehraná hřiště a zvolený jazyk zůstávají jen v prohlížeči.

**Účet, známky a návrhy** potřebují serverovou část ze složky [`server/`](server/README.md).
Dokud ve `web/config.json` není `ucet`, na webu se nic z toho neobjeví.
S místní databází a zkušebním přihlášením se dají vyzkoušet hned:

```bash
npm run preview -- --ucet
npm test                   # testy serverové části
```

**Mapové podklady.** Přehledová mapa a OpenStreetMap fungují bez klíče.
Mapy.com a Google se v nabídce objeví, když sestavení dostane klíče v proměnných
`MAPY_KEY` a `GOOGLE_MAPS_KEY`. Při publikování je dodají tajné hodnoty
repozitáře (Settings > Secrets and variables > Actions). Oba klíče jsou na webu veřejně vidět, musí proto být omezené
na doménu webu a mít nastavený denní limit.

**Počet souborů.** Na jedno hřiště připadá 14 souborů. Cloudflare Pages má ve
volném tarifu limit 20 000 souborů, vyčerpal by se zhruba při 1 300 hřištích.

**Zdroje a licence.** Obrysy zemí a regionů: Natural Earth (volné dílo), české
kraje ČÚZK (CC BY 4.0), hrabství Severního Irska OSNI (obsahuje informace veřejného
sektoru pod Open Government Licence v3.0), marocké kraje geoBoundaries (volné dílo). Leaflet: BSD 2-Clause. Písma Sofia Sans: OFL 1.1.

## Historie normování

Klub může hřiště přenormovat a **starý údaj tím nepřestane být pravdou
o kolech odehraných dřív**. Historii proto drží git: každá změna normy je
commit s datem a zdůvodněním.

```bash
git log -p courses/karlstejn.json
```

Aplikace tenhle problém řeší z druhé strany – kolo si při založení dělá vlastní
hlubokou kopii hřiště, takže pozdější změna v katalogu nepřepočítá archiv.

## Přidání nebo oprava hřiště

Podrobný postup pro AI agenty, včetně hledání zdrojů a kontroly údajů, je v [AGENTS.md](AGENTS.md).

1. Založit nebo upravit `courses/<id>.json`. Název souboru **musí** odpovídat
   poli `id`.
2. `npm run validate` – musí projít bez chyb.
3. Commit s popisem, odkud údaje jsou (scorekarta klubu, normovací tabulka).

Chyby build zastaví, podezření se jen vypíšou.

### Zrušení hřiště

Jednou vydané `id` používají odkazy, aplikace i účty na webu. Když se hřiště ruší
nebo slučuje, patří staré `id` do `presmerovani.json` v kořeni repozitáře:

```json
{ "staré-id": { "id": "platné-id", "sameLayout": true } }
```

`sameLayout` je `true`, jen když jde o tutéž trať, tedy se stejnými pary i stroke
indexy. Web ze starých adres přesměruje vždy. Známky, odehraná hřiště a návrhy se
převedou jen u téže trati, u přestavěného hřiště zůstanou pod starým `id`. Tabulka je zveřejněná na
`/presmerovani.json`.

### Tvar souboru

```jsonc
{
  "id": "karlstejn", // shodné s názvem souboru
  "name": "Karlštejn",
  "club": "Český Golfový Klub", // nepovinné
  "country": "CZ", // nepovinné, ISO 3166-1 alpha-2
  "lat": 49.9386, // nepovinné
  "lon": 14.1889,
  "holeCount": 18,
  "pars": [4, 3, 5], // délka musí sedět na holeCount, hodnoty 3-6
  "strokeIndex": [5, 15, 1], // délka musí sedět, každé číslo právě jednou
  "tees": [
    {
      "id": "yellow",
      "name": "Žlutá",
      "courseRating": 71.2, // nepovinné
      "slopeRating": 132, // nepovinné, 55-155
      "par": 72, // nepovinné; bez něj se sečtou pary jamek
      "distance": 5834, // nepovinné, metry
      "holeCount": 18, // nepovinné; kolika jamek se norma týká
    },
  ],
  "source": "manual",
  "attribution": "Scorekarta klubu",
  // Doplňkové údaje, všechny nepovinné. Jsou jen tady, rejstřík je nenese.
  "region": "Niederösterreich", // u Rakouska spolková země
  "contact": { "web": "https://...", "phone": "+43 ...", "email": "office@..." }, // jen obecné kontakty klubu
  "history": { "founded": 1988, "architect": "...", "notes": "...", "source": "https://..." },
  "photos": [{ "url": "https://...", "page": "https://...", "author": "...", "license": "CC BY-SA 4.0" }],
}
```

Souřadnice rakouských hřišť jsou z OpenStreetMap (© OpenStreetMap contributors,
ODbL) a ukazují střed areálu. U fotek je v katalogu jen odkaz, autor a licence;
patří sem jen snímky, jejichž licence dovoluje další šíření.

### Pánská a dámská norma

Stejné odpaliště má pro muže a pro ženy jinou normu, někdy i jiný par nebo
stroke index. Obě normy patří do nepovinného `ratings`:

```jsonc
{
  "tees": [
    {
      "id": "red",
      "name": "Red",
      "courseRating": 75.4, // záloha, rovná se jedné z norem v ratings
      "slopeRating": 132,
      "par": 72,
      "distance": 5283,
      "ratings": {
        "men": { "courseRating": 69.4, "slopeRating": 127, "par": 72 },
        "women": { "courseRating": 75.4, "slopeRating": 132, "par": 72 },
      },
    },
  ],
  // Jen když se liší od hlavních pars a strokeIndex, jinak pole vynechat.
  "women": { "pars": [5, 3, 4], "strokeIndex": [8, 18, 12] },
}
```

- **Známé pohlaví se zapisuje vždy**, i když klub uvádí jen jednu normu.
  Odpaliště bez `ratings` znamená, že nevíme, pro koho jeho norma platí.
- **`courseRating` a `slopeRating` přímo u odpaliště zůstávají** jako záloha:
  u bílé, žluté a modré pánská norma, u červené a oranžové dámská. Když klub
  zná jen normu druhého pohlaví, zůstanou prázdné a norma je jen v `ratings`.
- Když `ratings` existuje a norma pro dané pohlaví v něm chybí, aplikace ji
  bere jako neznámou a zálohu nepoužije.
- `par` a `holeCount` uvnitř normy jsou nepovinné. `tee.holeCount` platí pro obě
  normy, dovnitř patří jen odlišná hodnota.
- U devítek platí totéž v `loops[].tees[]`.
- Prázdná pole se nezapisují. Při doplnění norem se zvyšuje `updatedAt`.

### Co hřišti chybí

Zveřejňují se i neúplná hřiště. Co jim chybí, spočítá z dat `scripts/chybi.mjs`,
nikam se to nezapisuje. Přehled je na <https://courses.fairsome.golf/chybi/>, pro
roboty v `chybi.json` a v příkazové řádce `npm run chybi` nebo `npm run chybi -- PT`.

Když se údaj hledal a nenašel, patří do záznamu nepovinné pole `gaps`, aby se
nehledal znovu hned příští týden:

```jsonc
"gaps": {
  "ratings": { "checked": "2026-12-31", "reason": "not-published" },
  "strokeIndex": { "checked": "2026-12-31", "reason": "unclear", "note": "karta uvádí 7 dvakrát" },
}
```

- **Druhy:** `holeCount`, `pars` (jen u hřišť bez parů, viz níže), `strokeIndex`, `ratings` (CR a SR), `ratingsSex` (pro koho norma platí),
  `source` (údaje z Golfshotu, které klub nepotvrdil), `distance`, `location`,
  `country`, `region`, `contact`, `photos`.
- **`reason`:** `not-published` klub údaj neuvádí, `unreachable` web je nedostupný,
  `robots-blocked` web zakazuje roboty a údaj se musí ověřit ručně, `unclear` zdroje si odporují nebo se nedají přečíst.
- **`checked`** je den posledního hledání, `note` nepovinná krátká poznámka. Obojí je
  veřejné, podrobnosti o webech klubů patří do pracovních poznámek.
- Po doplnění údaje se jeho zápis smaže, `npm run validate` na to upozorní.
- Změna samotného `gaps` nezvyšuje `updatedAt`. Do `course/<id>.json` pro aplikaci
  se pole nedostane.

### Hřiště bez parů jamek

Když víme, že hřiště existuje, ale neznáme pary jamek, zapíše se také. Soubor
v `courses/` je stejný, jen pole `pars` chybí:

```jsonc
{
  "id": "siltie-golf", "name": "Siltie", "country": "LV", "region": "Vidzeme",
  "holeCount": 6, // když počet jamek neznáme, pole vynechat a zapsat gaps.holeCount
  "par": 20, // celkový par, jen když ho zdroj uvádí; po doplnění pars smazat
  "lat": 57.2419932, "lon": 26.350253,
  "source": "manual", "attribution": "…", "updatedAt": "…",
  "gaps": { "pars": { "checked": "2026-12-31", "reason": "not-published" } },
}
```

- Poloha, země, zdroj a `gaps.pars` jsou povinné. `strokeIndex`, `women` a `loops`
  bez `pars` být nesmí, odpaliště jen se známým celkovým `par`. Nic neodhadovat.
- Aplikace taková hřiště nenačte, proto **nejsou** v `index.json` ani v
  `course/<id>.json`. Vycházejí v `bez-karty/<KÓD>.json` (`id`, `name`, `club`,
  `country`, `lat`, `lon`, `holeCount`, `par`, `updatedAt`), počty zemí jsou
  v `bez-karty/index.json`.
- Na webu jsou na mapě, v hledání i s vlastní stránkou, bez známek a návrhů oprav.
- Po doplnění `pars` a zvýšení `updatedAt` hřiště přejde do `index.json` pod
  stejným ID. ID se nesmí použít pro jiné hřiště.

### Resort: víc hřišť a víc devítek

Areál nemusí být jedno hřiště, a hřiště nemusí mít devět nebo osmnáct jamek.

**Dvě hřiště v areálu jsou dva soubory** se stejným `club` a názvem
„areál – hřiště“ (`celadna-old-course.json`, `celadna-new-course.json`).
V aplikaci se tak dají vybrat zvlášť a každé má vlastní normu.

**Devítky jednoho hřiště jsou `loops`.** Jdou po sobě v pořadí uložených jamek
a aplikace z nich kolo teprve složí – u hřiště nad osmnáct jamek povinně,
protože žádnou „celou“ podobu nemá. Na pořadí záleží: Forest + River je jiná
osmnáctka než River + Forest.

```jsonc
{
  "id": "panorama-golf-resort-kacov",
  "holeCount": 27, // devět, osmnáct, dvacet sedm - i šest nebo dvanáct
  "pars": [...27 hodnot],
  "strokeIndex": [...27 hodnot], // permutace celku, nebo 1-9 v každé devítce
  "tees": [{ "id": "yellow", "name": "Yellow" }], // resort nemá normu na 27 jamek
  "loops": [
    {
      "id": "forest",
      "name": "Forest",
      "holeCount": 9,
      // Číslo první jamky, když se devítka hraje sama; bez hodnoty 1.
      // Vyplňuje se jen u zadní devítky jedné osmnáctky (10).
      "startHole": 1,
      // Devítkové normy. Normu kombinace z nich aplikace složí:
      // CR sečte, SR zprůměruje podle počtu jamek.
      "tees": [{ "id": "yellow", "name": "Yellow", "courseRating": 36.3, "slopeRating": 136, "par": 36 }],
    },
  ],
}
```

Součet `holeCount` všech smyček **musí** dát `holeCount` hřiště – jinak by
aplikace ukrojila jamky mimo pole parů a smyčky by zahodila celé.

**Dvě samostatné devítky se spojovat nemusí.** Devítijamkové hřiště je jeden
záznam o devíti jamkách a nic víc s ním není potřeba dělat: osmnáctku z něj
složí aplikace až při zakládání kola – buď tutéž devítku dvakrát dokola, nebo
ji spáruje s jinou devítkou v telefonu. Odpaliště se přitom páruje podle `id`,
takže se do složené osmnáctky dostanou jen barvy, které mají obě devítky.
Norma se skládá stejně jako u smyček (CR se sčítá, SR průměruje). Devítka
s normou podepsanou na osmnáct jamek se předtím zkrátí podle `tee.holeCount` –
proto na něm záleží i tady, ne jen u kola na jednu devítku.

Ukázky výš jsou komentované kvůli popisu; skutečný soubor musí být čistý JSON.

### Tři pasti

**Stroke index musí být permutace**, každé číslo právě jednou. Kontrola to
hlídá, protože duplicita rozdělí rány špatně a projeví se až na penězích.

**Devítky mívají SI podepsaný z mateřské osmnáctky** (1, 3, 5, … 17). Nechte
to tak – aplikace si ho přepočítá na pořadí 1–9 sama. U hřiště se smyčkami smí
mít každá devítka vlastní SI 1–9; při skládání osmnáctky je aplikace
prostřídá (první lichý, druhý sudý).

**Norma odpaliště musí odpovídat počtu jamek.** Devítka potřebuje CR kolem 35,
ne 71. Do vzorce pro hrací handicap vstupuje rozdíl `CR − par`, takže
osmnáctijamková norma na devítce udělá handicap zhruba dvojnásobný. Když má
klub podepsanou opravdu osmnáctijamkovou normu, patří k odpališti
`"holeCount": 18` – aplikace ji pak zkrátí podílem hraných jamek.

**Karta na osmnáct jamek neznamená osmnáctijamkové hřiště.** Devítka se na normu
hraje dvakrát, svaz ji proto vede jako 18 jamek. `holeCount` a `pars` jsou u devítky
počet jamek, které na hřišti opravdu jsou; norma, `par` a `distance` za celé kolo patří
ke každému odpališti s `"holeCount": 18` (vzor `courses/hukvaldy.json`).
Šestky hrané třikrát, hřiště s jinými pary nebo stroke indexem ve druhém kole a hřiště s 10 až 16 jamkami
se nezkracují, patří k nim pole `physicalHoles` (níže).
Poznávací znamení: pary se po devíti (šesti) jamkách opakují a stroke index jde po
dvojicích (11/12) nebo trojicích. Kontrola na to upozorní, počet jamek je ale vždy
potřeba doložit klubem nebo svazem. Má-li hřiště opravdu osmnáct různých jamek,
zapište doklad a upozornění zmizí:

```jsonc
"holeCountVerified": { "checked": "2027-01-02", "source": "https://…" }
```

Pole je nepovinné a do `course/<id>.json` pro aplikaci se nedostane.

Oprava počtu jamek nemění `id`. Vždy zvyšte (nebo doplňte) `updatedAt` a zapište ji do
`zmeny-jamek/<KÓD ZEMĚ>.json`, trvalého seznamu opravených hřišť s původním a novým počtem:

```jsonc
{ "hukvaldy": { "from": 18, "to": 9, "date": "2027-01-02" } }
```

Velká Británie má soubor pro každou část: `GB-ENG.json`, `GB-SCT.json`, `GB-WLS.json`
a `GB-NIR.json`. Hřiště patří právě do jednoho souboru.

### Karta delší než hřiště: `physicalHoles`

Některá hřiště mají méně jamek než jejich karta a zkrátit ji nejde beze ztráty: šestka se
hraje třikrát, devítka má ve druhém kole jiné pary nebo stroke index, dvanáctka se dohrává na prvních jamkách.
Karta (`holeCount`, `pars`, `strokeIndex`, normy) proto zůstává celá a skutečný počet
jamek nese nepovinné pole:

```jsonc
"holeCount": 18,       // délka karty
"physicalHoles": 12    // kolik jamek hřiště opravdu má
```

- Když pole chybí, platí `holeCount`. Hodnota je vždy menší než `holeCount`.
- Jamky na kartě jdou dokola: u dvanáctky je 13. jamka znovu jamka 1.
- Kde to neplatí, patří k poli `physicalHoleOrder` se skutečným číslem jamky pro každý
  řádek karty, třeba `[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2, 3, 4, 5, 6, 9, 10]`. Má přesně
  `holeCount` čísel od 1 do `physicalHoles` a uvádí se jen spolu s `physicalHoles`. Víme-li,
  že jamky dokola nejdou, ale pořadí neznáme, zapište `"physicalHoleOrder": null`: počet
  jamek se pak smí ukázat, ale řádky karty se nesmí párovat se skutečnými jamkami.
- Počet jamek doložte v `attribution` (klub nebo svaz, datum) a zvyšte nebo doplňte `updatedAt`.
  `id` se nemění a do `zmeny-jamek/` se to nezapisuje, protože `holeCount` zůstává.
- Devítka, kde jsou pary obou kol shodné a stroke index jde po dvojicích (11/12), pole
  nepotřebuje a zkracuje se na 9 jamek (výše). Má-li druhé kolo vlastní stroke index,
  zkrácení by ho zahodilo a na kartě by se posunuly rány, proto pole dostane.
- Pole vychází v `course/<id>.json`, `index.json` i `index/<KÓD ZEMĚ>.json`, pořadí jen ve scorekartě.

### Co vypadá jako chyba a chyba to není

- **Předsunutá odpaliště mívají jiný par než hřiště.** Weitra má ze zelených
  par 57 proti 72 ze žlutých. `tee.par` má přednost před součtem parů jamek.
- **Krátká hřiště mají nízké CR.** Čierna Voda je par 54 na 1764 m s CR 51,6.
  Není to zaměněná devítijamková norma.

## Licence

Data jsou pod [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/):
smí se používat i dál šířit, odvozená databáze musí zůstat pod stejnou licencí
a musí uvádět zdroj.
