// The "Pick a game" tab in a real browser (headless Edge) against a made-up library: bun test tools/game-picker.test.mjs
import { afterAll, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")
const EDGE = process.env.EDGE ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"

// appid: name, sitting, genre, minutes played, last played, installed
const GAMES = {}
const FACTS = {}
function add(id, name, sitting, genre, { played = 0, last = 0, installed = false, skip, energy = "mid", tags = [] } = {}) {
  GAMES[id] = { appid: id, display_name: name, minutes_playtime_forever: played, rt_last_time_played: last, store_tag: tags, review_percentage: 80, local_per_client_data: { installed } }
  if (sitting) FACTS[id] = { sitting, genre, energy, social: "solo", ...(skip && { skip }) }
}
for (let i = 1; i <= 9; i++) add(i, `Run ${i}`, 30, "roguelike", { energy: i % 2 ? "chill" : "sweat" })
add(11, "Run played before", 30, "roguelike", { played: 90, last: 100 })
add(12, "Run played last", 30, "roguelike", { played: 90, last: 200 })
add(13, "Run installed", 30, "roguelike", { installed: true, played: 29, last: 300 })
add(20, "Tool", 30, "tool", { skip: true })
let id = 30
for (const genre of ["openworld", "rpg", "survival", "sim", "strategy"]) { add(id++, `${genre} 60`, 60, genre); add(id++, `${genre} 45`, 45, genre) }
add(40, "Horror 60", 60, "horror")
add(41, "Epic", 120, "horror")
for (let i = 0; i < 4; i++) add(50 + i, `Round ${i}`, 5, "arcade")
add(60, "By tags", 0, "", { tags: [1716, 3959] }) // Roguelike, Roguelite

const page = `<!doctype html><style>button{align-items:flex-start}body{margin:0;height:100vh}#scroll{height:100vh;overflow:auto}</style>
<link rel=stylesheet href="/themes/T/Main Design/Library/Game Picker/Game Picker.css"><div id=root><div id=scroll><div id=native>Steam's shelves</div></div></div><script>
const scroll=document.getElementById("scroll"),home={memoizedProps:{scrollElement:scroll},stateNode:{AddShowcase(){}}},portal={tag:4,child:home,return:{tag:3}}
home.return=portal;document.getElementById("native").__reactFiber$x={tag:5,memoizedProps:{},return:home}
window.opened=[];Object.defineProperty(window,"opener",{value:{collectionStore:{allGamesCollection:{visibleApps:Object.values(${JSON.stringify(GAMES)})}},SteamClient:{URL:{ExecuteSteamURL:u=>opened.push(u)}},appStore:{}}})
</script><script src="/themes/T/Main%20Design/Library/Game%20Picker/Game%20Picker.js"></script><script>
const wait=ms=>new Promise(r=>setTimeout(r,ms)),all=s=>[...document.querySelectorAll(s)],one=s=>document.querySelector(s)
const names=s=>all(s+" .nk-picker-name").map(e=>e.textContent),hand=()=>all(".nk-picker-hand .nk-picker-card").map(c=>[c.querySelector(".nk-picker-role")?.textContent,c.querySelector(".nk-picker-name").textContent])
const choose=async i=>{all(".nk-picker-criteria .nk-picker-criterion")[i].click();await wait(20)}
;(async()=>{const out={};await wait(1300);all(".nk-picker-tab")[1].click();await wait(400);await choose(1)
out.native=one("#native").offsetHeight;const cover=one(".nk-picker-cover").getBoundingClientRect();out.cover=[cover.width,cover.height]
one(".nk-picker-all").click();out.lists=[];for(const i of [0,1,2,3]){await choose(i);out.lists.push(names(".nk-picker-grid"))}
await choose(1);out.hands=[hand()];for(let i=0;i<8;i++){one(".nk-picker-deal").click();out.hands.push(hand())}
one(".nk-picker-filter input").click();out.installed=hand();one(".nk-picker-filter input").click()
await choose(0);out.none=[hand()];for(let i=0;i<12;i++){one(".nk-picker-deal")?.click();out.none.push(hand())}
await choose(1);one(".nk-picker-card").click();out.opened=opened[0];all(".nk-picker-tab")[0].click();out.closed=one("#native").offsetHeight
await fetch("/result",{method:"POST",body:JSON.stringify(out)})})().catch(e=>fetch("/result",{method:"POST",body:JSON.stringify({error:String(e.stack)})}))
</script>`

async function open(file) {
  let done
  const result = new Promise(resolve => { done = resolve })
  const server = Bun.serve({ port: 0, async fetch(request) {
    const path = decodeURIComponent(new URL(request.url).pathname)
    if (path === "/") return new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } })
    if (path === "/result") { done(await request.json()); return new Response("") }
    if (path === "/themes/T/Cache/picker.json") return file ? Response.json({ games: FACTS }) : new Response("", { status: 404 })
    const asset = Bun.file(join(ROOT, path.replace("/themes/T/", "")))
    return await asset.exists() ? new Response(asset) : new Response("", { status: 404 })
  } })
  const profile = mkdtempSync(join(tmpdir(), "nk-picker-"))
  const edge = Bun.spawn([EDGE, "--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${profile}`, "--window-size=1280,1000", "--remote-debugging-port=0", server.url.href], { stdout: "ignore", stderr: "ignore" })
  afterAll(async () => { edge.kill(); await edge.exited; server.stop(true); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* Edge still holds it: temp */ } })
  const answer = await Promise.race([result, Bun.sleep(25000).then(() => ({ error: "no answer from the page" }))])
  if (answer.error) throw new Error(answer.error)
  return answer
}
const [withFile, byTags] = await Promise.all([open(true), open(false)])

test("opens over Steam's shelves and closes again", () => {
  expect(withFile.native).toBe(0)
  expect(withFile.closed).toBeGreaterThan(0)
  expect(withFile.cover[0]).toBeGreaterThan(100)
  expect(withFile.cover[1]).toBeGreaterThan(150)
  expect(withFile.opened).toMatch(/^steam:\/\/nav\/games\/details\/\d+$/)
})

test("each length has its games, tools are left out", () => {
  const [quick, run] = withFile.lists
  expect(quick.length).toBe(4)
  expect(run.length).toBe(13)
  expect(run).toContain("By tags")
  expect(withFile.lists.flat()).not.toContain("Tool")
})

test("a long session also takes worlds and campaigns of an hour, they stay in the evening too", () => {
  const [, , evening, long] = withFile.lists
  const worlds = ["openworld 60", "rpg 60", "survival 60", "sim 60", "strategy 60"]
  expect(long.toSorted()).toEqual(["Epic", ...worlds].toSorted())
  expect(evening).toEqual(expect.arrayContaining([...worlds, "rpg 45", "Horror 60"]))
  expect(evening).not.toContain("Epic")
})

test("three cards with roles", () => {
  for (const hand of withFile.hands) {
    expect(hand.map(([role]) => role)).toEqual(["Keep playing", "Installed, never started", "Wild card"])
    expect(hand[0][1]).toStartWith("Run played")
    expect(hand[1][1]).toBe("Run installed")
    expect(new Set(hand.map(([, name]) => name)).size).toBe(3)
  }
  expect(withFile.hands[0][0][1]).toBe("Run played last")
  expect(withFile.hands[1][0][1]).toBe("Run played before")
  expect(new Set(withFile.hands.map(hand => hand[2][1])).size).toBe(9) // no wild card twice before all were dealt
})

test("a role without a game becomes a wild card", () => {
  for (const hand of withFile.none) {
    expect(hand.map(([role]) => role)).toEqual(["Wild card", "Wild card", "Wild card"])
    expect(new Set(hand.map(([, name]) => name)).size).toBe(3)
  }
  expect(withFile.installed).toEqual([["Installed, never started", "Run installed"]])
})

test("without picker.json tags decide", () => {
  expect(byTags.lists[1]).toEqual(["By tags"])
  expect(byTags.hands[0]).toEqual([["Wild card", "By tags"]])
})
