const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createRadioQueue } = require("../../../public/retro-radio/radioQueue");

const songs = [
  { id: "a", title: "A" },
  { id: "b", title: "B" },
  { id: "c", title: "C" },
  { id: "d", title: "D" }
];

test("queue navigation follows next and previous history", () => {
  const queue = createRadioQueue();
  queue.setTracks(songs);
  assert.equal(queue.next().id, "b");
  assert.equal(queue.next().id, "c");
  assert.equal(queue.previous().id, "b");
  assert.equal(queue.next().id, "c");
  assert.equal(queue.getSnapshot().currentIndex, 2);
});

test("repeat modes control automatic progression and the existing all-track loop", () => {
  const queue = createRadioQueue();
  queue.setTracks(songs);
  assert.equal(queue.getSnapshot().repeat, "all");
  assert.equal(queue.next().id, "b");
  assert.equal(queue.cycleRepeat(), "one");
  assert.equal(queue.next({ automatic: true }).id, "b");
  assert.equal(queue.next().id, "c");
  assert.equal(queue.cycleRepeat(), "off");
  assert.equal(queue.next().id, "d");
  assert.equal(queue.next(), null);
  assert.equal(queue.cycleRepeat(), "all");
  assert.equal(queue.next().id, "a");
});

test("repeat-all keeps a one-song queue playable after the track ends", () => {
  const queue = createRadioQueue();
  queue.setTracks([songs[0]]);
  assert.equal(queue.next({ automatic: true }).id, "a");
});

test("shuffle changes only upcoming order and can restore the catalogue order", () => {
  const queue = createRadioQueue({ random: () => 0 });
  queue.setTracks(songs);
  queue.next();
  const shuffled = queue.setShuffle(true);
  assert.equal(shuffled.current.id, "b");
  assert.deepEqual(shuffled.tracks.map((track) => track.id), ["a", "b", "d", "c"]);
  const restored = queue.setShuffle(false);
  assert.deepEqual(restored.tracks.map((track) => track.id), ["a", "b", "c", "d"]);
});

test("a shuffled radio queue can begin on a selected song and play every other track once", () => {
  const queue = createRadioQueue({ random: () => 0 });
  queue.setTracks(songs, { currentId: "c", shuffle: true });
  const firstCycle = [queue.getSnapshot().current.id];
  for (let index = 0; index < songs.length - 1; index += 1) firstCycle.push(queue.next().id);
  assert.equal(firstCycle[0], "c");
  assert.equal(new Set(firstCycle).size, songs.length);
  assert.deepEqual(new Set(firstCycle), new Set(songs.map((song) => song.id)));
});

test("removing current or queued songs and clearing the queue updates selection", () => {
  const queue = createRadioQueue();
  queue.setTracks([...songs, songs[1]]);
  assert.equal(queue.getSnapshot().tracks.length, 4);
  queue.next();
  assert.deepEqual(queue.remove("b"), {
    removed: true,
    removedCurrent: true,
    current: songs[2]
  });
  assert.deepEqual(queue.remove("a"), {
    removed: true,
    removedCurrent: false,
    current: songs[2]
  });
  assert.equal(queue.clear().current, null);
  assert.equal(queue.getSnapshot().tracks.length, 0);
});

test("enqueue adds a valid selected track once and preserves the current queue", () => {
  const queue = createRadioQueue();
  assert.equal(queue.enqueue({ title: "Missing ID" }).added, false);

  assert.equal(queue.enqueue(songs[0]).added, true);
  assert.equal(queue.enqueue(songs[0]).added, false);
  assert.equal(queue.enqueue(songs[1]).added, true);
  assert.equal(queue.select("b").id, "b");
  assert.deepEqual(queue.getSnapshot().tracks.map((track) => track.id), ["a", "b"]);
  assert.equal(queue.previous().id, "a");
});
