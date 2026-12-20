const $ = (id) => document.getElementById(id);
function el(tag, teks = '', kelas = '') {
  const e = document.createElement(tag);
  if (teks !== '') e.textContent = teks;   // textContent: aman dari injeksi HTML
  if (kelas) e.className = kelas;
  return e;
}
const VIEW = ['v-masuk', 'v-lobi', 'v-main', 'v-akhir'];
const warna = (i) => `hsl(${(i * 57 + 230) % 360} 42% 40%)`;

function chip(nama, i, ekstra = '', sudah = null) {
  const li = el('li', '', 'chip' + (sudah ? ' sudah' : ''));
  const av = el('span', (nama[0] || '?').toUpperCase(), 'avatar');
  av.style.background = warna(i);
  li.appendChild(av);
  li.appendChild(el('span', nama + ekstra));
  if (sudah !== null) {
    li.appendChild(el('span', '', 'status'));
    li.title = sudah ? 'Sudah mengunci' : 'Menunggu';
  }
  return li;
}

const UI = {
  kode: '',
  n: 0, maks: 5,
  angkaBoleh: [],
  slotTerisi: [],
  pilihAngka: null, pilihSlot: null,
  terkunciSaya: false, slotSaya: null, sedangKirim: false,
  riwayat: [],
  aktif: false,

  init() {
    $('papan').addEventListener('click', (e) => {
      const b = e.target.closest('.slot');
      if (b) this.klikSlot(Number(b.dataset.i));
    });
    $('pad').addEventListener('click', (e) => {
      const b = e.target.closest('.key');
      if (b && !b.disabled) this.klikAngka(Number(b.dataset.a));
    });
    document.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      if (!this.aktif || tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (/^[1-9]$/.test(e.key)) this.klikAngka(Number(e.key));
      else if (e.key === 'Enter' && tag !== 'BUTTON') App.kirim();
    });
  },

  tampil(id) { VIEW.forEach(v => $(v).classList.toggle('tersembunyi', v !== id)); },

  // ---------- Masuk & lobi ----------
  namaInput() { return ($('in-nama').value.trim() || 'Pemain').slice(0, 12); },
  kodeInput() { return $('in-kode').value.trim().toUpperCase(); },
  pesanMasuk(t) { $('pesan-masuk').textContent = t; },
  keluar(t) {
    this.aktif = false;
    this.tampil('v-masuk');
    this.pesanMasuk(t);
    $('info-room').textContent = '';
  },

  setKode(k) {
    this.kode = k;
    const w = $('kode-ubin');
    w.innerHTML = '';
    k.split('').forEach(c => w.appendChild(el('span', c, 'ubin')));
    $('info-room').textContent = 'Room ' + k;
  },
  salinKode() {
    const b = $('btn-salin');
    const ok = () => { b.textContent = 'Tersalin'; setTimeout(() => { b.textContent = 'Salin'; }, 1500); };
    const manual = () => window.prompt('Salin kode ini:', this.kode);
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(this.kode).then(ok, manual);
    else manual();
  },

  tampilLobi(m, host) {
    this.aktif = false;
    this.tampil('v-lobi');
    const ul = $('daftar-pemain');
    ul.innerHTML = '';
    m.pemain.forEach((p, i) =>
      ul.appendChild(chip(p.nama, i, (p.host ? ' · host' : '') + (p.bot ? ' · bot' : ''))));
    $('kontrol-host').classList.toggle('tersembunyi', !host);
    $('ket-lobi').textContent = host
      ? `Pemain: ${m.pemain.length} (minimal ${MIN_PEMAIN}, maksimal ${MAKS_PEMAIN}).`
      : 'Menunggu host memulai permainan.';
  },

  // ---------- Permainan ----------
  resetPercobaan() {
    this.slotTerisi = new Array(this.n).fill(null);
    this.pilihAngka = null; this.pilihSlot = null;
    this.terkunciSaya = false; this.slotSaya = null; this.sedangKirim = false;
  },

  mulaiPermainan(m) {
    this.tampil('v-main');
    this.n = m.papan.n;
    this.maks = m.papan.maks;
    this.angkaBoleh = m.angkaBoleh;
    this.riwayat = [];
    this.resetPercobaan();
    this.aktif = true;

    const ul = $('petunjuk');
    ul.innerHTML = '';
    m.papan.petunjuk.forEach(t => {
      const li = el('li');
      li.appendChild(el('span', '?', 'tanda'));
      li.appendChild(el('span', t, 'isi'));
      li.appendChild(el('span', '', 'info'));
      ul.appendChild(li);
    });

    const pad = $('pad');
    pad.innerHTML = '';
    for (let a = MIN_ANGKA; a <= MAKS_ANGKA; a++) {
      const k = el('button', String(a), 'key');
      k.type = 'button';
      k.dataset.a = a;
      if (!this.angkaBoleh.includes(a)) { k.classList.add('terlarang'); k.disabled = true; }
      pad.appendChild(k);
    }

    $('aturan-saya').textContent = m.aturan;
    $('tujuan-saya').textContent = `${m.tujuan} (+${m.poin} poin jika tercapai)`;
    $('judul-petunjuk').textContent = 'Petunjuk';
    $('chat').innerHTML = '';
    $('ket-kirim').textContent = '';
    this.setPips(1);
    this.renderSlot();
    this.renderPad();
    this.renderRiwayat();
    this.updateTombol();
  },

  setPips(kini) {
    const p = $('pips');
    p.innerHTML = '';
    for (let i = 1; i <= this.maks; i++)
      p.appendChild(el('span', '', 'pip' + (i < kini ? ' pakai' : i === kini ? ' kini' : '')));
  },

  renderSlot(baru = []) {
    const p = $('papan');
    p.innerHTML = '';
    for (let i = 0; i < this.n; i++) {
      const v = this.slotTerisi[i];
      const terisi = v !== null && v !== undefined;
      const b = el('button', '', 'slot');
      b.type = 'button';
      b.dataset.i = i;
      b.appendChild(el('span', String(i + 1), 'no'));
      if (terisi) {
        b.classList.add('terisi');
        b.appendChild(el('span', String(v), 'nilai'));
        const milik = i === this.slotSaya;
        if (milik) b.classList.add('milikku');
        b.appendChild(el('span', milik ? 'milikmu' : 'terkunci', 'tag'));
      } else if (i === this.pilihSlot) {
        b.classList.add('dipilih');
        b.appendChild(el('span', this.pilihAngka === null ? '' : String(this.pilihAngka), 'nilai bayang'));
      } else {
        b.classList.add('kosong');
        b.appendChild(el('span', '', 'nilai'));
      }
      if (baru.includes(i)) b.classList.add('baru');
      p.appendChild(b);
    }
  },

  renderPad() {
    $('pad').classList.toggle('beku', this.terkunciSaya || !this.aktif);
    $('pad').querySelectorAll('.key').forEach(k =>
      k.classList.toggle('dipilih', Number(k.dataset.a) === this.pilihAngka));
  },

  renderRiwayat() {
    const w = $('riwayat');
    w.innerHTML = '';
    if (this.riwayat.length === 0) { w.appendChild(el('p', 'Belum ada tebakan.', 'kecil')); return; }
    this.riwayat.slice().reverse().forEach(r => {
      const row = el('div', '', 'riw');
      row.appendChild(el('span', 'P' + r.percobaan, 'no'));
      r.slot.forEach(v => row.appendChild(el('span', String(v), 'mini')));
      const benar = r.tanda.filter(t => t).length;
      row.appendChild(el('span', `${benar}/${r.tanda.length}`, 'skor' + (benar === r.tanda.length ? ' penuh' : '')));
      w.appendChild(row);
    });
  },

  siapKirim() {
    return this.aktif && !this.terkunciSaya && !this.sedangKirim &&
           this.pilihAngka !== null && this.pilihSlot !== null;
  },
  slotKirim() { return this.pilihSlot + 1; },

  updateTombol() {
    const b = $('btn-kirim');
    b.disabled = !this.siapKirim();
    if (this.terkunciSaya) b.textContent = 'Terkunci';
    else if (this.pilihAngka !== null && this.pilihSlot !== null)
      b.textContent = `Kunci ${this.pilihAngka} di slot ${this.pilihSlot + 1}`;
    else b.textContent = 'Kunci';
  },

  klikAngka(a) {
    if (!this.aktif || this.terkunciSaya || this.sedangKirim || !this.angkaBoleh.includes(a)) return;
    this.pilihAngka = a;
    $('ket-kirim').textContent = '';
    this.renderPad();
    this.renderSlot();
    this.updateTombol();
  },

  klikSlot(i) {
    if (!this.aktif || this.terkunciSaya || this.sedangKirim) return;
    const v = this.slotTerisi[i];
    if (v !== null && v !== undefined) return;
    this.pilihSlot = i;
    $('ket-kirim').textContent = '';
    this.renderSlot();
    this.updateTombol();
  },

  kirimDimulai() { this.sedangKirim = true; this.updateTombol(); },

  diterima() {
    this.sedangKirim = false;
    this.terkunciSaya = true;
    this.slotSaya = this.pilihSlot;
    this.slotTerisi[this.slotSaya] = this.pilihAngka;
    this.renderSlot([this.slotSaya]);
    this.renderPad();
    this.updateTombol();
    $('ket-kirim').textContent = 'Angkamu terkunci. Menunggu pemain lain...';
  },

  ketKirim(t) {
    this.sedangKirim = false;
    $('ket-kirim').textContent = t;
    const p = $('papan');
    p.classList.remove('goyang');
    void p.offsetWidth;
    p.classList.add('goyang');
    this.updateTombol();
  },

  // Papan siaran dari host: slot yang sudah dikunci semua pemain + status tiap pemain
  papan(m) {
    const prev = this.slotTerisi.slice();
    this.slotTerisi = m.slot.slice();
    const baru = [];
    this.slotTerisi.forEach((v, i) => {
      if (v !== null && v !== undefined && (prev[i] === null || prev[i] === undefined)) baru.push(i);
    });
    if (this.pilihSlot !== null && this.pilihSlot !== this.slotSaya &&
        this.slotTerisi[this.pilihSlot] !== null) {
      $('ket-kirim').textContent = `Slot ${this.pilihSlot + 1} baru saja diambil, pilih slot lain.`;
      this.pilihSlot = null;
    }
    this.renderSlot(baru);
    const ul = $('strip-pemain');
    ul.innerHTML = '';
    m.pemain.forEach((p, i) => ul.appendChild(chip(p.nama, i, '', p.sudah)));
    this.updateTombol();
  },

  hasil(m) {
    this.riwayat.push({ percobaan: m.percobaan, slot: m.slot.slice(), tanda: m.tanda.slice() });
    this.renderRiwayat();

    const items = $('petunjuk').children;
    m.tanda.forEach((ok, i) => {
      items[i].className = ok ? 'ok' : 'gagal';
      items[i].querySelector('.tanda').textContent = ok ? '✓' : '✗';
      items[i].querySelector('.info').textContent = m.info[i];
    });
    $('judul-petunjuk').textContent = `Petunjuk (hasil percobaan ${m.percobaan})`;

    if (m.selesai) {
      this.slotTerisi = m.slot.slice();
      this.aktif = false;
      this.setPips(m.maks + 1);
      this.renderSlot();
      this.renderPad();
      this.updateTombol();
      $('ket-kirim').textContent = '';
    } else {
      this.resetPercobaan();
      this.setPips(m.percobaan + 1);
      this.renderSlot();
      this.renderPad();
      this.updateTombol();
      $('ket-kirim').textContent = 'Percobaan baru. Diskusikan di chat, lalu kunci angkamu lagi.';
    }
  },

  chat(dari, teks) {
    const d = el('div', '', dari === null ? 'sistem' : '');
    if (dari !== null) d.appendChild(el('b', dari + ': '));
    d.appendChild(document.createTextNode(teks));
    const c = $('chat');
    c.appendChild(d);
    c.scrollTop = c.scrollHeight;
  },

  // ---------- Akhir ----------
  akhir(m, host) {
    this.aktif = false;
    this.tampil('v-akhir');
    $('judul-akhir').textContent = m.menang ? 'Paradox terpecahkan' : 'Paradox belum terpecahkan';
    $('ket-akhir').textContent = m.menang
      ? 'Poin dasar bergantung pada jumlah percobaan. Bonus datang dari tujuan pribadi.'
      : 'Semua pemain mendapat 0 poin. Ini tujuan pribadi tiap pemain.';

    const urut = urutkanMenurun(m.skor.map(s => ({ ...s, total: s.dasar + s.bonus })), s => s.total);
    const t = $('tabel-akhir');
    t.innerHTML = '';
    const kepala = el('tr');
    ['#', 'Pemain', 'Angka / slot', 'Tujuan pribadi', 'Tercapai', 'Dasar', 'Bonus', 'Total']
      .forEach(h => kepala.appendChild(el('th', h)));
    t.appendChild(kepala);

    urut.forEach((s, i) => {
      const tr = el('tr', '', m.menang && i === 0 ? 'juara' : '');
      [String(i + 1), s.nama, `${s.angka} / ${s.slot}`, s.tujuan].forEach(v => tr.appendChild(el('td', v)));
      const tdOk = el('td');
      tdOk.appendChild(el('span', s.terpenuhi ? 'Ya' : 'Tidak', 'lencana ' + (s.terpenuhi ? 'ya' : 'tidak')));
      tr.appendChild(tdOk);
      [s.dasar, s.bonus, s.total].forEach(v => tr.appendChild(el('td', String(v))));
      t.appendChild(tr);
    });

    $('solusi-akhir').textContent =
      `Salah satu solusi buatan sistem (slot 1 sampai ${m.solusi.length}): ${m.solusi.join(', ')}. ` +
      'Solusi lain bisa saja valid.';
    $('btn-ulang').classList.toggle('tersembunyi', !host);
  }
};