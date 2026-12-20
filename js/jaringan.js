// Pembungkus PeerJS (WebRTC). Room code = bagian dari ID peer host.
const KODE_HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PREFIX = 'paradox-';
function buatKode() {
  let k = '';
  for (let i = 0; i < 4; i++) k += KODE_HURUF[Math.floor(Math.random() * KODE_HURUF.length)];
  return k;
}

// Server ICE. STUN membantu menemukan alamat publik. Jaringan ketat (data seluler,
// wifi kampus) biasanya butuh TURN. Isi bagian TURN di bawah kalau sudah punya akun.
const OPSI_PEER = {
  debug: 1,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' }
      // { urls: 'turn:ALAMAT_TURN:3478', username: 'USER', credential: 'PASSWORD' }
    ]
  }
};

const Jaringan = {
  peer: null,
  koneksi: {},   // host: id pemain -> koneksi
  keHost: null,  // klien: koneksi ke host

  jadiHost(kapanSiap, saatPesan, saatPutus, saatGalat) {
    const coba = (sisa) => {
      const kode = buatKode();
      const peer = new Peer(PREFIX + kode, OPSI_PEER);
      peer.on('open', () => { this.peer = peer; kapanSiap(kode); });
      peer.on('connection', (c) => {
        console.log('Pemain masuk:', c.peer);
        this.koneksi[c.peer] = c;
        c.on('data', (m) => saatPesan(c.peer, m));
        c.on('close', () => { delete this.koneksi[c.peer]; saatPutus(c.peer); });
        c.on('error', (e) => console.warn('Koneksi pemain bermasalah:', e));
      });
      // Kalau koneksi ke server pairing putus, room tidak bisa ditemukan lagi: sambungkan ulang
      peer.on('disconnected', () => { console.warn('Putus dari server pairing, menyambung ulang...'); peer.reconnect(); });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id' && sisa > 0) { peer.destroy(); coba(sisa - 1); }
        else saatGalat(e);
      });
    };
    coba(5);
  },

  gabung(kode, status, kapanTerhubung, saatPesan, saatPutus, saatGalat) {
    let selesai = false;
    const peer = new Peer(OPSI_PEER);
    const gagal = (e) => {
      if (selesai) return;
      selesai = true;
      clearTimeout(batas);
      try { peer.destroy(); } catch (x) { /* abaikan */ }
      saatGalat(e);
    };
    const batas = setTimeout(() => gagal({ type: 'timeout' }), 20000);

    status('Menghubungi server...');
    peer.on('open', () => {
      status('Mencari room...');
      const c = peer.connect(PREFIX + kode.toUpperCase(), { reliable: true });

      c.on('open', () => {
        if (selesai) return;
        selesai = true;
        clearTimeout(batas);
        this.peer = peer;
        this.keHost = c;
        kapanTerhubung();
      });
      c.on('data', saatPesan);
      c.on('close', () => { if (this.keHost === c) saatPutus(); else gagal({ type: 'tertutup' }); });
      c.on('error', gagal);

      const pc = c.peerConnection;
      if (pc) {
        pc.addEventListener('iceconnectionstatechange', () => {
          console.log('ICE:', pc.iceConnectionState);
          if (pc.iceConnectionState === 'checking') status('Membuka koneksi ke host...');
          if (pc.iceConnectionState === 'failed') gagal({ type: 'ice-failed' });
        });
      }
    });
    peer.on('error', gagal);
  },

  kirimKeHost(m) { if (this.keHost && this.keHost.open) this.keHost.send(m); },
  kirimKe(id, m) { const c = this.koneksi[id]; if (c && c.open) c.send(m); },
  siaran(m) { Object.values(this.koneksi).forEach(c => { if (c.open) c.send(m); }); }
};