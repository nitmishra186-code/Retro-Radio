const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const {
  createRetroRadioFolderLibraryService,
  parseFolderFilename
} = require("../../server/services/retroRadioFolderLibraryService");

function mp3Fixture() {
  return Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), Buffer.alloc(32)]);
}

function wavFixture() {
  const buffer = Buffer.alloc(44);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24);
  buffer.writeUInt32LE(16000, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(0, 40);
  return buffer;
}

test("folder filename parser produces useful title and optional artist", () => {
  assert.deepEqual(
    parseFolderFilename("58. Tujhse Naraz Nahin Zindagi - Lata Mangeshkar.mp3"),
    { title: "Tujhse Naraz Nahin Zindagi", artist: "Lata Mangeshkar" }
  );
  assert.equal(
    parseFolderFilename("10. Tu Hi Re - From _Bombay_.mp3").title,
    "Tu Hi Re"
  );
});

test("folder library discovers MP3/WAV files without moving or renaming them", async (context) => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "retro-radio-folder-"));
  context.after(async () => fs.rm(temporary, { recursive: true, force: true }));
  await fs.writeFile(path.join(temporary, "01. Evening Song.mp3"), mp3Fixture());
  await fs.writeFile(path.join(temporary, "02. Morning Song.wav"), wavFixture());
  await fs.writeFile(path.join(temporary, "notes.txt"), "ignore");

  const library = createRetroRadioFolderLibraryService({ musicDirectory: temporary });
  const songs = await library.listSongs();
  assert.equal(songs.length, 2);
  assert.deepEqual(songs.map((song) => song.filename), ["01. Evening Song.mp3", "02. Morning Song.wav"]);
  assert.equal(songs[0].title, "Evening Song");
  assert.equal(songs[0].musicMimeType, "audio/mpeg");
  assert.equal(songs[1].musicMimeType, "audio/wav");
  assert.equal((await library.getSong(songs[0].id)).filename, songs[0].filename);
  assert.equal(await fs.stat(path.join(temporary, "01. Evening Song.mp3")).then((stat) => stat.isFile()), true);
});

test("folder library detects renamed and removed files and supports watcher rescans", async (context) => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "retro-radio-folder-watch-"));
  context.after(async () => fs.rm(temporary, { recursive: true, force: true }));
  const firstPath = path.join(temporary, "01. Original Song.mp3");
  await fs.writeFile(firstPath, mp3Fixture());
  const library = createRetroRadioFolderLibraryService({ musicDirectory: temporary });
  library.startWatching();
  context.after(() => library.stopWatching());
  assert.equal((await library.listSongs()).length, 1);

  await fs.rename(firstPath, path.join(temporary, "02. Renamed Song.mp3"));
  await new Promise((resolve) => setTimeout(resolve, 500));
  const renamed = await library.listSongs();
  assert.equal(renamed.length, 1);
  assert.equal(renamed[0].title, "Renamed Song");

  await fs.unlink(path.join(temporary, "02. Renamed Song.mp3"));
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal((await library.listSongs()).length, 0);
});
