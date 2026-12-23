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
  const communityChat = document.getElementById("community-chat");
  const queueButton = document.getElementById("queue-button");
  const catalogueDrawer = document.getElementById("catalogue-drawer");
  const queueClose = document.getElementById("queue-close");
  const catalogueSearch = document.getElementById("catalogue-search");
  const catalogueList = document.getElementById("catalogue-list");
  const queue = window.RetroRadioQueue.createRadioQueue();
  const worldSelect = document.getElementById("world-select");
  const libraryResults = document.getElementById("library-results");
  const libraryCategories = document.getElementById("library-categories");
  const librarySearch = document.getElementById("library-search");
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
  const worlds = ["desi-market", "rainy-evening", "night-drive", "radio-room", "safar", "golden-memories", "city-nights"];
  let currentTrack = null;
  let currentSource = null;
  let feedbackTimer;
  let initialPlaybackAttempted = false;
  let autoplayBlocked = false;
  const previousSongKey = "retroRadio.previousVisitSong";
  let loadingTimer = null;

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
    const snapshot = queue.getSnapshot();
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
        const selected = queue.select(track.id);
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
    libraryResults.replaceChildren();
    if (!matches.length) { const p = document.createElement("p"); p.className = "subtle"; p.textContent = query ? "No songs match that search." : catalogueStatus === "loading" ? "Loading the local music collection…" : catalogueStatus === "offline" ? "The music collection is temporarily unavailable." : "No playable tracks in this category yet."; libraryResults.appendChild(p); return; }
    for (const song of matches) {
      const row = document.createElement("article"); row.className = "library-row";
      const isCurrent = currentTrack?.id === song.id;
      const isPlaying = isCurrent && document.body.classList.contains("is-playing");
      if (isCurrent) row.classList.add("is-current");
      if (isPlaying) row.classList.add("is-playing");
      const select = document.createElement("button"); select.type = "button"; select.className = "library-song-select";
      select.setAttribute("aria-label", `${isPlaying ? "Now playing" : isCurrent ? "Selected" : "Play"} ${song.title} by ${song.artist || "Retro Radio Collection"}`);
      if (isCurrent) select.setAttribute("aria-current", "true");
      select.innerHTML = `<span class="library-song-copy"><strong>${escapeHtml(song.title)}</strong><small>${escapeHtml(song.artist || "Retro Radio Collection")}</small></span><span class="library-play" aria-hidden="true"><span class="track-equalizer"><i></i><i></i><i></i></span>${isPlaying ? "Playing" : isCurrent ? "Selected" : "Play"}</span>`;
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
  function renderPersonalLists() {
    if (!historyList || !favouritesList || typeof historyList.replaceChildren !== "function" || typeof favouritesList.replaceChildren !== "function") return;
    const renderRows = (target, ids, empty) => { target.replaceChildren(); const tracks = ids.map((id) => songs.find((song) => song.id === id)).filter(Boolean); if (!tracks.length) { const p = document.createElement("p"); p.className = "subtle"; p.textContent = empty; target.append(p); return; } for (const song of tracks) { const row = document.createElement("button"); row.type = "button"; row.className = "personal-song"; row.innerHTML = `<strong>${escapeHtml(song.title)}</strong><small>${escapeHtml(song.artist || "Retro Radio Collection")}</small>`; row.addEventListener("click", () => { queue.select(song.id); setCurrentTrack(song, false); requestPlayback(true); }); target.append(row); } };
    renderRows(historyList, historyIds, "Your recent tracks will appear here."); renderRows(favouritesList, favouriteIds, "Tap the heart beside a song to save it.");
  }

  function getSource(track) {
    return window.RetroRadioAudioSource.getAuthorizedAudioSource(track, window.location.origin);
  }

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
    const snapshot = queue.getSnapshot();
    const hasTrack = Boolean(currentTrack && currentSource && audioPlayer.getAttribute("src"));
    playButton.disabled = !hasTrack || Boolean(audioPlayer.error);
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
    audioPlayer.pause();
    currentTrack = track;
    currentSource = source;
    trackTitle.title = `${track.title} — ${track.artist || "Retro Radio Collection"}`;
    trackTitle.textContent = track.title;
    trackArtist.textContent = track.artist || "Retro Radio Collection";
    playbackState.textContent = "Ready";
    seekControl.value = "0";
    elapsedTime.textContent = "0:00";
    durationTime.textContent = "0:00";
    audioPlayer.src = source.url;
    audioPlayer.load();
    updateTransport();
    renderLibrary();
    if (autoplay) requestPlayback(false);
  }

  function requestPlayback(fromUserGesture = false) {
    if (!currentSource || !audioPlayer.getAttribute("src")) {
      showUnavailable(currentTrack, "Choose a playable track.");
      return;
    }
    playbackState.textContent = "Loading";
    window.clearTimeout(loadingTimer);
    loadingTimer = window.setTimeout(() => {
      if (audioPlayer.paused && !audioPlayer.ended && currentSource) {
        playbackState.textContent = "Ready";
      }
    }, 8000);
    try {
      const playRequest = audioPlayer.play();
      if (playRequest && typeof playRequest.catch === "function") {
        playRequest.catch((error) => {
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
    const track = direction === "next" ? queue.next() : queue.previous();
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
    if (currentSource) playbackState.textContent = "Buffering";
  });
  audioPlayer.addEventListener("playing", () => {
    if (!currentSource) return;
    historyIds = [currentTrack.id, ...historyIds.filter((id) => id !== currentTrack.id)].slice(0, 20);
    rememberSongId(currentTrack.id);
    try { window.localStorage.setItem("retroRadio.history", JSON.stringify(historyIds)); } catch {}
    renderPersonalLists();
    window.clearTimeout(loadingTimer);
    autoplayBlocked = false;
    playbackState.textContent = "Now playing";
    if (heroListenLabel) heroListenLabel.textContent = "Pause Listening";
    document.body.classList.add("is-playing");
    renderLibrary();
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
    playIcon.innerHTML = '<path d="M8 5l11 7-11 7Z"/>';
    updateTransport();
  });
  audioPlayer.addEventListener("ended", () => {
    document.body.classList.remove("is-playing");
    const track = queue.next({ automatic: true });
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
    document.body.classList.remove("is-playing");
    announce("The browser could not load this audio file.");
    updateTransport();
  });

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
      if (!initialPlaybackAttempted && songs.length > 0) {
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
