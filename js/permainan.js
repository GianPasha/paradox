// State permainan, hanya hidup di sisi host
class Permainan {
  constructor(n) {
    this.n = n;
    const s = buatSoal(n);
    this.sol = s.sol;
    this.urutan = s.urutan;
    this.aturan = s.aturan;
    this.petunjuk = s.petunjuk;
    this.tujuan = s.tujuan;
    this.percobaan = 1;
    this.resetPercobaan();
  }

  resetPercobaan() {
    this.kiriman = new Array(this.n).fill(null);
    this.slotDipakai = new Set();
  }

  infoPapan() {
    return { n: this.n, petunjuk: this.petunjuk.map(p => p.teks()), maks: MAKS_PERCOBAAN };
  }

  infoPemain(i) {
    const boleh = [];
    for (let a = MIN_ANGKA; a <= MAKS_ANGKA; a++) if (this.aturan[i].cek(a)) boleh.push(a);
    return { aturan: this.aturan[i].teks(), tujuan: this.tujuan[i].teks(),
             poin: this.tujuan[i].poin, angkaBoleh: boleh };
  }

    sudahKirim(i) { return this.kiriman[i] !== null; }
    jumlahKirim() { return this.kiriman.filter(k => k !== null).length; }
    papanSaatIni() {
    const s = new Array(this.n).fill(null);
    this.kiriman.forEach(k => { if (k) s[k.slot] = k.angka; });
    return s;
  }
    semuaKirim() { return this.jumlahKirim() === this.n; }

    kirim(i, angka, slot) {
        if (this.sudahKirim(i)) return { ok: false, alasan: 'Kamu sudah mengirim di percobaan ini.' };
        if (!Number.isInteger(angka) || angka < MIN_ANGKA || angka > MAKS_ANGKA)
        return { ok: false, alasan: 'Angka tidak valid.' };
        if (!this.aturan[i].cek(angka)) return { ok: false, alasan: 'Angka itu melanggar aturanmu.' };
        if (!Number.isInteger(slot) || slot < 0 || slot >= this.n)
        return { ok: false, alasan: 'Slot tidak valid.' };
        if (this.slotDipakai.has(slot))
        return { ok: false, alasan: `Slot ${slot + 1} sudah diambil pemain lain, pilih slot lain.` };
        this.kiriman[i] = { angka, slot };
        this.slotDipakai.add(slot);
        return { ok: true };
    }

  // Bot: 60% menaruh jawaban yang benar, sisanya angka valid di slot acak
  kirimBot(i) {
    const slotAsli = this.urutan[i];
    let angka, slot;
    if (Math.random() < 0.6 && !this.slotDipakai.has(slotAsli)) {
      angka = this.sol[slotAsli];
      slot = slotAsli;
    } else {
      const boleh = [];
      for (let a = MIN_ANGKA; a <= MAKS_ANGKA; a++) if (this.aturan[i].cek(a)) boleh.push(a);
      const bebas = [...Array(this.n).keys()].filter(s => !this.slotDipakai.has(s));
      angka = pilih(boleh);
      slot = pilih(bebas);
    }
    this.kirim(i, angka, slot);
  }

  evaluasi() {
    const slot = new Array(this.n);
    this.kiriman.forEach(k => { slot[k.slot] = k.angka; });
    const tanda = this.petunjuk.map(p => p.cek(slot));
    const info = this.petunjuk.map(p => p.info(slot));
    const menang = tanda.every(t => t);
    const selesai = menang || this.percobaan >= MAKS_PERCOBAAN;
    const hasil = { percobaan: this.percobaan, slot, tanda, info, menang, selesai, maks: MAKS_PERCOBAAN };
    if (!selesai) { this.percobaan++; this.resetPercobaan(); }
    return hasil;
  }

  hitungSkor(pemain, slot, menang, percobaan) {
    const dasar = menang ? Math.max(2, 12 - 2 * (percobaan - 1)) : 0;
    return pemain.map((p, i) => {
      const terpenuhi = this.tujuan[i].cek(slot);
      return {
        nama: p.nama,
        angka: this.kiriman[i].angka,
        slot: this.kiriman[i].slot + 1,
        tujuan: this.tujuan[i].teks(),
        terpenuhi,
        dasar,
        bonus: menang && terpenuhi ? this.tujuan[i].poin : 0
      };
    });
  }
}