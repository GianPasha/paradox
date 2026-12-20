// Materi: OOP (pewarisan, polimorfisme), array, perulangan, percabangan, sorting
const MIN_ANGKA = 1;
const MAKS_ANGKA = 9;
const MAKS_PERCOBAAN = 5;

function acak(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function pilih(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function kocok(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Insertion sort menurun, kompleksitas O(n^2)
function urutkanMenurun(arr, kunci) {
  const a = arr.slice();
  for (let i = 1; i < a.length; i++) {
    const cur = a[i];
    let j = i - 1;
    while (j >= 0 && kunci(a[j]) < kunci(cur)) { a[j + 1] = a[j]; j--; }
    a[j + 1] = cur;
  }
  return a;
}

// ---------- Aturan privat (membatasi angka yang boleh dikirim pemain) ----------
class Aturan {
  cek(x) { return true; }
  teks() { return ''; }
}
class Ganjil extends Aturan {
  cek(x) { return x % 2 === 1; }
  teks() { return 'Angkamu harus ganjil.'; }
}
class Genap extends Aturan {
  cek(x) { return x % 2 === 0; }
  teks() { return 'Angkamu harus genap.'; }
}
class KelipatanTiga extends Aturan {
  cek(x) { return x % 3 === 0; }
  teks() { return 'Angkamu harus kelipatan 3.'; }
}
class KurangDari extends Aturan {
  constructor(k) { super(); this.k = k; }
  cek(x) { return x < this.k; }
  teks() { return `Angkamu harus lebih kecil dari ${this.k}.`; }
}
class LebihDari extends Aturan {
  constructor(k) { super(); this.k = k; }
  cek(x) { return x > this.k; }
  teks() { return `Angkamu harus lebih besar dari ${this.k}.`; }
}

// Aturan dibuat dari nilai yang pasti benar, jadi soal selalu punya solusi
function buatAturanUntuk(nilai) {
  const kandidat = [
    new Ganjil(), new Genap(), new KelipatanTiga(),
    new KurangDari(acak(nilai + 1, 10)),
    new LebihDari(acak(0, nilai - 1))
  ];
  return pilih(kandidat.filter(a => a.cek(nilai)));
}

// ---------- Petunjuk publik (s = array angka per slot) ----------
class Petunjuk {
  cek(s) { return false; }
  teks() { return ''; }
  info(s) { return ''; }
}
class Total extends Petunjuk {
  constructor(t) { super(); this.t = t; }
  jumlah(s) { return s.reduce((a, b) => a + b, 0); }
  cek(s) { return this.jumlah(s) === this.t; }
  teks() { return `Jumlah semua slot = ${this.t}`; }
  info(s) {
    const j = this.jumlah(s);
    if (j === this.t) return '';
    return j < this.t ? `kurang ${this.t - j}` : `lebih ${j - this.t}`;
  }
}
class JumlahDua extends Petunjuk {
  constructor(a, b, v) { super(); this.a = a; this.b = b; this.v = v; }
  cek(s) { return s[this.a] + s[this.b] === this.v; }
  teks() { return `Slot ${this.a + 1} + slot ${this.b + 1} = ${this.v}`; }
}
class LebihBesar extends Petunjuk {
  constructor(a, b) { super(); this.a = a; this.b = b; }
  cek(s) { return s[this.a] > s[this.b]; }
  teks() { return `Slot ${this.a + 1} lebih besar dari slot ${this.b + 1}`; }
}

function buatPetunjuk(sol) {
  const n = sol.length;
  const hasil = [new Total(sol.reduce((a, b) => a + b, 0))];
  const idx = kocok([...Array(n).keys()]);
  if (n >= 3) hasil.push(new JumlahDua(idx[0], idx[1], sol[idx[0]] + sol[idx[1]]));
  if (n >= 5) hasil.push(new JumlahDua(idx[2], idx[3], sol[idx[2]] + sol[idx[3]]));
  for (let i = 0; i < 30; i++) {
    const a = acak(0, n - 1), b = acak(0, n - 1);
    if (sol[a] !== sol[b]) {
      hasil.push(sol[a] > sol[b] ? new LebihBesar(a, b) : new LebihBesar(b, a));
      break;
    }
  }
  return hasil;
}

// ---------- Tujuan pribadi (s = angka akhir per slot) ----------
class Tujuan {
  constructor(poin) { this.poin = poin; }
  cek(s) { return false; }
  teks() { return ''; }
  layak(daftarAturan) { return true; }
}
class AdaAngka extends Tujuan {
  constructor(x) { super(3); this.x = x; }
  cek(s) { return s.includes(this.x); }
  teks() { return `Ada angka ${this.x} di papan.`; }
  layak(al) { return al.some(a => a.cek(this.x)); }
}
class TanpaAngka extends Tujuan {
  constructor(x) { super(3); this.x = x; }
  cek(s) { return !s.includes(this.x); }
  teks() { return `Tidak ada angka ${this.x} di papan.`; }
}
class AdaLebihDari extends Tujuan {
  constructor(x) { super(4); this.x = x; }
  cek(s) { return s.some(v => v > this.x); }
  teks() { return `Ada angka lebih besar dari ${this.x} di papan.`; }
  layak(al) {
    return al.some(a => {
      for (let v = this.x + 1; v <= MAKS_ANGKA; v++) if (a.cek(v)) return true;
      return false;
    });
  }
}
class TerbesarDiKanan extends Tujuan {
  constructor() { super(4); }
  cek(s) { return s[s.length - 1] === Math.max(...s); }
  teks() { return 'Slot paling kanan berisi angka terbesar (boleh seri).'; }
}
class SlotPertamaGanjil extends Tujuan {
  constructor() { super(3); }
  cek(s) { return s[0] % 2 === 1; }
  teks() { return 'Slot pertama berisi angka ganjil.'; }
}

function buatTujuan(daftarAturan) {
  for (let i = 0; i < 30; i++) {
    const x = acak(MIN_ANGKA, MAKS_ANGKA);
    const t = pilih([new AdaAngka(x), new TanpaAngka(x), new AdaLebihDari(acak(5, 8)),
                     new TerbesarDiKanan(), new SlotPertamaGanjil()]);
    if (t.layak(daftarAturan)) return t;
  }
  return new TanpaAngka(acak(MIN_ANGKA, MAKS_ANGKA));
}

// ---------- Pembuat soal: dibuat dari jawabannya ----------
function buatSoal(n) {
  const sol = Array.from({ length: n }, () => acak(MIN_ANGKA, MAKS_ANGKA));
  const urutan = kocok([...Array(n).keys()]);          // pemain p "memegang" slot urutan[p]
  const aturan = urutan.map(slot => buatAturanUntuk(sol[slot]));
  const petunjuk = buatPetunjuk(sol);
  const dipakai = new Set();
  const tujuan = aturan.map(() => {
    let t;
    for (let i = 0; i < 20; i++) {
      t = buatTujuan(aturan);
      if (!dipakai.has(t.teks())) break;
    }
    dipakai.add(t.teks());
    return t;
  });
  return { sol, urutan, aturan, petunjuk, tujuan };
}