// Kampung Warteg — game configuration: world size, districts, neighbours,
// recipes, quests, upgrades and tuning. Pure data + constants, no DOM.
export const TILE = 32;
export const MAP_W = 48;
export const MAP_H = 36;
export const DAY_SECONDS = 240; // one in-game day = 4 real minutes
export const RUSH_SECONDS = 60; // lunch rush length
export const RUSH_START_HOUR = 12; // rush starts at noon
export const SAVE_KEY = 'kampung-warteg-save-v1';
export const BEST_KEY = 'kampung-warteg-best-v1';

// Daylight hours for the tint + who is where.
export const DAY_START_HOUR = 6;
export const DAY_END_HOUR = 21;

export const WALK_SPEED = 150; // px per second on foot
export const BIKE_SPEED = 300; // px per second on the motorbike

// The seven districts of the kampung, as rectangles in tile coords.
// label: Indonesian sign-board text; labelEn: English line under it.
export const DISTRICTS = [
  { id: 'warteg', name: 'Warteg Bu Tini', x: 6, y: 13, w: 9, h: 7, ground: '#b98a4e', label: 'WARTEG', labelEn: 'WARTEG STALL' },
  { id: 'masjid', name: 'Gang Masjid', x: 4, y: 2, w: 12, h: 7, ground: '#c9b489', label: 'MASJID', labelEn: 'MOSQUE' },
  { id: 'lapangan', name: 'Lapangan Bola', x: 30, y: 2, w: 14, h: 9, ground: '#7fae56', label: 'LAPANGAN', labelEn: 'FOOTBALL FIELD' },
  { id: 'pasar', name: 'Pasar Pagi', x: 33, y: 14, w: 12, h: 8, ground: '#c98f5f', label: 'PASAR', labelEn: 'MORNING MARKET' },
  { id: 'jembatan', name: 'Jembatan Sungai', x: 18, y: 29, w: 12, h: 6, ground: '#8fae9e', label: 'SUNGAI', labelEn: 'RIVER BRIDGE' },
  // Pos ronda MOVED round 6 (gomen via Paddy: "ngapain ini pos ronda di
  // sisi sungai") — from the riverbank (x 3, y 27) to the north-east corner
  // of the warteg intersection (x 16, y 20), across the road from the
  // warteg per the design ("Di seberang: pos ronda"), facing the main road
  // and aligned with the house rows. The old spot sat ON the river tiles
  // (y 30-32); the river now flows continuously there.
  { id: 'ronda', name: 'Pos Ronda', x: 16, y: 20, w: 8, h: 5, ground: '#a8896a', label: 'POS RONDA', labelEn: 'NIGHT POST' },
  { id: 'bengkel', name: 'Warung Kopi & Bengkel', x: 36, y: 27, w: 10, h: 6, ground: '#b08a5a', label: 'BENGKEL', labelEn: 'WORKSHOP & CAFÉ' },
];

// River band (tiles) across the south; the bridge is the only crossing.
export const RIVER = { y0: 30, y1: 33, bridgeX0: 21, bridgeX1: 26 };

// Ingredients the player can hold. Prices in rupiah (coins).
export const INGREDIENTS = {
  beras: { name: 'Beras', price: 150 },
  telur: { name: 'Telur', price: 120 },
  ayam: { name: 'Ayam', price: 400 },
  sayur: { name: 'Sayur', price: 100 },
  tempe: { name: 'Tempe', price: 90 },
  tahu: { name: 'Tahu', price: 80 },
  lele: { name: 'Lele', price: 250 },
  sambal: { name: 'Sambal', price: 60 },
  kopi: { name: 'Kopi', price: 110 },
  teh: { name: 'Teh', price: 70 },
  mie: { name: 'Mie', price: 130 },
  santan: { name: 'Santan', price: 140 },
  kerupuk: { name: 'Kerupuk', price: 50 },
  gula: { name: 'Gula', price: 80 },
};

// 18 recipes. unlockRep: reputation needed before it can be cooked.
// sell: coins earned per serving during the rush. time: seconds to cook.
export const RECIPES = [
  { id: 'nasi-goreng', name: 'Nasi Goreng Kampung', needs: { beras: 1, telur: 1, sambal: 1 }, sell: 450, time: 6, unlockRep: 0 },
  { id: 'telur-balado', name: 'Telur Balado', needs: { telur: 2, sambal: 1 }, sell: 350, time: 5, unlockRep: 0 },
  { id: 'tempe-orek', name: 'Tempe Orek', needs: { tempe: 1, sambal: 1, gula: 1 }, sell: 300, time: 5, unlockRep: 0 },
  { id: 'sayur-lodeh', name: 'Sayur Lodeh', needs: { sayur: 2, santan: 1 }, sell: 400, time: 7, unlockRep: 10 },
  { id: 'ayam-goreng', name: 'Ayam Goreng', needs: { ayam: 1, sambal: 1 }, sell: 650, time: 8, unlockRep: 10 },
  { id: 'es-teh', name: 'Es Teh Manis', needs: { teh: 1, gula: 1 }, sell: 200, time: 3, unlockRep: 10 },
  { id: 'kopi-tubruk', name: 'Kopi Tubruk', needs: { kopi: 1, gula: 1 }, sell: 250, time: 3, unlockRep: 15 },
  { id: 'mie-goreng', name: 'Mie Goreng', needs: { mie: 1, telur: 1, sayur: 1 }, sell: 500, time: 6, unlockRep: 15 },
  { id: 'nasi-uduk', name: 'Nasi Uduk', needs: { beras: 1, santan: 1, telur: 1 }, sell: 500, time: 7, unlockRep: 20 },
  { id: 'sayur-asem', name: 'Sayur Asem', needs: { sayur: 2, gula: 1 }, sell: 380, time: 6, unlockRep: 20 },
  { id: 'pecel-lele', name: 'Pecel Lele', needs: { lele: 1, sambal: 1, sayur: 1 }, sell: 700, time: 8, unlockRep: 25 },
  { id: 'tahu-bacem', name: 'Tahu Bacem', needs: { tahu: 1, gula: 1, teh: 1 }, sell: 320, time: 6, unlockRep: 25 },
  { id: 'soto-ayam', name: 'Soto Ayam', needs: { ayam: 1, mie: 1, telur: 1 }, sell: 800, time: 9, unlockRep: 30 },
  { id: 'gado-gado', name: 'Gado-Gado', needs: { sayur: 2, telur: 1, kerupuk: 1 }, sell: 600, time: 7, unlockRep: 30 },
  { id: 'ikan-bakar', name: 'Ikan Bakar', needs: { lele: 1, sambal: 1 }, sell: 750, time: 8, unlockRep: 35 },
  { id: 'sambal-terasi', name: 'Sambal Terasi', needs: { sambal: 2, gula: 1 }, sell: 280, time: 4, unlockRep: 35 },
  { id: 'bubur-ayam', name: 'Bubur Ayam', needs: { beras: 1, ayam: 1, kerupuk: 1 }, sell: 550, time: 7, unlockRep: 40 },
  { id: 'nasi-uduk-komplit', name: 'Nasi Uduk Komplit', needs: { beras: 1, ayam: 1, telur: 1, kerupuk: 1 }, sell: 950, time: 10, unlockRep: 45 },
];

// The 9 neighbours. home: district id; spot: tile where they stand by day.
// roleEn: English role shown after the Indonesian one in dialogue.
export const NEIGHBOURS = [
  { id: 'tini', name: 'Bu Tini', role: 'Pemilik warteg dulu', roleEn: 'Former warteg owner', district: 'warteg', x: 8, y: 17, shirt: '#27ae60', line: 'Warteg ini warisan ibu. Jaga baik-baik, ya, Sari.', lineEn: 'This warteg is your mother\'s legacy. Take good care of it, Sari.' },
  { id: 'sobri', name: 'Pak RT Haji Sobri', role: 'Ketua RT', roleEn: 'Village chief (RT)', district: 'masjid', x: 9, y: 5, shirt: '#f5f5f5', line: 'Warga lapar itu urusan RT juga. Masak yang enak!', lineEn: 'Hungry villagers are the RT\'s business too. Cook something delicious!' },
  { id: 'dimas', name: 'Dimas', role: 'Montir bengkel', roleEn: 'Workshop mechanic', district: 'bengkel', x: 39, y: 29, shirt: '#27ae60', line: 'Motormu mogok? Kopi dulu, baru kita betulin.', lineEn: 'Your motorbike broke down? Coffee first, then we\'ll fix it.' },
  { id: 'wulan', name: 'Mbak Wulan', role: 'Penjual sayur', roleEn: 'Vegetable seller', district: 'pasar', x: 36, y: 17, shirt: '#e84393', line: 'Sayur segar, baru petik! Beli lima gratis satu.', lineEn: 'Fresh vegetables, just picked! Buy five, get one free.' },
  { id: 'raka', name: 'Raka', role: 'Si kembar, penyerang', roleEn: 'Twin, striker', district: 'lapangan', x: 34, y: 6, shirt: '#e74c3c', line: 'Kak Sari, habis main bola laper banget!', lineEn: 'Big sis Sari, I\'m so hungry after football!' },
  { id: 'riki', name: 'Riki', role: 'Si kembar, kiper', roleEn: 'Twin, goalkeeper', district: 'lapangan', x: 38, y: 6, shirt: '#2980b9', line: 'Aku jaga gawang, Raka yang cetak gol. Eh, kebalik?', lineEn: 'I guard the goal, Raka scores the goals. Wait, the other way round?' },
  { id: 'karso', name: 'Pakde Karso', role: 'Tukang pancing', roleEn: 'Fisherman', district: 'jembatan', x: 23, y: 28, shirt: '#e8e0d0', line: 'Lele di sungai ini gede-gede. Pancing, jangan beli!', lineEn: 'The catfish in this river are huge. Fish for them, don\'t buy them!' },
  { id: 'bram', name: 'Pak Bram', role: 'Minimarket', roleEn: 'Minimarket owner', district: 'pasar', x: 42, y: 17, shirt: '#f5f5f5', line: 'Minimarket saya buka 24 jam. Warteg? Cuma sampai sore.', lineEn: 'My minimarket is open 24 hours. The warteg? Only until the afternoon.' },
  { id: 'sari2', name: 'Mbak Sari', role: 'Tetangga warung kopi', roleEn: 'Coffee stall neighbour', district: 'bengkel', x: 38, y: 30, shirt: '#16a085', line: 'Kopi tubruk di sini paling nendang sekampung.', lineEn: 'The tubruk coffee here hits hardest in the whole village.' },
];

// 12 quests. day: which day they unlock. reward: { coins, rep }.
export const QUESTS = [
  { id: 'q1', day: 1, giver: 'tini', title: 'Sarapan Pertama', text: 'Masak 1 Nasi Goreng Kampung untuk pelanggan pertama.', need: { cook: 'nasi-goreng', count: 1 }, reward: { coins: 300, rep: 5 } },
  { id: 'q2', day: 1, giver: 'wulan', title: 'Belanja Sayur', text: 'Beli 3 Sayur di Pasar Pagi dari Mbak Wulan.', need: { buy: 'sayur', count: 3 }, reward: { coins: 150, rep: 4 } },
  { id: 'q3', day: 1, giver: 'sobri', title: 'Antar ke Pos Ronda', text: 'Antar 2 porsi Telur Balado ke Pos Ronda.', need: { deliver: 'telur-balado', count: 2, to: 'ronda' }, reward: { coins: 400, rep: 6 } },
  { id: 'q4', day: 1, giver: 'raka', title: 'Lapar Habis Bola', text: 'Sajikan 2 Tempe Orek untuk si kembar di Lapangan.', need: { serve: 'tempe-orek', count: 2 }, reward: { coins: 350, rep: 5 } },
  { id: 'q5', day: 2, giver: 'karso', title: 'Pancing Lele', text: 'Tangkap 2 Lele di Jembatan Sungai (mini-game memancing).', need: { fish: 'lele', count: 2 }, reward: { coins: 500, rep: 8 } },
  { id: 'q6', day: 2, giver: 'dimas', title: 'Kopi Montir', text: 'Buatkan 2 Kopi Tubruk untuk Dimas di bengkel.', need: { deliver: 'kopi-tubruk', count: 2, to: 'bengkel' }, reward: { coins: 450, rep: 7 } },
  { id: 'q7', day: 2, giver: 'bram', title: 'Saingan Sehat', text: 'Jual 5 porsi apa saja saat makan siang — kalahkan minimarket!', need: { rush: 5 }, reward: { coins: 600, rep: 8 } },
  { id: 'q8', day: 2, giver: 'tini', title: 'Resep Keluarga', text: 'Masak 1 Soto Ayam — resep rahasia Bu Tini.', need: { cook: 'soto-ayam', count: 1 }, reward: { coins: 700, rep: 10 } },
  { id: 'q9', day: 3, giver: 'sobri', title: 'Undangan Festival', text: 'Antar 3 Es Teh Manis ke Lapangan untuk panitia festival.', need: { deliver: 'es-teh', count: 3, to: 'lapangan' }, reward: { coins: 500, rep: 8 } },
  { id: 'q10', day: 3, giver: 'karso', title: 'Ikan Bakar Festival', text: 'Masak 2 Ikan Bakar untuk stand festival.', need: { cook: 'ikan-bakar', count: 2 }, reward: { coins: 800, rep: 10 } },
  { id: 'q11', day: 3, giver: 'wulan', title: 'Gado-Gado Rame-Rame', text: 'Sajikan 3 Gado-Gado saat festival.', need: { serve: 'gado-gado', count: 3 }, reward: { coins: 750, rep: 10 } },
  { id: 'q12', day: 3, giver: 'tini', title: 'Warteg Legenda', text: 'Raih reputasi 60 sebelum festival berakhir.', need: { rep: 60 }, reward: { coins: 1000, rep: 15 } },
];

// Upgrades sold at the bengkel / warteg.
export const UPGRADES = [
  { id: 'motor', name: 'Motor Bekas Dimas', desc: 'Naik motor: jalan 2x lebih cepat. Tekan M untuk naik/turun.', price: 1500, district: 'bengkel' },
  { id: 'stove', name: 'Kompor Dua Tungku', desc: 'Masak 2 resep sekaligus di warteg.', price: 1200, district: 'warteg' },
  { id: 'pot', name: 'Panci Nasi Besar', desc: 'Rush makan siang +20 detik.', price: 900, district: 'warteg' },
  { id: 'chairs', name: 'Kursi Plastik Baru', desc: '+2 reputasi tiap porsi tersaji.', price: 800, district: 'warteg' },
  { id: 'rod', name: 'Joran Bambu Karso', desc: 'Memancing lebih mudah: zona tangkap lebih lebar.', price: 600, district: 'jembatan' },
];

// Festival + endings.
export const FESTIVAL_REP_GOOD = 60;
export const ENDINGS = {
  legend: { title: 'WARTEG LEGENDA', text: 'Reputasi 60! Sekampung antre di wartegmu. Pak Bram sampai ikut makan di sini. Bu Tini bangga — warteg ini hidup selamanya.' },
  bertahan: { title: 'WARTEG BERTAHAN', text: 'Festival usai. Wartegmu masih berdiri, pelanggan setia tetap datang. Tahun depan, kita buat lebih besar lagi.' },
};

// Rush customers: name pools and what they order (unlocked recipes only).
export const CUSTOMER_NAMES = ['Bu Ani', 'Pak Budi', 'Mas Joko', 'Mbak Dewi', 'Pak Slamet', 'Bu Ratna', 'Dek Agus', 'Kang Udin'];
