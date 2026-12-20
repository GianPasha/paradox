// Pembungkus MQTT lewat WebSocket (broker publik gratis).
// Tidak memakai WebRTC, jadi tidak terkena masalah NAT/firewall antar perangkat.
const KODE_HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const NS = 'paradox-v1';
const BROKER = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://mqtt.eclipseprojects.io/mqtt',
  'wss://broker.hivemq.com:8884/mqtt'
];

function acakTeks(n, huruf) {
  let s = '';
  for (let i = 0; i < n; i++) s += huruf[Math.floor(Math.random() * huruf.length)];
  return s;
}
function buatKode() { return acakTeks(4, KODE_HURUF); }
function buatId() { return acakTeks(10, 'abcdefghijklmnopqrstuvwxyz0123456789'); }

// Coba broker satu per satu sampai ada yang tersambung
function sambungBroker(opsi, berhasil, gagal) {
  let i = 0;
  const coba = () => {
    if (i >= BROKER.length) { gagal(); return; }
    const url = BROKER[i++];
    const c = mqtt.connect(url, { ...opsi, connectTimeout: 7000 });
    let sudah = false;
    const onErr = () => pindah();
    const onClose = () => pindah();
    const batas = setTimeout(() => pindah(), 8000);
    const pindah = () => {
      if (sudah) return;
      sudah = true;
      clearTimeout(batas);
      c.off('error', onErr);
      c.off('close', onClose);
      c.on('error', () => {});
      try { c.end(true); } catch (e) { /* abaikan */ }
      coba();
    };
    c.once('connect', () => {
      if (sudah) return;
      sudah = true;
      clearTimeout(batas);
      c.off('error', onErr);
      c.off('close', onClose);
      console.log('Broker:', url);
      berhasil(c);
    });
    c.on('error', onErr);
    c.on('close', onClose);
  };
  coba();
}

const Jaringan = {
  client: null,
  dasar: '',
  id: null,
  koneksi: {},            // host: id pemain yang aktif
  _terlihat: new Set(),   // pembuang pesan ganda (QoS 1 bisa mengirim dua kali)

  _baru(env) {
    if (!env || !env.i || this._terlihat.has(env.i)) return false;
    this._terlihat.add(env.i);
    if (this._terlihat.size > 400) this._terlihat.delete(this._terlihat.values().next().value);
    return true;
  },
  _baca(payload) { try { return JSON.parse(payload.toString()); } catch (e) { return null; } },
  _kirim(topik, env) {
    if (this.client && this.client.connected)
      this.client.publish(topik, JSON.stringify(env), { qos: 1 });
  },
  _tutup() { try { if (this.client) this.client.end(true); } catch (e) { /* abaikan */ } },

  // ---------- Host ----------
  jadiHost(kapanSiap, saatPesan, saatPutus, saatGalat) {
    const kode = buatKode();
    const dasar = `${NS}/${kode}`;
    this.dasar = dasar;
    sambungBroker(
      {
        clientId: 'ph-' + buatId(), clean: true, keepalive: 15,
        // Kalau host hilang mendadak, broker memberi tahu semua pemain
        will: { topic: dasar + '/all', qos: 1,
                payload: JSON.stringify({ i: buatId(), m: { t: '_hostputus' } }) }
      },
      (c) => {
        this.client = c;
        c.on('message', (topik, payload) => {
          const env = this._baca(payload);
          if (topik !== dasar + '/h' || !this._baru(env)) return;
          const id = env.dari;
          if (env.m && env.m.t === '_putus') { delete this.koneksi[id]; saatPutus(id); return; }
          this.koneksi[id] = true;
          saatPesan(id, env.m);
        });
        c.subscribe(dasar + '/h', { qos: 1 }, (err) => {
          if (err) saatGalat({ type: 'subscribe' }); else kapanSiap(kode);
        });
      },
      () => saatGalat({ type: 'broker' })
    );
  },

  // ---------- Pemain ----------
  gabung(kode, status, kapanTerhubung, saatPesan, saatPutus, saatGalat) {
    const dasar = `${NS}/${kode.toUpperCase()}`;
    const id = buatId();
    this.dasar = dasar;
    this.id = id;
    status('Menghubungi server...');
    sambungBroker(
      {
        clientId: 'pc-' + id, clean: true, keepalive: 15,
        // Kalau pemain hilang mendadak, host diberi tahu
        will: { topic: dasar + '/h', qos: 1,
                payload: JSON.stringify({ i: buatId(), dari: id, m: { t: '_putus' } }) }
      },
      (c) => {
        this.client = c;
        let sapa = null;
        c.on('message', (topik, payload) => {
          const env = this._baca(payload);
          if (!this._baru(env)) return;
          if (sapa) { clearTimeout(sapa); sapa = null; }
          if (env.m && env.m.t === '_hostputus') { saatPutus(); return; }
          saatPesan(env.m);
        });
        status('Mencari room...');
        c.subscribe([dasar + '/all', dasar + '/c/' + id], { qos: 1 }, (err) => {
          if (err) { this._tutup(); saatGalat({ type: 'subscribe' }); return; }
          kapanTerhubung();   // main.js mengirim pesan 'gabung' di sini
          sapa = setTimeout(() => { this._tutup(); saatGalat({ type: 'peer-unavailable' }); }, 8000);
        });
      },
      () => saatGalat({ type: 'broker' })
    );
  },

  kirimKeHost(m) { this._kirim(this.dasar + '/h', { i: buatId(), dari: this.id, m }); },
  kirimKe(id, m) { this._kirim(this.dasar + '/c/' + id, { i: buatId(), m }); },
  siaran(m) { this._kirim(this.dasar + '/all', { i: buatId(), m }); }
};
