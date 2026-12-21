(() => {
  const rainKey = "retroRadio.rain";
  const audioPlayer = document.getElementById("audio-player");
  const playButton = document.getElementById("play-button");
  const playIcon = document.getElementById("play-icon");
  const previousButton = document.getElementById("previous-button");
  const nextButton = document.getElementById("next-button");
  const seekControl = document.getElementById("seek-control");
  const volumeControl = document.getElementById("volume-control");
  const elapsedTime = document.getElementById("elapsed-time");
  const durationTime = document.getElementById("duration-time");
  const trackTitle = document.getElementById("track-title");
  const trackArtist = document.getElementById("track-artist");
  const playbackState = document.getElementById("playback-state");
  const rainButton = document.getElementById("rain-toggle");
  const feedback = document.getElementById("live-feedback");
  const autoplayPrompt = document.getElementById("autoplay-prompt");
  const queue = window.RetroRadioQueue.createRadioQueue();
  let songs = [];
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
    trackTitle.textContent = track.title;
    trackArtist.textContent = track.artist || "Retro Radio Collection";
    playbackState.textContent = "Ready";
    seekControl.value = "0";
    elapsedTime.textContent = "0:00";
    durationTime.textContent = "0:00";
    audioPlayer.src = source.url;
    audioPlayer.load();
    updateTransport();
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
    window.clearTimeout(loadingTimer);
    autoplayBlocked = false;
    playbackState.textContent = "Now playing";
    document.body.classList.add("is-playing");
    hideAutoplayPrompt();
    playIcon.innerHTML = '<path d="M7 5h4v14H7Zm7 0h4v14h-4Z"/>';
    updateTransport();
  });
  audioPlayer.addEventListener("pause", () => {
    if (!currentSource || audioPlayer.ended) return;
    playbackState.textContent = "Paused";
    document.body.classList.remove("is-playing");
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
      const selectedId = currentTrack?.id || null;
      songs = result.songs.filter((song) =>
        song.folderSource === true &&
        typeof song.id === "string" &&
        Boolean(getSource(song))
      );
      queue.setTracks(songs);
      if (selectedId) queue.select(selectedId);
      if (selectedId && songs.some((song) => song.id === selectedId)) {
        const selected = songs.find((song) => song.id === selectedId);
        if (selected && currentTrack?.id === selectedId) currentTrack = selected;
      }
      if (!initialPlaybackAttempted && songs.length > 0) {
        initialPlaybackAttempted = true;
        const randomTrack = chooseRandomTrack();
        if (randomTrack) {
          rememberSongId(randomTrack.id);
          queue.select(randomTrack.id);
          setCurrentTrack(randomTrack, true);
        }
      }
      updateTransport();
    } catch (error) {
      console.error("Retro Radio catalogue failed", { message: error?.message || "unknown" });
      songs = [];
      queue.clear();
      showUnavailable(null, "The music collection could not be loaded.");
    }
  }

  audioPlayer.volume = Number(volumeControl.value) / 100;
  loadCatalogue();
  const catalogueTimer = window.setInterval(loadCatalogue, 10000);
  window.addEventListener("beforeunload", () => window.clearInterval(catalogueTimer));
  if ("EventSource" in window) {
    const events = new EventSource("/api/retro-radio/library/events");
    events.onmessage = () => { void loadCatalogue(); };
  }
})();
