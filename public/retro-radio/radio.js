(() => {
  const rainKey = "retroRadio.rain";
  const audioPlayer = document.getElementById("audio-player");
  const playButton = document.getElementById("play-button");
  const playIcon = document.getElementById("play-icon");
  const previousButton = document.getElementById("previous-button");
  const nextButton = document.getElementById("next-button");
  const seekControl = document.getElementById("seek-control");
  const volumeControl = document.getElementById("volume-control");
  const shuffleButton = document.getElementById("shuffle-button");
  const heroListen = document.getElementById("hero-listen");
  const heroListenLabel = document.getElementById("hero-listen-label");
  const elapsedTime = document.getElementById("elapsed-time");
  const durationTime = document.getElementById("duration-time");
  const trackTitle = document.getElementById("track-title");
  const trackArtist = document.getElementById("track-artist");
  const playbackState = document.getElementById("playback-state");
  const rainButton = document.getElementById("rain-toggle");
  const feedback = document.getElementById("live-feedback");
  const autoplayPrompt = document.getElementById("autoplay-prompt");
  const streamRetry = document.getElementById("stream-retry");
  const communityChat = document.getElementById("community-chat");
  const queueButton = document.getElementById("queue-button");
  const catalogueDrawer = document.getElementById("catalogue-drawer");
  const queueClose = document.getElementById("queue-close");
  const catalogueSearch = document.getElementById("catalogue-search");
  const catalogueList = document.getElementById("catalogue-list");
  const queue = window.RetroRadioQueue.createRadioQueue();
  const onlineQueue = window.RetroRadioQueue.createRadioQueue();
  const worldSelect = document.getElementById("world-select");
  const libraryResults = document.getElementById("library-results");
  const libraryCategories = document.getElementById("library-categories");
  const librarySearch = document.getElementById("library-search");
  const libraryExpand = document.getElementById("library-expand");
  const historyList = document.getElementById("history-list");
  const favouritesList = document.getElementById("favourites-list");
  document.getElementById("copyright-year").textContent = String(new Date().getFullYear());
  let songs = [];
  let catalogueSignature = null;
  let catalogueStatus = "loading";
  let historyIds = [];
  let favouriteIds = [];
  let shuffleEnabled = true;
  try {
    historyIds = JSON.parse(localStorage.getItem("retroRadio.history") || "[]").filter((id) => typeof id === "string").slice(0, 20);
    favouriteIds = JSON.parse(localStorage.getItem("retroRadio.favourites") || "[]").filter((id) => typeof id === "string");
    shuffleEnabled = localStorage.getItem("retroRadio.shuffle") !== "false";
  } catch { /* Empty local preferences are fine when storage is unavailable. */ }
  let categories = [];
  let selectedCategory = "all";
  let libraryExpanded = false;
  const worlds = ["desi-market", "rainy-evening", "night-drive", "radio-room", "safar", "golden-memories", "city-nights"];
  let currentTrack = null;
  let currentSource = null;
  let activeSource = "local";
  let feedbackTimer;
  let initialPlaybackAttempted = false;
  let autoplayBlocked = false;
  const previousSongKey = "retroRadio.previousVisitSong";
  let loadingTimer = null;
  let playbackRevision = 0;

  function showAutoplayPrompt() {
    if (!autoplayPrompt) return;
    autoplayPrompt.hidden = false;
    autoplayPrompt.setAttribute("aria-label", "Tap to start listening");
    playbackState.textContent = "Tap to listen";
  }

  function hideAutoplayPrompt() {
    if (!autoplayPrompt) return;
    autoplayPrompt.hidden = true;
  }

  function announce(message) {
    feedback.textContent = message;
    window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(() => { feedback.textContent = ""; }, 4000);
  }

  function setRainMode(enabled, persist) {
    rainButton.setAttribute("aria-pressed", String(enabled));
    document.body.classList.toggle("rain-on", enabled);
    if (!persist) return;
    try {
      window.sessionStorage.setItem(rainKey, String(enabled));
    } catch (error) {
      announce("Rain Mode preference could not be saved.");
    }
  }

  let savedRain = false;
  try {
    savedRain = window.sessionStorage.getItem(rainKey) === "true";
  } catch (error) {
    announce("Theme preferences are unavailable.");
  }
  setRainMode(savedRain, false);
  rainButton.addEventListener("click", () => {
    setRainMode(rainButton.getAttribute("aria-pressed") !== "true", true);
  });

  function setWorld(id, persist = true) {
    const world = worlds.includes(id) ? id : worlds[0];
    const apply = () => {
      document.body.dataset.world = world;
      if (worldSelect) worldSelect.value = world;
    };
    if (persist && document.startViewTransition) {
      try { document.startViewTransition(apply); } catch { apply(); }
    } else apply();
    if (persist) { try { window.localStorage.setItem("retroRadio.world", world); } catch {} }
  }
  let savedWorld = "desi-market";
  try { savedWorld = window.localStorage.getItem("retroRadio.world") || savedWorld; } catch {}
  worldSelect?.addEventListener("change", () => setWorld(worldSelect.value));
  setWorld(savedWorld, false);

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function openCatalogue() {
    if (!catalogueDrawer) return;
    catalogueDrawer.classList.add("is-open");
    catalogueDrawer.setAttribute("aria-hidden", "false");
    if (queueButton) queueButton.setAttribute("aria-expanded", "true");
    renderCatalogue(catalogueSearch?.value || "");
    queueClose?.focus();
  }

  function closeCatalogue() {
    if (!catalogueDrawer) return;
    catalogueDrawer.classList.remove("is-open");
    catalogueDrawer.setAttribute("aria-hidden", "true");
    if (queueButton) queueButton.setAttribute("aria-expanded", "false");
    (queueReturnFocus?.isConnected ? queueReturnFocus : queueButton)?.focus();
  }

  let queueReturnFocus = null;

  function renderCatalogue(filter) {
    if (!catalogueList || typeof catalogueList.replaceChildren !== "function") return;
    const query = String(filter || "").trim().toLocaleLowerCase();
    const snapshot = currentQueue().getSnapshot();
    const matches = snapshot.tracks.filter((track) => {
      if (!query) return true;
      return `${track.title || ""} ${track.artist || ""} ${track.filename || ""}`
        .toLocaleLowerCase()
        .includes(query);
    });
    catalogueList.replaceChildren();
    if (!matches.length) {
      const empty = document.createElement("div");
      empty.className = "catalogue-empty";
      empty.textContent = "No matching songs";
      catalogueList.appendChild(empty);
      return;
    }
    for (const track of matches) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "catalogue-item";
      if (snapshot.current?.id === track.id) item.classList.add("is-current");
      item.title = `${track.title} — ${track.artist || "Retro Radio Collection"}`;
      item.setAttribute("aria-label", `${snapshot.current?.id === track.id ? "Now playing: " : "Play "}${track.title} by ${track.artist || "Retro Radio Collection"}`);
      item.innerHTML = `
        <span class="catalogue-item-art" aria-hidden="true">RR</span>
        <span class="catalogue-item-copy">
          <strong>${escapeHtml(track.title)}</strong>
          <span>${escapeHtml(track.artist || "Retro Radio Collection")}</span>
        </span>
        <span class="catalogue-item-play" aria-hidden="true">${snapshot.current?.id === track.id ? "II" : "Play"}</span>
      `;
      item.addEventListener("click", () => {
        const selected = currentQueue().select(track.id);
        if (selected) { setCurrentTrack(selected, false); requestPlayback(true); }
        closeCatalogue();
      });
      catalogueList.appendChild(item);
    }
  }

  function renderCategoryFilters() {
    if (!libraryCategories || typeof libraryCategories.replaceChildren !== "function") return;
    const available = categories.filter((category) => songs.some((song) => song.categories?.includes(category.slug)));
    libraryCategories.replaceChildren();
    for (const category of [{ slug: "all", name: "All songs" }, ...available]) {
      const button = document.createElement("button"); button.type = "button"; button.className = "category-chip";
      button.textContent = category.name; button.setAttribute("aria-pressed", String(selectedCategory === category.slug));
      button.addEventListener("click", () => { selectedCategory = category.slug; renderCategoryFilters(); renderLibrary(selectedCategory); });
      libraryCategories.appendChild(button);
    }
  }
  function renderLibrary(categorySlug = selectedCategory) {
    if (!libraryResults || typeof libraryResults.replaceChildren !== "function") return;
    const query = String(librarySearch?.value || "").trim().toLocaleLowerCase();
    const matches = songs.filter((song) => (categorySlug === "all" || song.categories?.includes(categorySlug)) && (!query || `${song.title} ${song.artist} ${song.filename}`.toLocaleLowerCase().includes(query)));
    const canExpand = matches.length > 6 && !query && categorySlug === "all";
    if (libraryExpand) {
      libraryExpand.hidden = !canExpand;
      libraryExpand.textContent = libraryExpanded ? "Show fewer tracks" : `Show all ${matches.length} local tracks`;
      libraryExpand.setAttribute("aria-expanded", String(libraryExpanded));
    }
    libraryResults.replaceChildren();
    if (!matches.length) { const p = document.createElement("p"); p.className = "subtle"; p.textContent = query ? "No songs match that search." : catalogueStatus === "loading" ? "Loading the local music collection…" : catalogueStatus === "offline" ? "The music collection is temporarily unavailable." : "No playable tracks in this category yet."; libraryResults.appendChild(p); return; }
    for (const song of canExpand && !libraryExpanded ? matches.slice(0, 6) : matches) {
      const row = document.createElement("article"); row.className = "library-row";
      const isCurrent = currentTrack?.id === song.id;
      const isPlaying = isCurrent && document.body.classList.contains("is-playing");
      if (isCurrent) row.classList.add("is-current");
      if (isPlaying) row.classList.add("is-playing");
      const select = document.createElement("button"); select.type = "button"; select.className = "library-song-select";
      select.setAttribute("aria-label", `${isPlaying ? "Now playing" : isCurrent ? "Selected" : "Play"} ${song.title} by ${song.artist || "Retro Radio Collection"}`);
      if (isCurrent) select.setAttribute("aria-current", "true");
      select.innerHTML = `<span class="library-song-copy"><span class="source-label">Local library</span><strong>${escapeHtml(song.title)}</strong><small>${escapeHtml(song.artist || "Retro Radio Collection")}</small></span><span class="library-play" aria-hidden="true"><span class="track-equalizer"><i></i><i></i><i></i></span>${isPlaying ? "Playing" : isCurrent ? "Selected" : "Play"}</span>`;
      select.addEventListener("click", () => { queue.select(song.id); setCurrentTrack(song, false); requestPlayback(true); });
      const favourite = document.createElement("button"); favourite.type = "button"; favourite.className = "library-favourite";
      const isFavourite = favouriteIds.includes(song.id);
      favourite.setAttribute("aria-label", `${isFavourite ? "Remove" : "Add"} ${song.title} ${isFavourite ? "from" : "to"} favourites`);
      favourite.setAttribute("aria-pressed", String(isFavourite)); favourite.textContent = isFavourite ? "♥" : "♡";
      favourite.addEventListener("click", () => { favouriteIds = favouriteIds.includes(song.id) ? favouriteIds.filter((id) => id !== song.id) : [...favouriteIds, song.id]; try { window.localStorage.setItem("retroRadio.favourites", JSON.stringify(favouriteIds)); } catch {} renderLibrary(categorySlug); renderPersonalLists(); });
      row.append(select, favourite); libraryResults.appendChild(row);
    }
  }
  librarySearch?.addEventListener("input", () => renderLibrary(selectedCategory));
  libraryExpand?.addEventListener("click", () => { libraryExpanded = !libraryExpanded; renderLibrary(selectedCategory); });
  function renderPersonalLists() {
    if (!historyList || !favouritesList || typeof historyList.replaceChildren !== "function" || typeof favouritesList.replaceChildren !== "function") return;
    const renderRows = (target, ids, empty) => { target.replaceChildren(); const tracks = ids.map((id) => songs.find((song) => song.id === id)).filter(Boolean); if (!tracks.length) { const p = document.createElement("p"); p.className = "subtle"; p.textContent = empty; target.append(p); return; } for (const song of tracks) { const row = document.createElement("button"); row.type = "button"; row.className = "personal-song"; row.innerHTML = `<strong>${escapeHtml(song.title)}</strong><small>${escapeHtml(song.artist || "Retro Radio Collection")}</small>`; row.addEventListener("click", () => { queue.select(song.id); setCurrentTrack(song, false); requestPlayback(true); }); target.append(row); } };
    renderRows(historyList, historyIds, "Your recent tracks will appear here."); renderRows(favouritesList, favouriteIds, "Tap the heart beside a song to save it.");
  }

  function getSource(track) {
    if (track?.provider === "jamendo") return window.RetroRadioJamendo?.getStreamSource(track) || null;
    return window.RetroRadioAudioSource.getAuthorizedAudioSource(track, window.location.origin);
  }

  function currentQueue() { return activeSource === "jamendo" ? onlineQueue : queue; }

  function updateProgress() {
    const duration = audioPlayer.duration;
    const position = audioPlayer.currentTime;
    elapsedTime.textContent = formatTime(position);
    durationTime.textContent = formatTime(duration);
    if (Number.isFinite(duration) && duration > 0) {
      seekControl.value = String(Math.min(100, (position / duration) * 100));
    }
    seekControl.disabled = !currentSource || !Number.isFinite(duration) || duration <= 0;
  }

  function updateTransport() {
    const snapshot = currentQueue().getSnapshot();
    const hasTrack = Boolean(currentTrack && currentSource && audioPlayer.getAttribute("src"));
    playButton.disabled = !hasTrack;
    previousButton.disabled = !hasTrack || !snapshot.canPrevious;
    nextButton.disabled = !hasTrack || snapshot.tracks.length < 2 || !snapshot.canNext;
    playButton.setAttribute("aria-label", audioPlayer.paused ? "Play" : "Pause");
    playIcon.innerHTML = audioPlayer.paused
      ? '<path d="M8 5l11 7-11 7Z"/>'
      : '<path d="M7 5h4v14H7Zm7 0h4v14h-4Z"/>';
    if (shuffleButton) {
      shuffleButton.setAttribute("aria-pressed", String(snapshot.shuffle));
      shuffleButton.setAttribute("aria-label", snapshot.shuffle ? "Shuffle on" : "Shuffle off");
      shuffleButton.title = snapshot.shuffle ? "Shuffle is on" : "Shuffle is off";
    }
  }

  function readPreviousSongId() {
    try {
      return window.localStorage.getItem(previousSongKey) ||
        window.sessionStorage.getItem(previousSongKey);
    } catch (error) {
      return null;
    }
  }

  function rememberSongId(id) {
    try {
      window.localStorage.setItem(previousSongKey, id);
      window.sessionStorage.setItem(previousSongKey, id);
    } catch (error) {
      announce("This visit preference could not be saved.");
    }
  }

  function chooseRandomTrack() {
    if (!songs.length) return null;
    const previousId = readPreviousSongId();
    const alternatives = songs.filter((song) => song.id !== previousId);
    const pool = alternatives.length ? alternatives : songs;
    const index = Math.floor(Math.random() * pool.length);
    return pool[index];
  }

  function showUnavailable(track, message) {
    hideAutoplayPrompt();
    audioPlayer.pause();
    audioPlayer.removeAttribute("src");
    audioPlayer.load();
    currentTrack = track || null;
    currentSource = null;
    document.body.classList.remove("is-playing");
    trackTitle.textContent = track?.title || "Retro Radio";
    trackArtist.textContent = track?.artist || "Choose a song from the collection";
    playbackState.textContent = "Unavailable";
    playIcon.innerHTML = '<path d="M8 5l11 7-11 7Z"/>';
    seekControl.value = "0";
    elapsedTime.textContent = "0:00";
    durationTime.textContent = "0:00";
    updateProgress();
    updateTransport();
    announce(message);
  }

  function setCurrentTrack(track, autoplay) {
    const source = getSource(track);
    if (!source) {
      showUnavailable(track, "This file could not be authorized for playback.");
      return;
    }
    playbackRevision += 1;
    audioPlayer.pause();
    activeSource = track?.provider === "jamendo" ? "jamendo" : "local";
    currentTrack = track;
    currentSource = source;
    trackTitle.title = `${track.title} — ${track.artist || "Retro Radio Collection"}`;
    trackTitle.textContent = track.title;
    trackArtist.textContent = track.artist || "Retro Radio Collection";
    playbackState.textContent = activeSource === "jamendo" ? "Ready · Jamendo" : "Ready";
    const credit = document.getElementById("online-player-credit");
    if (credit) {
      credit.hidden = activeSource !== "jamendo";
      if (activeSource === "jamendo") { credit.href = track.trackUrl; credit.textContent = "Jamendo track ↗"; }
    }
    seekControl.value = "0";
    elapsedTime.textContent = "0:00";
    durationTime.textContent = "0:00";
    audioPlayer.src = source.url;
    audioPlayer.load();
    if (streamRetry) streamRetry.hidden = true;
    updateTransport();
    renderLibrary();
    syncOnlineCards();
    if (autoplay) requestPlayback(false);
  }

  function requestPlayback(fromUserGesture = false) {
    if (!currentSource || !audioPlayer.getAttribute("src")) {
      showUnavailable(currentTrack, "Choose a playable track.");
      return;
    }
    const revision = playbackRevision;
    if (audioPlayer.error) audioPlayer.load();
    playbackState.textContent = "Loading";
    window.clearTimeout(loadingTimer);
    loadingTimer = window.setTimeout(() => {
      if (!audioPlayer.ended && currentSource && revision === playbackRevision &&
          ["Loading", "Buffering"].includes(playbackState.textContent)) {
        playbackState.textContent = activeSource === "jamendo" ? "Stream is taking longer" : "Ready";
        if (streamRetry && activeSource === "jamendo") streamRetry.hidden = false;
      }
    }, 8000);
    try {
      const playRequest = audioPlayer.play();
      if (playRequest && typeof playRequest.catch === "function") {
        playRequest.catch((error) => {
          if (revision !== playbackRevision) return;
          console.error("Retro Radio playback failed", { name: error?.name || "unknown" });
          playIcon.innerHTML = '<path d="M8 5l11 7-11 7Z"/>';
          document.body.classList.remove("is-playing");
          if (error?.name === "NotAllowedError") {
            autoplayBlocked = true;
            playbackState.textContent = "Tap to listen";
            showAutoplayPrompt();
          } else {
            playbackState.textContent = "Could not play";
            hideAutoplayPrompt();
            announce("This audio file could not be played.");
          }
          updateTransport();
        });
      }
    } catch (error) {
      console.error("Retro Radio playback failed", { name: error?.name || "unknown" });
      playbackState.textContent = "Could not play";
      document.body.classList.remove("is-playing");
      announce("This audio file could not be played.");
      updateTransport();
    }
  }

  playButton.addEventListener("click", () => {
    if (!currentSource) {
      announce("Choose a song from the collection.");
    } else if (audioPlayer.paused) {
      requestPlayback(true);
    } else {
      audioPlayer.pause();
    }
  });
  shuffleButton?.addEventListener("click", () => {
    shuffleEnabled = !shuffleEnabled;
    queue.setShuffle(shuffleEnabled);
    onlineQueue.setShuffle(shuffleEnabled);
    try { window.localStorage.setItem("retroRadio.shuffle", String(shuffleEnabled)); } catch {}
    updateTransport();
    announce(shuffleEnabled ? "Shuffle is on." : "Shuffle is off.");
  });
  heroListen?.addEventListener("click", () => {
    if (!currentSource) { announce("The music collection is still loading."); return; }
    if (!audioPlayer.paused) { audioPlayer.pause(); return; }
    requestPlayback(true);
  });

  autoplayPrompt?.addEventListener("click", () => {
    hideAutoplayPrompt();
    requestPlayback(true);
  });

  function navigate(direction) {
    const selectedQueue = currentQueue();
    const track = direction === "next" ? selectedQueue.next() : selectedQueue.previous();
    if (!track) return;
    setCurrentTrack(track, false);
    requestPlayback(true);
  }

  previousButton.addEventListener("click", () => navigate("previous"));
  nextButton.addEventListener("click", () => navigate("next"));

  seekControl.addEventListener("input", () => {
    if (!currentSource || !Number.isFinite(audioPlayer.duration) || audioPlayer.duration <= 0) return;
    audioPlayer.currentTime = (Number(seekControl.value) / 100) * audioPlayer.duration;
    updateProgress();
  });

  volumeControl.addEventListener("input", () => {
    audioPlayer.volume = Number(volumeControl.value) / 100;
  });

  queueButton?.addEventListener("click", (event) => { queueReturnFocus = event.currentTarget; openCatalogue(); });
  queueClose?.addEventListener("click", closeCatalogue);
  catalogueSearch?.addEventListener("input", () => renderCatalogue(catalogueSearch.value));
  document.addEventListener("keydown", (event) => {
    if (communityChat?.classList.contains?.("is-open")) return;
    const activeDialog = catalogueDrawer?.classList.contains?.("is-open") ? catalogueDrawer : null;
    if (!activeDialog) return;
    if (event.key === "Escape") { closeCatalogue(); return; }
    if (event.key !== "Tab" || typeof activeDialog.querySelectorAll !== "function") return;
    const focusable = [...activeDialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')].filter((element) => element.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0]; const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  audioPlayer.addEventListener("loadstart", () => {
    if (currentSource) playbackState.textContent = "Loading";
  });
  audioPlayer.addEventListener("loadedmetadata", () => {
    updateProgress();
    window.clearTimeout(loadingTimer);
    if (audioPlayer.paused) playbackState.textContent = "Ready";
  });
  audioPlayer.addEventListener("timeupdate", updateProgress);
  audioPlayer.addEventListener("durationchange", updateProgress);
  audioPlayer.addEventListener("waiting", () => {
    if (!currentSource) return;
    playbackState.textContent = "Buffering";
    if (activeSource === "jamendo") {
      window.clearTimeout(loadingTimer);
      const revision = playbackRevision;
      loadingTimer = window.setTimeout(() => {
        if (revision === playbackRevision && playbackState.textContent === "Buffering") {
          playbackState.textContent = "Stream is taking longer";
          if (streamRetry) streamRetry.hidden = false;
        }
      }, 8000);
    }
  });
  audioPlayer.addEventListener("playing", () => {
    if (!currentSource) return;
    if (activeSource === "local") {
      historyIds = [currentTrack.id, ...historyIds.filter((id) => id !== currentTrack.id)].slice(0, 20);
      rememberSongId(currentTrack.id);
      try { window.localStorage.setItem("retroRadio.history", JSON.stringify(historyIds)); } catch {}
    }
    renderPersonalLists();
    window.clearTimeout(loadingTimer);
    if (streamRetry) streamRetry.hidden = true;
    autoplayBlocked = false;
    playbackState.textContent = activeSource === "jamendo" ? "Now playing · Jamendo" : "Now playing";
    if (heroListenLabel) heroListenLabel.textContent = "Pause Listening";
    document.body.classList.add("is-playing");
    renderLibrary();
    syncOnlineCards();
    hideAutoplayPrompt();
    playIcon.innerHTML = '<path d="M7 5h4v14H7Zm7 0h4v14h-4Z"/>';
    updateTransport();
  });
  audioPlayer.addEventListener("pause", () => {
    if (!currentSource || audioPlayer.ended) return;
    playbackState.textContent = "Paused";
    if (heroListenLabel) heroListenLabel.textContent = "Resume Listening";
    document.body.classList.remove("is-playing");
    renderLibrary();
    syncOnlineCards();
    playIcon.innerHTML = '<path d="M8 5l11 7-11 7Z"/>';
    updateTransport();
  });
  audioPlayer.addEventListener("ended", () => {
    document.body.classList.remove("is-playing");
    const track = currentQueue().next({ automatic: true });
    if (track) {
      setCurrentTrack(track, !autoplayBlocked);
      if (autoplayBlocked) showAutoplayPrompt();
    }
  });
  audioPlayer.addEventListener("error", () => {
    if (!currentTrack) return;
    window.clearTimeout(loadingTimer);
    console.error("Retro Radio audio source failed", { code: audioPlayer.error?.code || "unknown" });
    playbackState.textContent = "Could not play";
    if (streamRetry && activeSource === "jamendo") streamRetry.hidden = false;
    document.body.classList.remove("is-playing");
    announce(activeSource === "jamendo" ? "This Jamendo stream is unavailable. Try another track." : "The browser could not load this audio file.");
    updateTransport();
    syncOnlineCards();
  });

  streamRetry?.addEventListener("click", () => {
    if (!currentTrack || activeSource !== "jamendo") return;
    setCurrentTrack(currentTrack, false);
    requestPlayback(true);
  });

  const onlineForm = document.getElementById("jamendo-search-form");
  const onlineSearch = document.getElementById("jamendo-search");
  const onlineResults = document.getElementById("jamendo-results");
  const onlineCategory = document.getElementById("jamendo-category");
  const onlineStatus = document.getElementById("jamendo-status");
  const onlineFavouritesList = document.getElementById("online-favourites");
  let onlineFavourites = [];
  try {
    const saved = JSON.parse(window.localStorage.getItem("retroRadio.onlineFavourites") || "[]");
    if (Array.isArray(saved)) onlineFavourites = saved.filter(track =>
      track?.provider === "jamendo" && getSource(track) && typeof track.title === "string" && typeof track.artist === "string" &&
      typeof track.trackUrl === "string" && typeof track.licenseUrl === "string"
    ).slice(0, 100);
  } catch {}
  let searchRevision = 0;
  let onlineQuery = "";
  let onlineCategoryValue = "recent";
  let onlineSignature = "";
  function syncOnlineCards() {
    for (const row of document.querySelectorAll?.(".online-track") || []) {
      const id = row.getAttribute("data-track-id");
      const selected = activeSource === "jamendo" && currentTrack?.id === id;
      const playing = selected && !audioPlayer.paused && document.body.classList.contains("is-playing");
      row.classList.toggle("is-current", selected);
      row.classList.toggle("is-playing", playing);
      const button = row.querySelector(".online-play");
      if (button) {
        button.textContent = playing ? "Pause" : selected ? "Resume" : "Play";
        button.setAttribute("aria-label", `${playing ? "Pause" : selected ? "Resume" : "Play"} ${row.getAttribute("data-track-title")}`);
      }
    }
  }
  function renderOnlineFavourites() {
    if (!onlineFavouritesList?.replaceChildren) return;
    onlineFavouritesList.replaceChildren();
    for (const track of onlineFavourites) {
      const row = document.createElement("div"); row.className = "online-saved-row";
      const button = document.createElement("button");
      button.type = "button"; button.className = "personal-song";
      const title = document.createElement("strong"); title.textContent = track.title;
      const detail = document.createElement("small"); detail.textContent = `${track.artist} · Jamendo`;
      button.append(title, detail);
      button.addEventListener("click", () => {
        onlineQueue.setTracks(onlineFavourites, { currentId: track.id, shuffle: shuffleEnabled });
        setCurrentTrack(track, false); requestPlayback(true);
      });
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "online-saved-remove";
      remove.textContent = "Remove"; remove.setAttribute("aria-label", `Remove ${track.title} from favourites`);
      remove.addEventListener("click", () => toggleOnlineFavourite(track, remove));
      row.append(button, remove); onlineFavouritesList.append(row);
    }
  }
  function toggleOnlineFavourite(track, button) {
    const saved = onlineFavourites.some(item => item.id === track.id);
    onlineFavourites = saved ? onlineFavourites.filter(item => item.id !== track.id) : [track, ...onlineFavourites].slice(0, 100);
    try { window.localStorage.setItem("retroRadio.onlineFavourites", JSON.stringify(onlineFavourites)); } catch {}
    button.textContent = saved ? "♡" : "♥";
    button.setAttribute("aria-pressed", String(!saved));
    button.setAttribute("aria-label", `${saved ? "Add" : "Remove"} ${track.title} ${saved ? "to" : "from"} favourites`);
    for (const row of document.querySelectorAll?.(".online-track") || []) {
      if (row.getAttribute("data-track-id") !== track.id) continue;
      const heart = row.querySelector(".online-favourite");
      if (!heart || heart === button) continue;
      heart.textContent = saved ? "♡" : "♥";
      heart.setAttribute("aria-pressed", String(!saved));
      heart.setAttribute("aria-label", `${saved ? "Add" : "Remove"} ${track.title} ${saved ? "to" : "from"} favourites`);
    }
    renderOnlineFavourites();
  }
  function renderOnlineMessage(message, retry = false) {
    if (!document.createElement || !onlineResults?.replaceChildren) { onlineResults.textContent = message; return; }
    onlineResults.replaceChildren();
    const state = document.createElement("div"); state.className = "collection-empty";
    const text = document.createElement("p"); text.textContent = message; state.append(text);
    if (retry) {
      const button = document.createElement("button"); button.type = "button"; button.textContent = "Try again";
      button.addEventListener("click", () => void loadOnlineMusic()); state.append(button);
    }
    onlineResults.append(state);
  }
  function showOnlineLoading(message) {
    onlineResults.classList?.add?.("is-loading");
    if (!document.createElement || !onlineResults.replaceChildren) { onlineResults.textContent = message; return; }
    onlineResults.replaceChildren();
    const label = document.createElement("p"); label.className = "sr-only"; label.textContent = message; onlineResults.append(label);
    for (let index = 0; index < 4; index++) {
      const skeleton = document.createElement("div"); skeleton.className = "collection-skeleton";
      skeleton.setAttribute("aria-hidden", "true"); onlineResults.append(skeleton);
    }
  }
  function renderOnlineResults(tracks) {
    onlineResults.replaceChildren();
    if (!tracks.length) { renderOnlineMessage("No licensed tracks found here. Try another collection or search."); return; }
    for (const track of tracks) {
      const row = document.createElement("article"); row.className = "online-track";
      row.setAttribute("data-track-id", track.id); row.setAttribute("data-track-title", track.title);
      const copy = document.createElement("div"); copy.className = "online-track-copy";
      const source = document.createElement("span"); source.className = "source-label"; source.textContent = "Online · Jamendo";
      const title = document.createElement("strong"); title.textContent = track.title;
      const detail = document.createElement("small"); detail.textContent = `${track.artist} · ${formatTime(track.duration)} · Jamendo`;
      const links = document.createElement("div"); links.className = "online-track-links";
      const page = document.createElement("a"); page.href = track.trackUrl; page.target = "_blank"; page.rel = "noopener noreferrer"; page.textContent = "Jamendo track ↗";
      const license = document.createElement("a"); license.href = track.licenseUrl; license.target = "_blank"; license.rel = "noopener noreferrer";
      const licenseParts = new URL(track.licenseUrl).pathname.split("/");
      license.textContent = `CC ${String(licenseParts[2] || "").toUpperCase()} ${licenseParts[3] || ""} ↗`;
      links.append(page, license); copy.append(source, title, detail, links);
      const play = document.createElement("button"); play.type = "button"; play.className = "online-play"; play.textContent = "Play"; play.setAttribute("aria-label", `Play ${track.title} by ${track.artist}`);
      play.addEventListener("click", () => {
        if (activeSource === "jamendo" && currentTrack?.id === track.id) {
          if (audioPlayer.paused) requestPlayback(true); else audioPlayer.pause();
          return;
        }
        onlineQueue.setTracks(tracks, { currentId: track.id, shuffle: shuffleEnabled });
        setCurrentTrack(track, false); requestPlayback(true);
      });
      const favourite = document.createElement("button"); favourite.type = "button"; favourite.className = "online-favourite";
      const saved = onlineFavourites.some(item => item.id === track.id);
      favourite.textContent = saved ? "♥" : "♡"; favourite.setAttribute("aria-pressed", String(saved));
      favourite.setAttribute("aria-label", `${saved ? "Remove" : "Add"} ${track.title} ${saved ? "from" : "to"} favourites`);
      favourite.addEventListener("click", () => toggleOnlineFavourite(track, favourite));
      row.append(copy, play, favourite); onlineResults.append(row);
    }
    syncOnlineCards();
  }
  async function loadOnlineMusic({ refresh = false } = {}) {
    if (!onlineResults) return;
    const revision = ++searchRevision;
    const endpoint = onlineQuery
      ? `/api/retro-radio/jamendo/search?q=${encodeURIComponent(onlineQuery)}`
      : onlineCategoryValue === "ambient" ? "/api/retro-radio/jamendo/search?q=ambient"
      : `/api/retro-radio/jamendo/discover?category=${encodeURIComponent(onlineCategoryValue)}`;
    if (onlineStatus) onlineStatus.textContent = "";
    if (!refresh || !onlineSignature) {
      showOnlineLoading(onlineQuery ? "Searching Jamendo…" : "Loading online music…");
    }
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const result = await response.json();
      if (revision !== searchRevision) return;
      if (!response.ok || !result.success) throw new Error(result.message || "Jamendo search is unavailable.");
      const tracks = (Array.isArray(result.tracks) ? result.tracks : []).filter((track) => Boolean(getSource(track)));
      const signature = JSON.stringify(tracks);
      if (!refresh || signature !== onlineSignature) renderOnlineResults(tracks);
      onlineSignature = signature;
    } catch (error) {
      if (revision === searchRevision && (!refresh || !onlineSignature)) {
        renderOnlineMessage(error.message || "Online music is unavailable. Try again later.", true);
      } else if (revision === searchRevision && onlineStatus) {
        onlineStatus.textContent = "Refresh unavailable. Showing the previous results.";
      }
    } finally { if (revision === searchRevision) onlineResults.classList?.remove?.("is-loading"); }
  }
  onlineForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = onlineSearch.value.trim();
    if (query && (query.length < 2 || query.length > 100)) return;
    onlineQuery = query;
    onlineSignature = "";
    syncCollectionButtons();
    void loadOnlineMusic();
  });
  onlineCategory?.addEventListener("change", () => {
    onlineCategoryValue = onlineCategory.value;
    onlineQuery = "";
    onlineSearch.value = "";
    onlineSignature = "";
    syncCollectionButtons();
    void loadOnlineMusic();
  });
  function syncCollectionButtons() {
    for (const button of document.querySelectorAll?.("[data-collection]") || []) {
      button.setAttribute("aria-pressed", String(!onlineQuery && button.dataset.collection === onlineCategoryValue));
    }
  }
  for (const button of document.querySelectorAll?.("[data-collection]") || []) {
    button.addEventListener("click", () => {
      if (!onlineCategory) return;
      onlineCategory.value = button.dataset.collection;
      onlineCategory.dispatchEvent(new Event("change"));
    });
  }
  onlineSearch?.addEventListener("input", () => {
    if (!onlineSearch.value.trim() && onlineQuery) {
      onlineQuery = "";
      onlineSignature = "";
      syncCollectionButtons();
      void loadOnlineMusic();
    }
  });
  if (onlineForm) {
    renderOnlineFavourites();
    void loadOnlineMusic();
    const onlineTimer = window.setInterval(() => {
      if (!document.hidden && !onlineQuery) void loadOnlineMusic({ refresh: true });
    }, 15 * 60 * 1000);
    window.addEventListener("beforeunload", () => window.clearInterval(onlineTimer));
  }

  async function loadCatalogue() {
    try {
      const response = await fetch("/api/retro-radio/catalog", { cache: "no-store" });
      if (!response.ok) throw new Error(`catalog_http_${response.status}`);
      const result = await response.json();
      if (result?.success !== true || !Array.isArray(result.songs)) {
        throw new Error("catalog_response_invalid");
      }
      catalogueStatus = "ready";
      const selectedId = currentTrack?.id || null;
      categories = Array.isArray(result.categories) ? result.categories : [];
      const nextSongs = result.songs.filter((song) =>
        song.folderSource === true &&
        typeof song.id === "string" &&
        Boolean(getSource(song))
      );
      const nextSignature = JSON.stringify([
        categories.map((category) => [category.slug, category.name]),
        nextSongs.map((song) => [song.id, song.title, song.artist, song.categories, getSource(song)?.url])
      ]);
      const catalogueChanged = nextSignature !== catalogueSignature;
      songs = nextSongs;
      const musicCount = document.getElementById("music-count");
      if (musicCount) musicCount.textContent = String(songs.length);
      if (catalogueChanged) {
        catalogueSignature = nextSignature;
        const firstTrack = !initialPlaybackAttempted && songs.length ? chooseRandomTrack()?.id : null;
        const preferredTrackId = selectedId && songs.some((song) => song.id === selectedId) ? selectedId : firstTrack;
        queue.setTracks(songs, { currentId: preferredTrackId, shuffle: shuffleEnabled });
        if (!categories.some((category) => category.slug === selectedCategory)) selectedCategory = "all";
        renderCategoryFilters();
        renderPersonalLists();
        renderLibrary();
        if (selectedId && songs.some((song) => song.id === selectedId)) queue.select(selectedId);
      }
      if (selectedId && songs.some((song) => song.id === selectedId)) {
        const selected = songs.find((song) => song.id === selectedId);
        if (selected && currentTrack?.id === selectedId) currentTrack = selected;
      }
      if (!initialPlaybackAttempted && !currentTrack && songs.length > 0) {
        initialPlaybackAttempted = true;
        const randomTrack = queue.getSnapshot().current || chooseRandomTrack();
        if (randomTrack) setCurrentTrack(randomTrack, false);
      }
      updateTransport();
      renderCatalogue(catalogueSearch?.value || "");
    } catch (error) {
      console.error("Retro Radio catalogue failed", { message: error?.message || "unknown" });
      if (!songs.length) {
        catalogueStatus = "offline";
        showUnavailable(null, "The music collection could not be loaded.");
        renderCategoryFilters(); renderLibrary(); renderPersonalLists();
      } else announce("The catalogue could not refresh; your current queue is still available.");
    }
  }

  audioPlayer.volume = Number(volumeControl.value) / 100;
  loadCatalogue();
  const catalogueTimer = window.setInterval(loadCatalogue, "EventSource" in window ? 120000 : 30000);
  window.addEventListener("beforeunload", () => window.clearInterval(catalogueTimer));
  if ("EventSource" in window) {
    const events = new EventSource("/api/retro-radio/library/events");
    events.onmessage = () => { void loadCatalogue(); };
    events.onerror = () => { /* Native EventSource reconnects; the slow poll remains as a safety net. */ };
  }
})();
