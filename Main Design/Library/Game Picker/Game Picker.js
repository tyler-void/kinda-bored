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

  // Where the tags are wrong, mostly games played in matches
  const BY_HAND = {
    252950: QUICK, // Rocket League®
    714010: QUICK, // Aimlabs
    730: RUN, // Counter-Strike 2
    550: RUN, // Left 4 Dead 2
    444200: RUN, // World of Tanks Blitz
    1407200: RUN, // World of Tanks
    236390: RUN, // War Thunder
    1238860: RUN, // Battlefield 4™
    1238840: RUN, // Battlefield™ 1
    1824220: RUN, // Chivalry 2
    410900: RUN, // Forts
    3241660: RUN, // R.E.P.O.
    3527290: RUN, // PEAK
    686060: RUN, // Mewgenics
    2622380: RUN, // ELDEN RING NIGHTREIGN
    945360: RUN, // Among Us
    686810: RUN, // Hell Let Loose
    1361210: RUN, // Warhammer 40,000: Darktide
    552500: RUN, // Warhammer: Vermintide 2
    1144200: RUN, // Ready or Not
    3097560: RUN, // Liar's Bar
    394310: EVENING, // Punch Club
    1868140: EVENING, // DAVE THE DIVER
    383870: EVENING, // Firewatch
    1671210: EVENING, // DELTARUNE
    12210: LONG, // Grand Theft Auto IV: The Complete Edition
    3240220: LONG, // Grand Theft Auto V Enhanced
    1172620: LONG, // Sea of Thieves: 2026 Edition
    230410: LONG, // Warframe
    1328670: LONG, // Mass Effect™ Legendary Edition
    219990: LONG, // Grim Dawn
  }

  const score = (tags, table) => table.reduce((sum, [weight, ids]) => sum + weight * ids.filter(id => tags.has(id)).length, 0)

  function guessLength(id, tags) {
    if (id in BY_HAND) return BY_HAND[id]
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
      if (fact ? fact.skip : !(app.appid in BY_HAND) && NOT_A_GAME.some(tag => tags.has(tag))) continue
      const played = app.minutes_playtime_forever || 0
      games.push({
        app, played,
        id: app.appid,
        name: app.display_name || String(app.appid),
        length: fact ? TIMES.findIndex(time => fact.sitting <= time.upTo) : guessLength(app.appid, tags),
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

  function card(game) {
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
  let deck = { of: "", rest: [], hand: [] } // of: the choices it was shuffled for

  // Nobody comes back before every game was dealt once
  function deal(games, of, again) {
    if (deck.of !== of) deck = { of, rest: [], hand: [] }
    const here = new Map(games.map(game => [game.id, game]))
    const kept = deck.hand.filter(id => here.has(id))
    if (again || kept.length < Math.min(HAND, games.length)) {
      const hand = again ? [] : kept
      while (hand.length < Math.min(HAND, games.length)) {
        if (!deck.rest.length) {
          deck.rest = [...here.keys()]
          for (let i = deck.rest.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck.rest[i], deck.rest[j]] = [deck.rest[j], deck.rest[i]]
          }
        }
        const id = deck.rest.pop()
        if (here.has(id) && !hand.includes(id)) hand.push(id)
      }
      deck.hand = hand
    }
    return deck.hand.map(id => here.get(id))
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

    const fitting = readGames().filter(game => game.length === length && (!installedOnly() || game.installed))
    if (Object.keys(facts).length) {
      page.append(choices(page, "Genre", GENRE_KEY, GENRES, fitting, "genre"), choices(page, "Energy", ENERGY_KEY, ENERGIES, fitting, "energy"))
    }
    const genre = Object.keys(facts).length ? chosenIn(GENRE_KEY, GENRES) : ""
    const energy = Object.keys(facts).length ? chosenIn(ENERGY_KEY, ENERGIES) : ""
    const games = fitting.filter(game => (!genre || game.genre === genre) && (!energy || game.energy === energy))
    page.append(make("p", "nk-picker-hint", TIMES[length].hint))
    if (!games.length) { page.append(make("p", "nk-picker-note", "No games fit here. Try another genre or energy.")); return }

    const hand = make("div", "nk-picker-hand")
    hand.append(...deal(games, [length, genre, energy, installedOnly()].join(), again).map(card))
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
      grid.append(...group.sort(byInterest).map(card))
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
