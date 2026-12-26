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

  // The index is the length: QUICK, RUN, EVENING, LONG. from, upTo: minutes of one sitting. line: the headline, its
  // last word in the serif
  const TIMES = [
    { id: "quick", name: "Quick rounds", time: "5\u201315 min", from: 5, upTo: 15, line: ["Just a few", "rounds"] },
    { id: "run", name: "One run", time: "20\u201340 min", from: 20, upTo: 40, line: ["One good", "run"] },
    { id: "evening", name: "An evening", time: "45\u201390 min", from: 45, upTo: 90, line: ["You have an", "evening"] },
    { id: "long", name: "Long session", time: "2 h or more", from: 120, upTo: Infinity, line: ["Get lost for a", "while"] },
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

  function steam(url) {
    const api = [window, shared].map(win => { try { return win?.SteamClient?.URL } catch { return null } }).find(found => found?.ExecuteSteamURL)
    api?.ExecuteSteamURL(url)
  }
  const openGame = id => steam(`steam://nav/games/details/${id}`)
  const playGame = id => steam(`steam://rungameid/${id}`)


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

  // A label that rolls over to its copy on hover
  function rolling(text) {
    const label = make("span", "nk-picker-roll")
    label.append(make("span"))
    write(label, text)
    return label
  }
  function write(label, text) {
    label.firstChild.textContent = label.firstChild.dataset.text = text
  }

  function action(className, text, onClick) {
    const button = make("button", className)
    button.type = "button"
    button.append(rolling(text))
    button.addEventListener("click", onClick)
    return button
  }

  function cover(game) {
    const el = make("span", "nk-picker-cover")
    el.append(make("span", "nk-picker-cover-name", game.name))
    const urls = coverUrls(game.app)
    if (urls.length) {
      const image = make("img")
      image.loading = "lazy"
      image.alt = ""
      image.addEventListener("error", () => { if (urls.length) image.src = urls.shift(); else image.remove() })
      image.src = urls.shift()
      el.append(image)
    }
    return el
  }

  const about = game => [
    game.name,
    detail(game),
    [GENRES[game.genre], ENERGIES[game.energy]].filter(Boolean).join(", "),
    game.review ? `Reviews: ${game.review}% positive` : "",
  ].filter(Boolean).join("\n")

  // A game in the whole list
  function listed(game) {
    const el = make("button", "nk-picker-listed")
    el.type = "button"
    el.title = about(game)
    el.append(cover(game), make("span", "nk-picker-name", game.name), make("span", "nk-picker-detail", detail(game)))
    el.addEventListener("click", () => openGame(game.id))
    return el
  }

  // A dealt game: the cover, and a glass panel over its edge
  function card(game, role) {
    const el = make("article", "nk-picker-card")
    el.title = about(game)
    const open = make("button", "nk-picker-open")
    open.type = "button"
    open.setAttribute("aria-label", `${game.name}: open its page`)
    open.addEventListener("click", () => openGame(game.id))
    open.append(cover(game))

    const minutes = make("p", "nk-picker-minutes")
    minutes.append(make("b", "", String(game.sitting ?? TIMES[game.length].from)), make("span", "", "min or more"))
    const panel = make("div", "nk-picker-panel")
    panel.append(
      make("span", "nk-picker-role", role),
      make("span", "nk-picker-name", game.name),
      minutes,
      make("span", "nk-picker-played", game.played ? `${duration(game.played)} played` : "Not played yet"),
      game.installed ? action("nk-picker-go", "Play", () => playGame(game.id)) : action("nk-picker-go", "Install", () => openGame(game.id)),
    )
    el.append(open, panel)
    for (const event of ["pointerenter", "focusin"]) el.addEventListener(event, () => light(el))
    el.addEventListener("pointermove", event => {
      const box = panel.getBoundingClientRect()
      panel.style.setProperty("--pk-x", `${event.clientX - box.left}px`)
      panel.style.setProperty("--pk-y", `${event.clientY - box.top}px`)
    })
    return el
  }

  // One card of the hand is lit, its button is the one lamp of the page
  function light(el) {
    for (const other of el.parentElement?.children || []) other.toggleAttribute("data-lit", other === el)
  }

  const chosen = () => Math.max(0, TIMES.findIndex(time => time.id === localStorage.getItem(TIME_KEY)))
  const chosenIn = (key, list) => { const id = localStorage.getItem(key); return id in list ? id : "" }
  const installedOnly = () => localStorage.getItem(INSTALLED_KEY) === "1"

  // Arrow keys, Home and End in a row or grid of options
  function step(event, options, columns = 1) {
    const now = options.indexOf(document.activeElement), last = options.length - 1
    const to = { ArrowRight: now + 1, ArrowLeft: now - 1, ArrowDown: now + columns, ArrowUp: now - columns, Home: 0, End: last }[event.key]
    if (to === undefined) return null
    event.preventDefault()
    const next = options[Math.min(last, Math.max(0, to))]
    next.focus()
    return next
  }

  function segmented(page) {
    const el = make("div", "nk-picker-times")
    el.setAttribute("role", "radiogroup")
    el.setAttribute("aria-label", "How long you have")
    el.append(make("span", "nk-picker-thumb"))
    const options = TIMES.map(time => {
      const option = action("nk-picker-criterion", time.name, () => { localStorage.setItem(TIME_KEY, time.id); fill(page) })
      option.setAttribute("role", "radio")
      return option
    })
    el.append(...options)
    el.addEventListener("keydown", event => step(event, options)?.click())
    el.update = () => {
      el.style.setProperty("--at", chosen())
      options.forEach((option, index) => {
        option.setAttribute("aria-checked", String(index === chosen()))
        option.tabIndex = index === chosen() ? 0 : -1
      })
    }
    return el
  }

  // A menu with "Any" first and only what the games at hand have. It floats: nothing below moves
  function dropdown(page, label, key, list, field, columns) {
    const el = make("div", "nk-picker-dropdown")
    const trigger = make("button", "nk-picker-trigger")
    const value = make("span", "nk-picker-value")
    trigger.type = "button"
    trigger.setAttribute("aria-haspopup", "listbox")
    trigger.setAttribute("aria-expanded", "false")
    trigger.append(make("span", "nk-picker-label", label), value)
    el.append(trigger)
    let menu = null

    function close(refocus) {
      if (!menu) return
      const old = menu
      menu = null
      trigger.setAttribute("aria-expanded", "false")
      document.removeEventListener("pointerdown", outside, true)
      old.inert = true
      old.classList.add("nk-picker-leaving")
      setTimeout(() => old.remove(), LEAVE)
      if (refocus) trigger.focus()
    }
    const outside = event => { if (!el.contains(event.target)) close(false) }

    function open() {
      const now = chosenIn(key, list), games = fitting()
      const ids = ["", ...Object.keys(list).filter(id => id === now || games.some(game => game[field] === id))]
      menu = make("div", "nk-picker-menu")
      menu.setAttribute("role", "listbox")
      menu.setAttribute("aria-label", label)
      menu.style.setProperty("--columns", columns)
      const pill = make("span", "nk-picker-pill")
      const options = ids.map(id => {
        const option = make("button", "nk-picker-option", id ? list[id] : "Any")
        option.type = "button"
        option.tabIndex = -1
        option.setAttribute("role", "option")
        option.setAttribute("aria-selected", String(id === now))
        option.addEventListener("click", () => { localStorage.setItem(key, id); close(true); fill(page) })
        const glide = () => {
          pill.style.width = `${option.offsetWidth}px`
          pill.style.height = `${option.offsetHeight}px`
          pill.style.transform = `translate(${option.offsetLeft}px, ${option.offsetTop}px)`
          pill.style.opacity = 1
        }
        option.addEventListener("pointerenter", glide)
        option.addEventListener("focus", glide)
        return option
      })
      menu.append(pill, ...options)
      menu.addEventListener("keydown", event => {
        if (event.key === "Escape") { event.stopPropagation(); close(true) } else if (event.key === "Tab") close(true)
        else step(event, options, columns)
      })
      el.append(menu)
      trigger.setAttribute("aria-expanded", "true")
      document.addEventListener("pointerdown", outside, true)
      options[Math.max(0, ids.indexOf(now))].focus({ preventScroll: true })
    }
    trigger.addEventListener("click", () => (menu ? close(true) : open()))
    trigger.addEventListener("keydown", event => { if (event.key === "ArrowDown" && !menu) { event.preventDefault(); open() } })
    el.update = () => { value.textContent = list[chosenIn(key, list)] || "Any" }
    return el
  }

  function installedSwitch(page) {
    const el = make("button", "nk-picker-filter")
    el.type = "button"
    el.setAttribute("role", "switch")
    el.append(make("span", "nk-picker-track"), make("span", "", "Installed only"))
    el.addEventListener("click", () => { localStorage.setItem(INSTALLED_KEY, installedOnly() ? "0" : "1"); fill(page) })
    el.update = () => el.setAttribute("aria-checked", String(installedOnly()))
    return el
  }

  let showAll = false
  const ROLES = { started: "Keep playing", installed: "Installed, new to you", wild: "Wild card" }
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

  const LEAVE = 150 // ms, as in the CSS

  // Games of the chosen length, before genre and energy
  const fitting = () => readGames().filter(game => (game.length === chosen() || (chosen() === LONG && game.longToo)) && (!installedOnly() || game.installed))

  // The page is built once and updated after that: a control that was used stays, and keeps the focus
  function build(page) {
    const bar = make("div", "nk-picker-bar")
    const controls = [segmented(page)]
    if (Object.keys(facts).length) controls.push(dropdown(page, "Genre", GENRE_KEY, GENRES, "genre", 2), dropdown(page, "Energy", ENERGY_KEY, ENERGIES, "energy", 1))
    controls.push(installedSwitch(page))
    bar.append(...controls)

    const stage = make("section", "nk-picker-stage")
    const halo = make("div", "nk-picker-halo")
    const sky = make("div", "nk-picker-sky")
    for (let i = 0; i < 5; i++) sky.append(make("i"))
    halo.append(sky)
    const table = make("div", "nk-picker-table")
    const foot = make("div", "nk-picker-foot")
    const line = make("h2", "nk-picker-line")
    const count = make("p", "nk-picker-count")
    count.setAttribute("role", "status")
    const actions = make("div", "nk-picker-actions")
    const next = action("nk-picker-deal", "Deal again", () => fill(page, true))
    const all = action("nk-picker-all", "Show all", () => { showAll = !showAll; fill(page) })
    actions.append(next, all)
    foot.append(line, count, actions)
    stage.append(halo, foot, table)

    // The halo leans away from the pointer
    let frame = 0
    stage.addEventListener("pointermove", event => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const box = stage.getBoundingClientRect()
        sky.style.setProperty("--lean-x", `${((event.clientX - box.left) / box.width - .5) * -36}px`)
        sky.style.setProperty("--lean-y", `${((event.clientY - box.top) / box.height - .5) * -24}px`)
      })
    })
    const list = make("div", "nk-picker-list")
    page.append(bar, stage, list)
    page.view = { controls, line, count, next, all, table, list, hand: "", length: -1 }
    drift()
  }

  // The halo only drifts in the window you look at: games run beside it
  function drift() {
    home?.page.toggleAttribute("data-drift", document.hasFocus() && !document.hidden)
  }

  // New cards come in while the old ones leave, in the same place
  function swap(view, content, of) {
    if (view.hand === of) return
    view.hand = of
    for (const old of view.table.querySelectorAll(":scope > :not(.nk-picker-leaving)")) {
      old.inert = true
      old.classList.add("nk-picker-leaving")
      setTimeout(() => old.remove(), LEAVE)
    }
    view.table.append(content)
  }

  function fill(page, again = false) {
    if (!page.view) build(page)
    const { view } = page
    const length = chosen(), withFacts = !!Object.keys(facts).length
    for (const control of view.controls) control.update()

    const genre = withFacts ? chosenIn(GENRE_KEY, GENRES) : "", energy = withFacts ? chosenIn(ENERGY_KEY, ENERGIES) : ""
    const games = fitting().filter(game => (!genre || game.genre === genre) && (!energy || game.energy === energy))
    if (view.length !== length) {
      view.length = length
      const [start, word] = TIMES[length].line
      view.line.replaceChildren(`${start} `, make("em", "", word))
    }
    view.count.textContent = `${TIMES[length].time} \u00b7 ${games.length} ${games.length === 1 ? "game" : "games"}`
    view.next.disabled = games.length <= HAND
    view.all.disabled = !games.length
    write(view.all.firstChild, showAll ? "Hide the list" : "Show all")
    view.all.setAttribute("aria-expanded", String(showAll))

    if (games.length) {
      const dealt = deal(games, [length, genre, energy, installedOnly()].join(), again)
      const hand = make("div", "nk-picker-hand")
      hand.append(...dealt.map(({ game, role }) => card(game, ROLES[role])))
      light(hand.firstChild)
      swap(view, hand, dealt.map(({ game, role }) => `${game.id} ${role}`).join())
    } else swap(view, make("p", "nk-picker-note", "No games fit here. Try another genre or energy."), "none")

    view.list.textContent = ""
    if (!showAll) return
    for (const [name, group] of [["Keep playing", games.filter(game => game.played >= STARTED)], ["Not started yet", games.filter(game => game.played < STARTED)]]) {
      if (!group.length) continue
      const head = make("h2", "nk-picker-section", name)
      head.append(make("span", "", String(group.length)))
      const grid = make("div", "nk-picker-grid")
      grid.append(...group.sort(byInterest).map(listed))
      view.list.append(head, grid)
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
    page.view = null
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
    // The stage fills what the window leaves
    const fit = () => page.style.setProperty("--view", `${scroll.clientHeight - tabs.offsetHeight - parseFloat(getComputedStyle(scroll).paddingTop) - parseFloat(getComputedStyle(scroll).paddingBottom)}px`)
    new ResizeObserver(fit).observe(scroll)
    fit()
    console.info("[NEVKO] Game Picker: tab added")
    show(false)
  }

  if (!shared) return
  for (const event of ["focus", "blur"]) window.addEventListener(event, drift)
  document.addEventListener("visibilitychange", drift)
  setInterval(() => {
    if (document.hidden || !shared.collectionStore) return
    try {
      if (home?.tabs.isConnected) return refresh()
      const scroll = findHome()
      if (scroll) mount(scroll)
    } catch (error) { console.warn("[NEVKO] Game Picker: the library home is not found", error) }
  }, CHECK_EVERY)
})()
