// Library home: "Pick a game" tab. Choose how long you have, get three games dealt
//
// What a game is like comes from Cache/picker.json, written by the gamelog project (sitting in minutes, genre, energy).
// A game that is not in it, or no file at all: a guess from Steam's store tags. The rest is Steam's own data
// (window.opener). Styles: Game Picker.css

;(() => {
  "use strict"

  // Address of the theme folder: this script is loaded from it
  const THEME_SCRIPT = document.currentScript?.src
    || [...document.scripts].map(script => script.src).find(src => /\/themes\/[^/]+\/.*Game(%20|\+| )Picker\.js/.test(src)) || ""
  const THEME_URL = THEME_SCRIPT.match(/^.*\/themes\/[^/]+\//)?.[0] || ""
  const PICKER_FILE = "Cache/picker.json"

  const TIME_KEY = "nevko-picker-criterion"
  const GENRE_KEY = "nevko-picker-genre"
  const ENERGY_KEY = "nevko-picker-energy"
  const INSTALLED_KEY = "nevko-picker-installed"
  const HAND = 3 // cards dealt
  const CHECK_EVERY = 1000 // ms
  const HOUR = 60


  // How long one sitting takes, guessed from tags

  const [QUICK, RUN, EVENING, LONG] = [0, 1, 2, 3]

  // [weight, tag numbers]. Numbers are the same in every language
  const QUICK_TAGS = [
    [4, [6621, 1665, 1752, 7178]], // Pinball, Match 3, Rhythm, Party Game
    [3, [5154, 8093, 13070, 1743, 4736, 6506, 5390, 1674]], // Score Attack, Minigames, Solitaire, Fighting, 2D Fighter, 3D Fighter, Time Attack, Typing
    [2, [1773, 699, 7108, 3877, 4255, 379975, 615955]], // Arcade, Racing, Party, Precision Platformer, Shoot 'Em Up, Clicker, Idler
    [1, [701, 597]], // Sports, Casual
  ]
  const RUN_TAGS = [
    [4, [42804, 1091588, 723991, 176981, 1084988, 1718, 620519, 1199779, 745697]], // Action Roguelike, Roguelike Deckbuilder, Bullet Heaven, Battle Royale, Auto Battler, MOBA, Hero Shooter, Extraction Shooter, Social Deduction
    [3, [1716, 3959, 9271]], // Roguelike, Roguelite, Trading Card Game
    [2, [791774, 1666, 1770, 1645, 3878]], // Card Battler, Card Game, Board Game, Tower Defense, Competitive
    [1, [5711, 1775]], // Team-Based, PvP
  ]
  const LONG_TAGS = [
    [5, [1670, 4364, 1100689, 1754]], // 4X, Grand Strategy, Open World Survival Craft, MMORPG
    [4, [1695, 4434, 4474, 220585, 4328]], // Open World, JRPG, CRPG, Colony Sim, City Builder
    [3, [10695, 255534, 87918]], // Party-Based RPG, Automation, Farming Sim
    [2, [122, 10235, 7332, 9204, 12472]], // RPG, Life Sim, Base Building, Immersive Sim, Management
    [1, [4231, 1742, 3810, 1662, 1702, 3834]], // Action RPG, Story Rich, Sandbox, Survival, Crafting, Exploration
  ]

  const score = (tags, table) => table.reduce((sum, [weight, ids]) => sum + weight * ids.filter(id => tags.has(id)).length, 0)

  function guessLength(tags) {
    const quick = score(tags, QUICK_TAGS), run = score(tags, RUN_TAGS), long = score(tags, LONG_TAGS)
    if (run >= 5 && run >= quick && run + 1 >= long) return RUN // roguelikes often carry an RPG tag too
    if (quick >= 5 && quick >= long) return QUICK
    return long >= 6 ? LONG : EVENING
  }


  // Choices

  const NOT_A_GAME = [87, 8013] // Utilities, Software
  const STARTED = 30 // minutes played, less is only a look

  // The index is the length: QUICK, RUN, EVENING, LONG. upTo: minutes of one sitting
  const TIMES = [
    { id: "quick", name: "Quick rounds", time: "5\u201315 min", upTo: 15, hint: "A few rounds, songs or races, and you can stop after any of them." },
    { id: "run", name: "One run", time: "20\u201340 min", upTo: 40, hint: "One run or match from start to end." },
    { id: "evening", name: "An evening", time: "45\u201390 min", upTo: 90, hint: "A level, a chapter or a few missions." },
    { id: "long", name: "Long session", time: "2 h or more", upTo: Infinity, hint: "Worlds to get lost in. Best with a free evening." },
  ]
  const GENRES = {
    action: "Action", arcade: "Arcade", fps: "Shooter", horror: "Horror", narrative: "Story", openworld: "Open world", party: "Party", platformer: "Platformer",
    puzzle: "Puzzle", racing: "Racing", rhythm: "Rhythm", roguelike: "Roguelike", rpg: "RPG", sim: "Sim", strategy: "Strategy", survival: "Survival",
  }
  // A long session is also good for these when one sitting is an hour or more. They stay in An evening too
  const LONG_TOO = ["openworld", "rpg", "survival", "sim", "strategy"]
  const ENERGIES = { chill: "Chill", mid: "Medium", sweat: "Sweaty" }

  // Started games: the last played first. The others: the best reviewed first
  const byInterest = (a, b) => b.last - a.last || b.review - a.review || a.name.localeCompare(b.name)


  // Steam's data

  const shared = window.opener

  let facts = {} // appid -> { sitting, genre, energy, social, skip }, skip: a tool or another edition of a game you have
  async function loadFacts() {
    try {
      const response = await fetch(`${THEME_URL}${PICKER_FILE}?${Date.now()}`, { cache: "no-store" })
      facts = response.ok ? (await response.json()).games || {} : {}
    } catch (error) {
      facts = {}
      console.warn(`[NEVKO] Game Picker: ${PICKER_FILE} is not read, tags are used`, error)
    }
  }

  // The list behind Steam's own "All Games" shelf, without what you have hidden
  const libraryApps = () => shared.collectionStore?.allGamesCollection?.visibleApps || []

  function readGames() {
    const games = []
    for (const app of libraryApps()) {
      if (app.BIsShortcut?.()) continue
      const tags = new Set(app.store_tag || [])
      const fact = facts[app.appid]
      if (fact ? fact.skip : NOT_A_GAME.some(tag => tags.has(tag))) continue
      const played = app.minutes_playtime_forever || 0
      games.push({
        app, played,
        id: app.appid,
        name: app.display_name || String(app.appid),
        longToo: !!fact && fact.sitting >= 60 && LONG_TOO.includes(fact.genre),
        length: fact ? TIMES.findIndex(time => fact.sitting <= time.upTo) : guessLength(tags),
        sitting: fact?.sitting,
        genre: fact?.genre,
        energy: fact?.energy,
        last: played >= STARTED ? app.rt_last_time_played || 0 : 0,
        review: app.review_percentage || 0,
        installed: !!app.local_per_client_data?.installed,
      })
    }
    return games
  }

  function coverUrls(app) {
    const store = shared.appStore
    const urls = []
    for (const get of [() => store.GetCustomImageURLs(app, 0), () => store.GetCachedVerticalCapsuleURL(app), () => store.GetVerticalCapsuleURLForApp(app)]) {
      try { urls.push(...[get()].flat().filter(Boolean)) } catch { /* the next address then */ }
    }
    return urls.map(url => (url.startsWith("/") ? `https://steamloopback.host${url}` : url))
  }

  function openGame(id) {
    const api = [window, shared].map(win => { try { return win?.SteamClient?.URL } catch { return null } }).find(url => url?.ExecuteSteamURL)
    api?.ExecuteSteamURL(`steam://nav/games/details/${id}`)
  }


  // Page

  function make(tag, className, content) {
    const el = document.createElement(tag)
    if (className) el.className = className
    if (content) el.textContent = content
    return el
  }

  function duration(minutes) {
    if (minutes < HOUR) return `${Math.max(1, Math.round(minutes))} min`
    const hours = minutes / HOUR
    return `${hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours)} h`
  }

  const detail = game => [game.sitting && `${game.sitting} min`, game.played ? `${duration(game.played)} played` : "Not played yet"].filter(Boolean).join(" \u00b7 ")

  function card(game, role) {
    const el = make("button", "nk-picker-card")
    el.type = "button"
    el.title = [
      game.name,
      detail(game),
      [GENRES[game.genre], ENERGIES[game.energy]].filter(Boolean).join(", "),
      game.review ? `Reviews: ${game.review}% positive` : "",
    ].filter(Boolean).join("\n")

    const cover = make("span", "nk-picker-cover")
    cover.append(make("span", "nk-picker-cover-name", game.name))
    const urls = coverUrls(game.app)
    if (urls.length) {
      const image = make("img")
      image.loading = "lazy"
      image.alt = ""
      image.addEventListener("error", () => { if (urls.length) image.src = urls.shift(); else image.remove() })
      image.src = urls.shift()
      cover.append(image)
    }
    if (game.installed) cover.append(make("span", "nk-picker-installed", "Installed"))

    if (role) el.append(make("span", "nk-picker-role", role))
    el.append(cover, make("span", "nk-picker-name", game.name), make("span", "nk-picker-detail", detail(game)))
    el.addEventListener("click", () => openGame(game.id))
    return el
  }

  const chosen = () => Math.max(0, TIMES.findIndex(time => time.id === localStorage.getItem(TIME_KEY)))
  const chosenIn = (key, list) => { const id = localStorage.getItem(key); return id in list ? id : "" }
  const installedOnly = () => localStorage.getItem(INSTALLED_KEY) === "1"

  function chip(name, pressed, onClick) {
    const button = make("button", "nk-picker-criterion", name)
    button.type = "button"
    button.setAttribute("aria-pressed", String(pressed))
    button.addEventListener("click", onClick)
    return button
  }

  // One row of optional choices, "Any" first. Only what the games at hand have
  function choices(page, label, key, list, games, field) {
    const now = chosenIn(key, list)
    const ids = Object.keys(list).filter(id => id === now || games.some(game => game[field] === id))
    const row = make("div", "nk-picker-choices")
    row.setAttribute("role", "group")
    row.setAttribute("aria-label", label)
    row.append(make("span", "nk-picker-label", label))
    for (const id of ["", ...ids]) {
      row.append(chip(id ? list[id] : "Any", id === now, () => { localStorage.setItem(key, id); fill(page) }))
    }
    return row
  }

  let showAll = false
  const ROLES = { started: "Keep playing", installed: "Installed, never started", wild: "Wild card" }
  const roleOf = game => (game.played >= STARTED ? "started" : game.installed ? "installed" : "wild")
  let deck = { of: "", piles: {}, hand: [] } // of: the choices it was dealt for. hand: [{ id, role }]

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]]
    }
    return list
  }

  // The next game of a role that is not on the table. A pile is dealt to its end before it starts again: started games
  // the last played first, the others shuffled
  function draw(role, games, taken) {
    const mine = games.filter(game => roleOf(game) === role)
    const free = new Set(mine.filter(game => !taken.has(game.id)).map(game => game.id))
    if (!free.size) return null
    for (;;) {
      if (!deck.piles[role]?.length) deck.piles[role] = role === "started" ? mine.sort(byInterest).map(game => game.id) : shuffle(mine.map(game => game.id))
      const id = deck.piles[role].shift()
      if (free.has(id)) return id
    }
  }

  // One card of every role. No game for a role: another wild card, from the other piles when the wild one is empty
  function deal(games, of, again) {
    if (deck.of !== of) deck = { of, piles: {}, hand: [] }
    const here = new Map(games.map(game => [game.id, game]))
    const hand = again ? [] : deck.hand.filter(({ id }) => here.has(id))
    const taken = new Set(hand.map(({ id }) => id))
    const put = (role, id) => { if (id) { hand.push({ id, role }); taken.add(id) } }
    for (const role of ["started", "installed"]) {
      if (hand.length < HAND && !hand.some(dealt => dealt.role === role)) put(role, draw(role, games, taken))
    }
    while (hand.length < Math.min(HAND, games.length)) {
      put("wild", ["wild", "installed", "started"].reduce((id, role) => id ?? draw(role, games, taken), null))
    }
    const order = Object.keys(ROLES)
    deck.hand = hand.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))
    return deck.hand.map(({ id, role }) => ({ game: here.get(id), role }))
  }

  function fill(page, again = false) {
    const length = chosen()
    page.textContent = ""

    const bar = make("div", "nk-picker-criteria")
    TIMES.forEach((time, index) => {
      const button = chip(time.name, index === length, () => { localStorage.setItem(TIME_KEY, time.id); fill(page) })
      button.append(make("span", "nk-picker-time", time.time))
      bar.append(button)
    })
    const label = make("label", "nk-picker-filter")
    const box = make("input")
    box.type = "checkbox"
    box.checked = installedOnly()
    box.addEventListener("change", () => { localStorage.setItem(INSTALLED_KEY, box.checked ? "1" : "0"); fill(page) })
    label.append(box, "Installed only")
    bar.append(label)
    page.append(bar)

    const fitting = readGames().filter(game => (game.length === length || (length === LONG && game.longToo)) && (!installedOnly() || game.installed))
    if (Object.keys(facts).length) {
      page.append(choices(page, "Genre", GENRE_KEY, GENRES, fitting, "genre"), choices(page, "Energy", ENERGY_KEY, ENERGIES, fitting, "energy"))
    }
    const genre = Object.keys(facts).length ? chosenIn(GENRE_KEY, GENRES) : ""
    const energy = Object.keys(facts).length ? chosenIn(ENERGY_KEY, ENERGIES) : ""
    const games = fitting.filter(game => (!genre || game.genre === genre) && (!energy || game.energy === energy))
    page.append(make("p", "nk-picker-hint", TIMES[length].hint))
    if (!games.length) { page.append(make("p", "nk-picker-note", "No games fit here. Try another genre or energy.")); return }

    const hand = make("div", "nk-picker-hand")
    hand.append(...deal(games, [length, genre, energy, installedOnly()].join(), again).map(({ game, role }) => card(game, ROLES[role])))
    const actions = make("div", "nk-picker-actions")
    const next = make("button", "nk-picker-deal", "Deal again")
    next.type = "button"
    next.disabled = games.length <= HAND
    next.addEventListener("click", () => { fill(page, true); page.querySelector(".nk-picker-deal")?.focus() })
    const all = chip(showAll ? "Hide the list" : `Show all ${games.length}`, showAll, () => { showAll = !showAll; fill(page) })
    all.classList.add("nk-picker-all")
    actions.append(next, all)
    page.append(hand, actions)
    if (!showAll) return

    for (const [name, group] of [["Keep playing", games.filter(game => game.played >= STARTED)], ["Not started yet", games.filter(game => game.played < STARTED)]]) {
      if (!group.length) continue
      const head = make("h2", "nk-picker-section", name)
      head.append(make("span", "nk-picker-count", String(group.length)))
      const grid = make("div", "nk-picker-grid")
      grid.append(...group.sort(byInterest).map(game => card(game)))
      page.append(head, grid)
    }
  }


  // Tabs on the library home

  // Steam's class names change with updates, the names inside its components do not: the shelves of the library home
  // know the element that scrolls them
  // This window has no React root of its own: SharedJSContext draws into it through a portal, so the search starts at
  // any element here, goes up to the portal and then down
  const PORTAL = 4 // fiber.tag

  function findHome() {
    let top = null
    for (const el of document.body.querySelectorAll("*")) {
      const key = Object.keys(el).find(name => name.startsWith("__reactFiber$"))
      if (!key) continue
      top = el[key]
      break
    }
    while (top?.return && top.tag !== PORTAL) top = top.return

    const queue = top?.child ? [top.child] : []
    while (queue.length) {
      const fiber = queue.pop()
      const scroll = fiber.memoizedProps?.scrollElement
      if (scroll?.ownerDocument === document && scroll.isConnected && fiber.stateNode && "AddShowcase" in fiber.stateNode) return scroll
      if (fiber.sibling) queue.push(fiber.sibling)
      if (fiber.child) queue.push(fiber.child)
    }
    return null
  }

  let home = null // { scroll, tabs, page, count }

  async function show(open) {
    const { scroll, tabs, page } = home
    scroll.toggleAttribute("data-nk-picker-open", open)
    tabs.querySelectorAll("button").forEach((button, index) => button.setAttribute("aria-selected", String(open === (index === 1))))
    page.textContent = ""
    if (!open) return
    scroll.scrollTop = 0
    showAll = false
    await loadFacts() // read every time: gamelog may have written it since
    if (!scroll.hasAttribute("data-nk-picker-open")) return
    home.count = libraryApps().length
    fill(page)
  }

  // Steam goes on adding games for a while after the start
  function refresh() {
    if (!home.scroll.hasAttribute("data-nk-picker-open") || libraryApps().length === home.count) return
    home.count = libraryApps().length
    fill(home.page)
  }

  function mount(scroll) {
    const tabs = make("div", "nk-picker-tabs")
    tabs.setAttribute("role", "tablist")
    for (const [index, name] of ["Library", "Pick a game"].entries()) {
      const button = make("button", "nk-picker-tab", name)
      button.type = "button"
      button.setAttribute("role", "tab")
      button.addEventListener("click", () => show(index === 1))
      tabs.append(button)
    }
    const page = make("div", "nk-picker-page")
    scroll.prepend(tabs, page)
    home = { scroll, tabs, page }
    console.info("[NEVKO] Game Picker: tab added")
    show(false)
  }

  if (!shared) return
  setInterval(() => {
    if (document.hidden || !shared.collectionStore) return
    try {
      if (home?.tabs.isConnected) return refresh()
      const scroll = findHome()
      if (scroll) mount(scroll)
    } catch (error) { console.warn("[NEVKO] Game Picker: the library home is not found", error) }
  }, CHECK_EVERY)
})()
