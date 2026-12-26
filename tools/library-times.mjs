// Fills Cache/library-times.json: how long people typically play each game of your library.
// The gamelog project reads it; the theme itself does not. Run it again after adding games:
//
//   bun tools/library-times.mjs [--steam "<Steam folder>"] [--ids <text file with app IDs>] [--refresh]
//
// Source: SteamSpy, median playtime of the owners who played the game. That is not the time to finish it, but it is
// close for games with an ending. SteamSpy allows one request a second, so the first run takes about a second a game.
// Known games are skipped (--refresh asks again) and progress is saved, so it can be stopped at any time.
// The file is a list of your games: Cache is in .gitignore, keep it out of commits.

import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const args = process.argv.slice(2)
const option = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] }
const steam = option("--steam") || "C:/Program Files (x86)/Steam"
const refresh = args.includes("--refresh")
const OUT = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "Cache", "library-times.json")
const PAUSE = 1050 // ms between requests

const list = folder => { try { return readdirSync(folder) } catch { return [] } }
const read = file => { try { return readFileSync(file, "utf8") } catch { return "" } }

// Games of this PC: Lua scripts, installed games, games Steam has a play record for, and the given list
const ids = new Set()
const add = value => { const id = Number(value); if (Number.isInteger(id) && id > 0 && id < 2 ** 31) ids.add(id) }
for (const folder of ["config/lua", "config/lua-owned"]) {
  for (const name of list(join(steam, folder))) add(name.match(/^(\d+)\.lua$/)?.[1])
}
const libraries = [steam, ...[...read(join(steam, "steamapps/libraryfolders.vdf")).matchAll(/"path"\s+"([^"]+)"/g)].map(m => m[1].replaceAll("\\\\", "/"))]
for (const library of libraries) for (const name of list(join(library, "steamapps"))) add(name.match(/^appmanifest_(\d+)\.acf$/)?.[1])
for (const account of list(join(steam, "userdata"))) {
  const config = read(join(steam, "userdata", account, "config/localconfig.vdf"))
  for (const match of config.matchAll(/"(\d+)"\s*\{[^{}]*"LastPlayed"/g)) add(match[1])
}
if (option("--ids")) for (const match of read(option("--ids")).matchAll(/^\uFEFF?(\d+)\b/gm)) add(match[1])

let data = { source: "SteamSpy median playtime", minutes: {} }
if (existsSync(OUT)) data = JSON.parse(readFileSync(OUT, "utf8"))

function save() {
  mkdirSync(dirname(OUT), { recursive: true })
  data.updated = new Date().toISOString()
  writeFileSync(`${OUT}.part`, JSON.stringify(data))
  renameSync(`${OUT}.part`, OUT)
}

const todo = [...ids].filter(id => refresh || !(id in data.minutes))
console.log(`${ids.size} games, ${todo.length} to ask about, about ${Math.ceil(todo.length * PAUSE / 60000)} min`)

let failed = 0
let inRow = 0
for (const [index, id] of todo.entries()) {
  const started = Date.now()
  try {
    const answer = await fetch(`https://steamspy.com/api.php?request=appdetails&appid=${id}`, { signal: AbortSignal.timeout(20000) })
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`)
    const game = await answer.json()
    data.minutes[id] = Number(game.median_forever) || 0 // 0: SteamSpy does not know
    inRow = 0
  } catch (error) {
    failed++
    if (++inRow >= 8) { save(); console.error(`stopped, SteamSpy keeps failing: ${error.message}`); process.exit(1) }
    await new Promise(done => setTimeout(done, 5000 * inRow))
  }
  if ((index + 1) % 25 === 0) { save(); console.log(`${index + 1}/${todo.length}`) }
  await new Promise(done => setTimeout(done, Math.max(0, PAUSE - (Date.now() - started))))
}
save()
const known = Object.values(data.minutes).filter(Boolean).length
console.log(`done: ${known} of ${Object.keys(data.minutes).length} games have a time, ${failed} request(s) failed`)
