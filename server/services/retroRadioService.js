const FALLBACK_SONGS = [
  { id: "g0eO74UmRBs", title: "Kal Ho Naa Ho (Title Track)", artist: "Sonu Nigam", album: "Kal Ho Naa Ho", categories: ["2000s-hits", "evergreen"], sourceName: "Sony Music India", sourceUrl: "https://www.youtube.com/@SonyMusicIndia", thumbnail: "https://i.ytimg.com/vi/g0eO74UmRBs/hqdefault.jpg", duration: null, availability: "available" },
  { id: "284Ov7ysmfA", title: "Channa Mereya", artist: "Arijit Singh", album: "Ae Dil Hai Mushkil", categories: ["2010s-memories", "evergreen"], sourceName: "Sony Music India", sourceUrl: "https://www.youtube.com/@SonyMusicIndia", thumbnail: "https://i.ytimg.com/vi/284Ov7ysmfA/hqdefault.jpg", duration: null, availability: "available" },
  { id: "6FURuLYrR_Q", title: "Ae Dil Hai Mushkil (Title Track)", artist: "Arijit Singh", album: "Ae Dil Hai Mushkil", categories: ["2010s-memories"], sourceName: "Sony Music India", sourceUrl: "https://www.youtube.com/@SonyMusicIndia", thumbnail: "https://i.ytimg.com/vi/6FURuLYrR_Q/hqdefault.jpg", duration: null, availability: "available" },
  { id: "Umqb9KENgmk", title: "Tum Hi Ho", artist: "Arijit Singh", album: "Aashiqui 2", categories: ["2010s-memories"], sourceName: "T-Series", sourceUrl: "https://www.youtube.com/@tseries", thumbnail: "https://i.ytimg.com/vi/Umqb9KENgmk/hqdefault.jpg", duration: null, availability: "available" },
  { id: "sK7riqg2mr4", title: "Agar Tum Saath Ho", artist: "Arijit Singh & Alka Yagnik", album: "Tamasha", categories: ["2010s-memories"], sourceName: "T-Series", sourceUrl: "https://www.youtube.com/@tseries", thumbnail: "https://i.ytimg.com/vi/sK7riqg2mr4/hqdefault.jpg", duration: null, availability: "available" }
];

const FALLBACK_CATEGORIES = [
  ["90s-golden", "90s Golden Bollywood Hits"],
  ["90s-romantic", "90s Romantic Songs"],
  ["90s-sad", "90s Sad Songs"],
  ["kumar-sanu", "Kumar Sanu Special"],
  ["udit-narayan", "Udit Narayan Special"],
  ["alka-yagnik", "Alka Yagnik Special"],
  ["lata-mangeshkar", "Lata Mangeshkar Classics"],
  ["asha-bhosle", "Asha Bhosle Classics"],
  ["2000s-hits", "2000s Bollywood Hits"],
  ["kk", "KK Collection"],
  ["shaan", "Shaan Collection"],
  ["evergreen", "Evergreen Hindi Songs"],
  ["bollywood-duets", "Bollywood Duets"],
  ["2010s-memories", "2010s Memories"]
].map(([slug, name], index) => ({ slug, name, displayOrder: index + 1 }));

function getFallbackCatalogue() {
  return {
    categories: FALLBACK_CATEGORIES,
    songs: FALLBACK_SONGS.map((song) => ({ ...song, categories: [...song.categories] })),
    source: "verified-static-catalogue"
  };
}

function getFallbackCategorySongs(slug) {
  const catalogue = getFallbackCatalogue();
  return catalogue.songs.filter((song) => song.categories.includes(slug));
}

module.exports = {
  getFallbackCatalogue,
  getFallbackCategorySongs,
  FALLBACK_SONGS
};
