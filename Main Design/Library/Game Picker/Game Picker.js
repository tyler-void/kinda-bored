// Library home: "Pick a game" tab, your games by how long one sitting takes: a few rounds, one run, an evening, a long session
// Everything comes from Steam's own data (window.opener). Styles: Game Picker.css
//
// A game in the wrong place: add its appid to BY_HAND. A new criterion is one more entry in CRITERIA

;(() => {
  "use strict"

  const CRITERION_KEY = "nevko-picker-criterion"
  const INSTALLED_KEY = "nevko-picker-installed"
  const CHECK_EVERY = 1000 // ms
  const HOUR = 60


  // How long one sitting takes

  const [QUICK, RUN, EVENING, LONG] = [0, 1, 2, 3]

  // Steam does not know this, so it is an estimate from the store tags: [weight, tag numbers]. Numbers are the same in
  // every language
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

  function sitting(id, tags) {
    if (id in BY_HAND) return BY_HAND[id]
    const quick = score(tags, QUICK_TAGS), run = score(tags, RUN_TAGS), long = score(tags, LONG_TAGS)
    if (run >= 5 && run >= quick && run + 1 >= long) return RUN // roguelikes often carry an RPG tag too
    if (quick >= 5 && quick >= long) return QUICK
    return long >= 6 ? LONG : EVENING
  }


  // Criteria

  const NOT_A_GAME = [87, 8013] // Utilities, Software
  const STARTED = 30 // minutes played, less is only a look

  // Started games: the last played first. The others: the best reviewed first
  const byInterest = (a, b) => b.last - a.last || b.review - a.review || a.name.localeCompare(b.name)
  const ofLength = length => ({
    sections: ["Keep playing", "Not started yet"],
    section: game => (game.sitting !== length ? -1 : game.played >= STARTED ? 0 : 1),
    sort: byInterest,
  })

  // game: { id, name, sitting, played (minutes), last (0 until started), review, tags, installed }
  // section(game): index in sections, or -1 to leave the game out
  const CRITERIA = [
    { id: "quick", name: "Quick rounds", time: "5–20 min", hint: "A few rounds, songs or races, and you can stop after any of them.", ...ofLength(QUICK) },
    { id: "run", name: "One run", time: "30–60 min", hint: "One run or match from start to end, like Risk of Rain 2 or Slay the Spire.", ...ofLength(RUN) },
    { id: "evening", name: "An evening", time: "1–2 h", hint: "A level, a chapter or a few missions.", ...ofLength(EVENING) },
    { id: "long", name: "Long session", time: "3 h or more", hint: "Worlds to get lost in, like Red Dead Redemption 2. Best with a free day.", ...ofLength(LONG) },
  ]


  // Steam's data

  const shared = window.opener

  // The list behind Steam's own "All Games" shelf, without what you have hidden
  const libraryApps = () => shared.collectionStore?.allGamesCollection?.visibleApps || []

  function readGames() {
    const games = []
    for (const app of libraryApps()) {
      if (app.BIsShortcut?.()) continue
      const tags = new Set(app.store_tag || [])
      if (!(app.appid in BY_HAND) && NOT_A_GAME.some(tag => tags.has(tag))) continue
      const played = app.minutes_playtime_forever || 0
      games.push({
        app, tags, played,
        id: app.appid,
        name: app.display_name || String(app.appid),
        sitting: sitting(app.appid, tags),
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

  const detail = game => (game.played ? `${duration(game.played)} played` : "Not played yet")

  function card(game) {
    const el = make("button", "nk-picker-card")
    el.type = "button"
    el.title = [
      game.name,
      detail(game),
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

  const chosen = () => CRITERIA.find(criterion => criterion.id === localStorage.getItem(CRITERION_KEY)) || CRITERIA[0]
  const installedOnly = () => localStorage.getItem(INSTALLED_KEY) === "1"

  function fill(page) {
    const criterion = chosen()
    page.textContent = ""

    const bar = make("div", "nk-picker-criteria")
    for (const item of CRITERIA) {
      const button = make("button", "nk-picker-criterion", item.name)
      button.type = "button"
      if (item.time) button.append(make("span", "nk-picker-time", item.time))
      button.setAttribute("aria-pressed", String(item === criterion))
      button.addEventListener("click", () => { localStorage.setItem(CRITERION_KEY, item.id); fill(page) })
      bar.append(button)
    }
    const label = make("label", "nk-picker-filter")
    const box = make("input")
    box.type = "checkbox"
    box.checked = installedOnly()
    box.addEventListener("change", () => { localStorage.setItem(INSTALLED_KEY, box.checked ? "1" : "0"); fill(page) })
    label.append(box, "Installed only")
    bar.append(label)
    page.append(bar, make("p", "nk-picker-hint", criterion.hint))

    const games = readGames().filter(game => !installedOnly() || game.installed)
    const groups = criterion.sections.map(() => [])
    for (const game of games) groups[criterion.section(game)]?.push(game)

    groups.forEach((group, index) => {
      if (!group.length) return
      const head = make("h2", "nk-picker-section", criterion.sections[index])
      head.append(make("span", "nk-picker-count", String(group.length)))
      const grid = make("div", "nk-picker-grid")
      grid.append(...group.sort(criterion.sort).map(card))
      page.append(head, grid)
    })

    if (!groups.some(group => group.length)) page.append(make("p", "nk-picker-note", "No games fit here."))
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

  function show(open) {
    const { scroll, tabs, page } = home
    scroll.toggleAttribute("data-nk-picker-open", open)
    tabs.querySelectorAll("button").forEach((button, index) => button.setAttribute("aria-selected", String(open === (index === 1))))
    page.textContent = ""
    if (!open) return
    scroll.scrollTop = 0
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
