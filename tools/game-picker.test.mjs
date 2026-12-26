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

const page = `<!doctype html><style>button{align-items:flex-start}*{scrollbar-width:none}body{margin:0;height:100vh}#scroll{height:100vh;overflow:auto}</style>
<link rel=stylesheet href="/themes/T/Main Design/Library/Game Picker/Game Picker.css"><div id=root><div id=scroll><div id=native>Steam's shelves</div></div></div><script>
const scroll=document.getElementById("scroll"),home={memoizedProps:{scrollElement:scroll},stateNode:{AddShowcase(){}}},portal={tag:4,child:home,return:{tag:3}}
home.return=portal;document.getElementById("native").__reactFiber$x={tag:5,memoizedProps:{},return:home}
window.opened=[];Object.defineProperty(window,"opener",{value:{collectionStore:{allGamesCollection:{visibleApps:Object.values(${JSON.stringify(GAMES)})}},SteamClient:{URL:{ExecuteSteamURL:u=>opened.push(u)}},appStore:{}}})
</script><script src="/themes/T/Main%20Design/Library/Game%20Picker/Game%20Picker.js"></script><script>
const wait=ms=>new Promise(r=>setTimeout(r,ms)),all=s=>[...document.querySelectorAll(s)],one=s=>document.querySelector(s)
const HAND=".nk-picker-hand:not(.nk-picker-leaving) .nk-picker-card"
const names=s=>all(s+" .nk-picker-name").map(e=>e.textContent),hand=()=>all(HAND).map(c=>[c.querySelector(".nk-picker-role").textContent,c.querySelector(".nk-picker-name").textContent])
const choose=async i=>{all(".nk-picker-criterion")[i].click();await wait(20)},box=s=>{const b=one(s).getBoundingClientRect();return[b.left,b.top,b.width,b.height].map(Math.round)}
const pick=async(menu,name)=>{all(".nk-picker-trigger")[menu].click();all(".nk-picker-menu:not(.nk-picker-leaving) .nk-picker-option").find(o=>o.textContent===name).click();await wait(20)}
const inside=(e,p)=>{const a=e.getBoundingClientRect(),b=p.getBoundingClientRect();return a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1}
;(async()=>{const out={};await wait(1300);all(".nk-picker-tab")[1].click();await wait(400);await choose(1);await wait(900)
const stage=one(".nk-picker-stage")
out.native=one("#native").offsetHeight;out.cover=box(".nk-picker-cover").slice(2);out.overflow=[scroll.scrollHeight-scroll.clientHeight,document.documentElement.scrollWidth-innerWidth,one(".nk-picker-bar").scrollWidth-one(".nk-picker-bar").clientWidth]
out.cards=all(HAND).map(c=>[inside(c,stage),inside(c.querySelector(".nk-picker-panel"),stage),inside(c.querySelector(".nk-picker-go"),c.querySelector(".nk-picker-panel"))])
const over=(a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return x.left<y.right&&y.left<x.right&&x.top<y.bottom&&y.top<x.bottom}
out.crossed=all(HAND).some(c=>over(c,one(".nk-picker-line"))||over(c,one(".nk-picker-actions")));out.foot=inside(one(".nk-picker-foot"),stage);out.fonts=0
out.lamps=all(HAND+"[data-lit]").length;out.first=all(HAND)[0].hasAttribute("data-lit");all(HAND)[2]?.dispatchEvent(new PointerEvent("pointerenter"));out.lit=all(HAND).map(c=>c.hasAttribute("data-lit"))
out.line=one(".nk-picker-line").textContent;out.count=one(".nk-picker-count").textContent;out.drift=one(".nk-picker-page").hasAttribute("data-drift")===document.hasFocus()
const bar=one(".nk-picker-bar"),before=[box(".nk-picker-stage"),box(".nk-picker-bar"),box(".nk-picker-table")],controls=[...bar.children]
one(".nk-picker-criterion[aria-checked=true]").focus();one(".nk-picker-times").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}));await wait(20)
out.arrow=[document.activeElement.textContent,document.activeElement.getAttribute("aria-checked")];await choose(1)
if(out.menus=all(".nk-picker-trigger").length){const t=all(".nk-picker-trigger")[0];t.click();out.columns=getComputedStyle(one(".nk-picker-menu")).gridTemplateColumns.split(" ").length;out.moved=JSON.stringify([box(".nk-picker-stage"),box(".nk-picker-bar"),box(".nk-picker-table")])!==JSON.stringify(before)
document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));out.escape=document.activeElement===t&&t.getAttribute("aria-expanded")
await pick(1,"Chill");out.chill=one(".nk-picker-count").textContent;out.focus=document.activeElement===all(".nk-picker-trigger")[1];await pick(1,"Any");await pick(0,"Roguelike");await pick(0,"Any")}
await wait(300);out.moved||=JSON.stringify([box(".nk-picker-stage"),box(".nk-picker-bar"),box(".nk-picker-table")])!==JSON.stringify(before);out.kept=bar.isConnected&&controls.every((c,i)=>bar.children[i]===c);out.left=all(".nk-picker-leaving").length
one(".nk-picker-all").click();out.lists=[];for(const i of [0,1,2,3]){await choose(i);out.lists.push(names(".nk-picker-grid"))}
await choose(1);out.hands=[hand()];for(let i=0;i<8;i++){one(".nk-picker-deal").click();out.hands.push(hand())}
opened.length=0;for(const c of all(HAND))c.querySelector(".nk-picker-go").click();out.go=all(HAND).map((c,i)=>[c.querySelector(".nk-picker-go").textContent,opened[i]])
one(".nk-picker-filter").click();out.installed=hand();out.switched=one(".nk-picker-filter").getAttribute("aria-checked");one(".nk-picker-filter").click()
await choose(0);out.none=[hand()];for(let i=0;i<12;i++){one(".nk-picker-deal").click();out.none.push(hand())}
await choose(1);opened.length=0;one(HAND+" .nk-picker-open").click();out.opened=opened[0];all(".nk-picker-tab")[0].click();out.closed=one("#native").offsetHeight;out.emptied=one(".nk-picker-page").childElementCount
await fetch("/result",{method:"POST",body:JSON.stringify(out)})})().catch(e=>fetch("/result",{method:"POST",body:JSON.stringify({error:String(e.stack)})}))
</script>`

async function open(file, [width, height] = [1280, 1000]) {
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
  const edge = Bun.spawn([EDGE, "--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${profile}`, `--window-size=${width},${height}`, "--force-device-scale-factor=1", "--remote-debugging-port=0", server.url.href], { stdout: "ignore", stderr: "ignore" })
  afterAll(async () => { edge.kill(); await edge.exited; server.stop(true); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* Edge still holds it: temp */ } })
  const answer = await Promise.race([result, Bun.sleep(25000).then(() => ({ error: "no answer from the page" }))])
  if (answer.error) throw new Error(answer.error)
  return answer
}
const [withFile, byTags, small, wide] = await Promise.all([open(true), open(false), open(true, [1160, 660]), open(true, [3160, 1080])])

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
    expect(hand.map(([role]) => role)).toEqual(["Keep playing", "Installed, new to you", "Wild card"])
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
  expect(withFile.installed).toEqual([["Installed, new to you", "Run installed"]])
})

test("without picker.json tags decide", () => {
  expect(byTags.lists[1]).toEqual(["By tags"])
  expect(byTags.hands[0]).toEqual([["Wild card", "By tags"]])
})

test("fills the window without scrolling, nothing sticks out or lies over the headline", () => {
  for (const at of [withFile, small, wide]) {
    expect(at.overflow).toEqual([0, 0, 0])
    expect(at.cards).toEqual(Array(3).fill([true, true, true]))
    expect(at.foot).toBe(true)
    expect(at.crossed).toBe(false)
  }
  expect(wide.cover[1]).toBeGreaterThan(700)
  expect(wide.cover[1]).toBeLessThanOrEqual(900)
})

test("a choice moves nothing, rebuilds no control and keeps the focus", () => {
  for (const at of [withFile, small, wide]) {
    expect(at.moved).toBe(false)
    expect(at.kept).toBe(true)
    expect(at.left).toBe(0) // the old cards are gone
  }
  expect(withFile.arrow).toEqual(["An evening", "true"])
  expect(withFile.columns).toBe(2)
  expect(withFile.escape).toBe("false")
  expect(withFile.focus).toBe(true)
  expect(withFile.chill).toBe("20\u201340 min \u00b7 5 games")
  expect(withFile.switched).toBe("true")
  expect(withFile.emptied).toBe(0)
})

test("one lamp: the lit card, Play or Install", () => {
  expect(withFile.lamps).toBe(1)
  expect(withFile.first).toBe(true)
  expect(withFile.lit).toEqual([false, false, true])
  expect(withFile.drift).toBe(true)
  expect(withFile.go[0]).toEqual(["Install", expect.stringMatching(/^steam:\/\/nav\/games\/details\/1[12]$/)])
  expect(withFile.go[1]).toEqual(["Play", "steam://rungameid/13"])
  expect(withFile.line).toBe("One good run")
  expect(withFile.count).toBe("20\u201340 min \u00b7 13 games")
})
