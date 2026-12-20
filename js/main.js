const MIN_PEMAIN = 2;   // untuk uji coba. Ubah ke 4 untuk versi final.
const MAKS_PEMAIN = 8;

const App = {
  saya: { id: null, nama: '', host: false },
  kode: '',
  // state khusus host
  pemain: [],
  fase: 'lobi',
  game: null,
  nomorBot: 0,

  // ---------- Masuk ----------
  buatRoom() {
    const nama = UI.namaInput();
    this.saya = { id: 'host', nama, host: true };
    UI.pesanMasuk('Membuat room...');
    Jaringan.jadiHost(
      (kode) => {
        this.kode = kode;
        this.pemain = [{ id: 'host', nama, bot: false }];
        this.fase = 'lobi';
        UI.setKode(kode);
        this.siarLobi();
      },
      (id, m) => this.hostTerima(id, m),
      (id) => this.hostPutus(id),
      (e) => {
        if (e.type === 'peer-unavailable')
          UI.pesanMasuk('Room tidak ditemukan atau host tidak aktif. Cek kodenya dan pastikan host masih membuka halamannya.');
        else if (e.type === 'broker')
          UI.pesanMasuk('Tidak bisa menjangkau server perantara. Cek internet atau coba jaringan lain.');
        else
          UI.pesanMasuk('Gagal: ' + (e.type || e));
      }
    );
  },

  gabungRoom() {
    const kode = UI.kodeInput();
    if (kode.length !== 4) { UI.pesanMasuk('Kode room harus 4 karakter.'); return; }
    const nama = UI.namaInput();
    this.saya = { id: null, nama, host: false };
    Jaringan.gabung(
      kode,
      (t) => UI.pesanMasuk(t),
      () => { this.kode = kode; UI.setKode(kode); Jaringan.kirimKeHost({ t: 'gabung', nama }); },
      (m) => this.terima(m),
      () => UI.keluar('Koneksi ke host terputus.'),
      (e) => {
        if (e.type === 'peer-unavailable')
          UI.pesanMasuk('Room tidak ditemukan. Cek kodenya dan pastikan host masih membuka halamannya.');
        else if (['timeout', 'ice-failed', 'tertutup'].includes(e.type))
          UI.pesanMasuk('Koneksi gagal dibuat. Jaringan mungkin memblokir koneksi langsung. Coba satu wifi yang sama atau ganti jaringan.');
        else
          UI.pesanMasuk('Gagal: ' + (e.type || e));
      }
    );
  },

  // ---------- Jalur pesan ----------
  siaran(m) { Jaringan.siaran(m); this.terima(m); },
  kirimKe(id, m) { if (id === 'host') this.terima(m); else Jaringan.kirimKe(id, m); },

  siarLobi() {
    this.siaran({
      t: 'lobi', kode: this.kode,
      pemain: this.pemain.map(p => ({ nama: p.nama, bot: p.bot, host: p.id === 'host' }))
    });
  },

  siarPapan() {
    this.siaran({
      t: 'papan',
      slot: this.game.papanSaatIni(),
      pemain: this.pemain.map((p, i) => ({ nama: p.nama, sudah: this.game.sudahKirim(i) }))
    });
  },

  siarChat(id, teks) {
    const p = id ? this.pemain.find(x => x.id === id) : null;
    this.siaran({ t: 'chat', dari: p ? p.nama : null, teks });
  },

  // ---------- Sisi host ----------
  hostTerima(id, m) {
    if (m.t === 'gabung') {
      if (this.fase !== 'lobi')
        return Jaringan.kirimKe(id, { t: 'ditolak', fatal: true, alasan: 'Permainan sudah berjalan.' });
      if (this.pemain.length >= MAKS_PEMAIN)
        return Jaringan.kirimKe(id, { t: 'ditolak', fatal: true, alasan: 'Room penuh.' });
      this.pemain.push({ id, nama: String(m.nama || 'Pemain').slice(0, 12), bot: false });
      this.siarLobi();
    } else if (m.t === 'kirim') {
      this.hostKirim(id, m);
    } else if (m.t === 'chat') {
      const teks = String(m.teks || '').trim().slice(0, 200);
      if (teks) this.siarChat(id, teks);
    }
  },

  hostPutus(id) {
    const i = this.pemain.findIndex(p => p.id === id);
    if (i < 0) return;
    if (this.fase === 'lobi' || this.fase === 'akhir') {
      this.pemain.splice(i, 1);
      this.siarLobi();
      return;
    }
    this.pemain[i].bot = true;   // diganti bot, aturan dan tujuannya tetap
    this.siarChat(null, `${this.pemain[i].nama} terputus dan digantikan bot.`);
    this.jalankanBot();
  },

  tambahBot() {
    if (this.fase !== 'lobi' || this.pemain.length >= MAKS_PEMAIN) return;
    this.nomorBot++;
    this.pemain.push({ id: 'bot' + this.nomorBot, nama: 'Bot ' + this.nomorBot, bot: true });
    this.siarLobi();
  },

  mulai() {
    if (this.fase !== 'lobi' || this.pemain.length < MIN_PEMAIN) return;
    this.game = new Permainan(this.pemain.length);
    this.fase = 'main';
    const papan = this.game.infoPapan();
    this.pemain.forEach((p, i) => {
      if (!p.bot) this.kirimKe(p.id, { t: 'mulai', papan, ...this.game.infoPemain(i) });
    });
    this.siarPapan();
    this.siarChat(null, 'Permainan dimulai. Diskusikan petunjuknya.');
    this.jalankanBot();
  },

  // Bot mengunci angka satu per satu dengan jeda, supaya terlihat hidup
  jalankanBot() {
    const antre = this.pemain.map((p, i) => i)
      .filter(i => this.pemain[i].bot && !this.game.sudahKirim(i));
    antre.forEach((i, k) => {
      setTimeout(() => {
        if (this.fase !== 'main' || !this.game || this.game.sudahKirim(i)) return;
        this.game.kirimBot(i);
        this.siarPapan();
        this.cekSemuaKirim();
      }, 900 + k * 700);
    });
  },

  hostKirim(id, m) {
    if (this.fase !== 'main') {
      this.kirimKe(id, { t: 'ditolak', alasan: 'Permainan tidak sedang berjalan.' });
      return;
    }
    const i = this.pemain.findIndex(p => p.id === id);
    if (i < 0) return;
    const r = this.game.kirim(i, Number(m.angka), Number(m.slot) - 1);
    if (!r.ok) { this.kirimKe(id, { t: 'ditolak', alasan: r.alasan }); return; }
    this.kirimKe(id, { t: 'diterima' });
    this.siarPapan();
    this.cekSemuaKirim();
  },

  cekSemuaKirim() {
    if (!this.game || !this.game.semuaKirim()) return;
    const h = this.game.evaluasi();
    this.siaran({ t: 'hasil', ...h });
    if (h.selesai) {
      this.fase = 'akhir';
      const skor = this.game.hitungSkor(this.pemain, h.slot, h.menang, h.percobaan);
      this.siaran({
        t: 'akhir', menang: h.menang, skor,
        solusi: this.game.sol.slice(),
        petunjuk: this.game.petunjuk.map(p => p.teks())
      });
    } else {
      this.siarPapan();
      this.jalankanBot();
    }
  },

  ulang() {
    if (!this.saya.host || this.fase !== 'akhir') return;
    this.fase = 'lobi';
    this.game = null;
    this.pemain = this.pemain.filter(p => p.id === 'host' || p.bot || Jaringan.koneksi[p.id]);
    this.siaran({ t: 'kembali' });
    this.siarLobi();
  },

  // ---------- Semua pemain (termasuk host) ----------
  terima(m) {
    switch (m.t) {
      case 'lobi': UI.tampilLobi(m, this.saya.host); break;
      case 'mulai': UI.mulaiPermainan(m); break;
      case 'papan': UI.papan(m); break;
      case 'diterima': UI.diterima(); break;
      case 'hasil': UI.hasil(m); break;
      case 'ditolak': if (m.fatal) UI.keluar(m.alasan); else UI.ketKirim(m.alasan); break;
      case 'chat': UI.chat(m.dari, m.teks); break;
      case 'akhir': UI.akhir(m, this.saya.host); break;
      case 'kembali': break; // layar lobi ditampilkan oleh pesan 'lobi' yang menyusul
    }
  },

  kirim() {
    if (!UI.siapKirim()) return;
    const m = { t: 'kirim', angka: UI.pilihAngka, slot: UI.slotKirim() };
    UI.kirimDimulai();
    if (this.saya.host) this.hostKirim('host', m);
    else Jaringan.kirimKeHost(m);
  },

  kirimChat() {
    const input = $('in-chat');
    const teks = input.value.trim();
    if (!teks) return;
    input.value = '';
    if (this.saya.host) this.siarChat('host', teks);
    else Jaringan.kirimKeHost({ t: 'chat', teks });
  }
};

window.addEventListener('load', () => {
  UI.init();
  $('btn-buat').onclick = () => App.buatRoom();
  $('btn-gabung').onclick = () => App.gabungRoom();
  $('btn-salin').onclick = () => UI.salinKode();
  $('btn-bot').onclick = () => App.tambahBot();
  $('btn-mulai').onclick = () => App.mulai();
  $('btn-kirim').onclick = () => App.kirim();
  $('btn-chat').onclick = () => App.kirimChat();
  $('btn-ulang').onclick = () => App.ulang();
  $('in-chat').addEventListener('keydown', (e) => { if (e.key === 'Enter') App.kirimChat(); });
  $('in-kode').addEventListener('keydown', (e) => { if (e.key === 'Enter') App.gabungRoom(); });
});