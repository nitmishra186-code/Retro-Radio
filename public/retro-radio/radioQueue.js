(function attachRadioQueue(root) {
  function createRadioQueue(options) {
    const random = typeof options?.random === "function" ? options.random : Math.random;
    let tracks = [];
    let originalOrder = [];
    let currentId = null;
    let history = [];
    let forward = [];
    let shuffleEnabled = false;
    let repeatMode = "all";

    function findTrack(id) {
      return tracks.find((track) => track.id === id) || null;
    }

    function currentTrack() {
      return currentId ? findTrack(currentId) : null;
    }

    function currentIndex() {
      return tracks.findIndex((track) => track.id === currentId);
    }

    function rememberCurrent() {
      if (!currentId) return;
      history.push(currentId);
      if (history.length > Math.max(1, tracks.length)) history.shift();
    }

    function shuffle(items) {
      for (let index = items.length - 1; index > 0; index -= 1) {
        const other = Math.floor(random() * (index + 1));
        [items[index], items[other]] = [items[other], items[index]];
      }
      return items;
    }

    function getSnapshot() {
      const index = currentIndex();
      return {
        tracks: [...tracks],
        current: currentTrack(),
        currentIndex: index,
        shuffle: shuffleEnabled,
        repeat: repeatMode,
        canPrevious: Boolean(currentTrack()) &&
          (history.length > 0 || index > 0 || (repeatMode === "all" && tracks.length > 1)),
        canNext: Boolean(currentTrack()) &&
          (forward.length > 0 || index < tracks.length - 1 || repeatMode === "all")
      };
    }

    function setTracks(nextTracks, options = {}) {
      const seen = new Set();
      tracks = (Array.isArray(nextTracks) ? nextTracks : []).filter((track) => {
        if (!track || typeof track.id !== "string" || !track.id || seen.has(track.id)) return false;
        seen.add(track.id);
        return true;
      });
      originalOrder = tracks.map((track) => track.id);
      const selected = tracks.find((track) => track.id === options.currentId) || tracks[0] || null;
      shuffleEnabled = options.shuffle === true;
      if (shuffleEnabled && selected) tracks = [selected, ...shuffle(tracks.filter((track) => track.id !== selected.id))];
      currentId = selected?.id || null;
      history = [];
      forward = [];
      return getSnapshot();
    }

    function enqueue(track) {
      if (!track || typeof track.id !== "string" || !track.id) {
        return { added: false, track: null, current: currentTrack() };
      }
      const existing = findTrack(track.id);
      if (existing) return { added: false, track: existing, current: currentTrack() };

      tracks.push(track);
      originalOrder.push(track.id);
      if (!currentId) currentId = track.id;
      return { added: true, track, current: currentTrack() };
    }

    function select(id) {
      const track = findTrack(id);
      if (!track || id === currentId) return track;
      rememberCurrent();
      currentId = id;
      forward = [];
      return track;
    }

    function next(options) {
      const current = currentTrack();
      if (!current) return null;
      if (options?.automatic && repeatMode === "one") return current;

      let nextId = forward.shift();
      const index = currentIndex();
      if (!nextId && index < tracks.length - 1) {
        nextId = tracks[index + 1].id;
      } else if (!nextId && repeatMode === "all" && tracks.length > 0) {
        if (shuffleEnabled && tracks.length > 1) {
          const upcoming = shuffle(tracks.filter((track) => track.id !== currentId));
          tracks = [current, ...upcoming];
          nextId = tracks[1].id;
        } else {
          nextId = tracks[0].id;
        }
      }
      if (!nextId) return null;

      rememberCurrent();
      currentId = nextId;
      return currentTrack();
    }

    function previous() {
      const current = currentTrack();
      if (!current) return null;

      while (history.length) {
        const previousId = history.pop();
        if (findTrack(previousId)) {
          forward.unshift(currentId);
          currentId = previousId;
          return currentTrack();
        }
      }

      const index = currentIndex();
      if (index > 0) {
        forward.unshift(currentId);
        currentId = tracks[index - 1].id;
      } else if (repeatMode === "all" && tracks.length > 1) {
        forward.unshift(currentId);
        currentId = tracks[tracks.length - 1].id;
      }
      return currentTrack();
    }

    function remove(id) {
      const index = tracks.findIndex((track) => track.id === id);
      if (index < 0) return { removed: false, removedCurrent: false, current: currentTrack() };

      const removedCurrent = id === currentId;
      tracks.splice(index, 1);
      originalOrder = originalOrder.filter((trackId) => trackId !== id);
      history = history.filter((trackId) => trackId !== id);
      forward = forward.filter((trackId) => trackId !== id);

      if (removedCurrent) {
        currentId = tracks[index]?.id || tracks[index - 1]?.id || null;
      }
      return { removed: true, removedCurrent, current: currentTrack() };
    }

    function clear() {
      tracks = [];
      originalOrder = [];
      currentId = null;
      history = [];
      forward = [];
      shuffleEnabled = false;
      return getSnapshot();
    }

    function setShuffle(enabled) {
      const nextState = Boolean(enabled);
      if (shuffleEnabled === nextState) return getSnapshot();
      shuffleEnabled = nextState;

      const index = currentIndex();
      if (index < 0) return getSnapshot();
      const played = tracks.slice(0, index + 1);
      const upcoming = tracks.slice(index + 1);
      if (shuffleEnabled) {
        shuffle(upcoming);
      } else {
        upcoming.sort((left, right) =>
          originalOrder.indexOf(left.id) - originalOrder.indexOf(right.id)
        );
      }
      tracks = [...played, ...upcoming];
      return getSnapshot();
    }

    function cycleRepeat() {
      repeatMode = repeatMode === "all" ? "one" : repeatMode === "one" ? "off" : "all";
      return repeatMode;
    }

    return {
      clear,
      cycleRepeat,
      enqueue,
      getSnapshot,
      next,
      previous,
      remove,
      select,
      setShuffle,
      setTracks
    };
  }

  const api = { createRadioQueue };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.RetroRadioQueue = api;
})(typeof window === "undefined" ? globalThis : window);
