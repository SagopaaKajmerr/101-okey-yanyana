const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_, res) => {
  res.json({ status: 'ok', version: '4.6.0', aktifOdaSayisi: odalar.size, uptime: process.uptime() });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

const RENKLER = ['sari', 'mavi', 'siyah', 'kirmizi'];
const BOT_ISIMLERI = ['Bot Ahmet', 'Bot Zeynep', 'Bot Kerem', 'Bot Selin'];
const DEFAULT_TUR_SURESI_SN = 30;
const MIN_TUR_SURESI_SN = 15;
const MAX_TUR_SURESI_SN = 75;
const ACMA_BARAJI = 101;
const MIN_CIFT_SAYISI = 5;

const odalar = new Map();

function takimNoGetir(koltuk) {
  return koltuk % 2;
}

function desteOlustur() {
  const deste = [];
  for (let set = 0; set < 2; set++) {
    for (const renk of RENKLER) {
      for (let sayi = 1; sayi <= 13; sayi++) {
        deste.push({
          id: `${renk}_${sayi}_${set}`,
          renk,
          sayi,
          sahteOkey: false
        });
      }
    }
  }
  deste.push({ id: 'sahte_0', renk: 'sahte', sayi: 0, sahteOkey: true });
  deste.push({ id: 'sahte_1', renk: 'sahte', sayi: 0, sahteOkey: true });

  for (let i = deste.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deste[i], deste[j]] = [deste[j], deste[i]];
  }
  return deste;
}

function gostergeVeOkeyBelirle(deste) {
  const gostergeIdx = deste.findIndex((t) => !t.sahteOkey);
  const [gosterge] = deste.splice(gostergeIdx, 1);
  const okeySayi = (gosterge.sayi % 13) + 1;
  return {
    gosterge,
    okey: { renk: gosterge.renk, sayi: okeySayi }
  };
}

function gercekOkeyMi(tas, okey) {
  return !tas.sahteOkey && tas.renk === okey.renk && tas.sayi === okey.sayi;
}

function efektifTas(tas, okey) {
  if (tas.sahteOkey) {
    return { renk: okey.renk, sayi: okey.sayi };
  }
  return { renk: tas.renk, sayi: tas.sayi };
}

// Resmi 101 Kuralları III.1: 12-13-1 şeklinde döngüsel per yapılamaz! (start + L - 1 <= 13)
function seriCozumle(taslar, okey) {
  const L = taslar.length;
  if (L < 3 || L > 13) return { gecerli: false };

  const normalTaslar = taslar.filter((t) => !gercekOkeyMi(t, okey));
  if (normalTaslar.length === 0) return { gecerli: false };

  const hedefRenk = efektifTas(normalTaslar[0], okey).renk;
  for (const t of normalTaslar) {
    if (efektifTas(t, okey).renk !== hedefRenk) {
      return { gecerli: false };
    }
  }

  function dizilimKontrol(siraliDizi) {
    for (let start = 1; start + L - 1 <= 13; start++) {
      let uyumlu = true;
      let puan = 0;
      const cozulmusTaslar = [];

      for (let i = 0; i < L; i++) {
        const beklenenSayi = start + i;
        const tas = siraliDizi[i];

        if (gercekOkeyMi(tas, okey)) {
          puan += beklenenSayi;
          cozulmusTaslar.push({
            tas,
            okeyMi: true,
            temsilRenk: hedefRenk,
            temsilSayi: beklenenSayi
          });
        } else {
          const ef = efektifTas(tas, okey);
          if (ef.sayi !== beklenenSayi) {
            uyumlu = false;
            break;
          }
          puan += beklenenSayi;
          cozulmusTaslar.push({
            tas,
            okeyMi: false,
            temsilRenk: hedefRenk,
            temsilSayi: beklenenSayi
          });
        }
      }

      if (uyumlu) {
        return {
          gecerli: true,
          tip: 'seri',
          puan,
          renk: hedefRenk,
          taslar: siraliDizi,
          cozulmusTaslar
        };
      }
    }
    return null;
  }

  const dogrudan = dizilimKontrol(taslar);
  if (dogrudan) return dogrudan;

  const okeyler = taslar.filter((t) => gercekOkeyMi(t, okey));
  for (let start = 1; start + L - 1 <= 13; start++) {
    const beklenenSet = [];
    for (let i = 0; i < L; i++) {
      beklenenSet.push(start + i);
    }

    const kullanilanNorm = new Set();
    const adayDizi = [];
    let okeyIdx = 0;
    let basarili = true;

    for (const beklenenSayi of beklenenSet) {
      const normIdx = normalTaslar.findIndex(
        (t, idx) => !kullanilanNorm.has(idx) && efektifTas(t, okey).sayi === beklenenSayi
      );
      if (normIdx !== -1) {
        kullanilanNorm.add(normIdx);
        adayDizi.push(normalTaslar[normIdx]);
      } else if (okeyIdx < okeyler.length) {
        adayDizi.push(okeyler[okeyIdx++]);
      } else {
        basarili = false;
        break;
      }
    }

    if (basarili && kullanilanNorm.size === normalTaslar.length && okeyIdx === okeyler.length) {
      const sonuc = dizilimKontrol(adayDizi);
      if (sonuc) return sonuc;
    }
  }

  return { gecerli: false };
}

function grupCozumle(taslar, okey) {
  const L = taslar.length;
  if (L < 3 || L > 4) return { gecerli: false };

  const normalTaslar = taslar.filter((t) => !gercekOkeyMi(t, okey));
  if (normalTaslar.length === 0) return { gecerli: false };

  const hedefSayi = efektifTas(normalTaslar[0], okey).sayi;
  const kullanilanRenkler = new Set();

  for (const t of normalTaslar) {
    const ef = efektifTas(t, okey);
    if (ef.sayi !== hedefSayi) return { gecerli: false };
    if (kullanilanRenkler.has(ef.renk)) return { gecerli: false };
    kullanilanRenkler.add(ef.renk);
  }

  const bosRenkler = RENKLER.filter((r) => !kullanilanRenkler.has(r));
  let bosRenkIdx = 0;

  const cozulmusTaslar = taslar.map((tas) => {
    if (gercekOkeyMi(tas, okey)) {
      const atananRenk = bosRenkler[bosRenkIdx++];
      return {
        tas,
        okeyMi: true,
        temsilRenk: atananRenk,
        temsilSayi: hedefSayi
      };
    }
    const ef = efektifTas(tas, okey);
    return {
      tas,
      okeyMi: false,
      temsilRenk: ef.renk,
      temsilSayi: hedefSayi
    };
  });

  return {
    gecerli: true,
    tip: 'grup',
    puan: hedefSayi * L,
    sayi: hedefSayi,
    taslar,
    cozulmusTaslar
  };
}

function perCozumle(taslar, okey) {
  const seri = seriCozumle(taslar, okey);
  if (seri.gecerli) return seri;
  const grup = grupCozumle(taslar, okey);
  if (grup.gecerli) return grup;
  return { gecerli: false };
}

function ciftCozumle(taslar, okey) {
  if (taslar.length !== 2) return { gecerli: false };
  const [t1, t2] = taslar;
  const o1 = gercekOkeyMi(t1, okey);
  const o2 = gercekOkeyMi(t2, okey);

  if (o1 && o2) return { gecerli: false };

  const ef1 = efektifTas(t1, okey);
  const ef2 = efektifTas(t2, okey);

  if (!o1 && !o2) {
    if (ef1.renk !== ef2.renk || ef1.sayi !== ef2.sayi) return { gecerli: false };
    return {
      gecerli: true,
      tip: 'cift',
      puan: ef1.sayi * 2,
      taslar,
      cozulmusTaslar: [
        { tas: t1, okeyMi: false, temsilRenk: ef1.renk, temsilSayi: ef1.sayi },
        { tas: t2, okeyMi: false, temsilRenk: ef2.renk, temsilSayi: ef2.sayi }
      ]
    };
  }

  const normalEf = o1 ? ef2 : ef1;
  return {
    gecerli: true,
    tip: 'cift',
    puan: normalEf.sayi * 2,
    taslar,
    cozulmusTaslar: [
      { tas: t1, okeyMi: o1, temsilRenk: normalEf.renk, temsilSayi: normalEf.sayi },
      { tas: t2, okeyMi: o2, temsilRenk: normalEf.renk, temsilSayi: normalEf.sayi }
    ]
  };
}

const RENK_ETIKETLERI = {
  sari: 'Sarı',
  mavi: 'Mavi',
  siyah: 'Siyah',
  kirmizi: 'Kırmızı',
  sahte: 'Sahte Okey'
};

function tasAdiGetir(tas, okey) {
  if (!tas) return '';
  if (tas.sahteOkey) {
    return okey ? `Sahte Okey (${RENK_ETIKETLERI[okey.renk]} ${okey.sayi})` : 'Sahte Okey';
  }
  return `${RENK_ETIKETLERI[tas.renk] || tas.renk} ${tas.sayi}`;
}

function tasIslekMi(oda, tas) {
  if (!oda || !tas || !oda.okey || !Array.isArray(oda.yerdekiPerler) || oda.yerdekiPerler.length === 0) {
    return false;
  }
  const okey = oda.okey;
  const ef = efektifTas(tas, okey);
  const gercekOkey = gercekOkeyMi(tas, okey);

  for (const per of oda.yerdekiPerler) {
    // 1. Yerdeki herhangi bir perdeki (seri, grup veya çift) gerçek okeyin yerine geçebiliyorsa işlektir
    if (!gercekOkey) {
      const okeyCalinabilir = per.cozulmusTaslar.some(
        (slot) => slot.okeyMi && slot.temsilRenk === ef.renk && slot.temsilSayi === ef.sayi
      );
      if (okeyCalinabilir) return true;
    }

    // 2. Açık seri perin başına veya sonuna işlenebiliyorsa işlektir
    if (per.tip === 'seri') {
      if (seriCozumle([tas, ...per.taslar], okey).gecerli || seriCozumle([...per.taslar, tas], okey).gecerli) {
        return true;
      }
    }

    // 3. Açık grup pere işlenebiliyorsa işlektir
    if (per.tip === 'grup') {
      if (grupCozumle([...per.taslar, tas], okey).gecerli) {
        return true;
      }
    }
  }

  return false;
}

function anlikCezaUygula(oda, hedefKoltuk, puan, sebep, mesaj) {
  const hedef = oda.koltuklar[hedefKoltuk];
  if (!hedef || !puan) return;

  hedef.toplamCeza += puan;
  hedef.elAnlikCeza = (hedef.elAnlikCeza || 0) + puan;
  if (!Array.isArray(oda.anlikCezalar)) oda.anlikCezalar = [];
  const kayit = {
    id: `ceza_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    koltuk: hedefKoltuk,
    takim: takimNoGetir(hedefKoltuk),
    ad: hedef.ad,
    puan,
    sebep,
    mesaj
  };
  oda.anlikCezalar.push(kayit);

  io.to(oda.odaKodu).emit('ceza_oldu', kayit);
  io.to(oda.odaKodu).emit('sohbet_geldi', {
    sistem: true,
    mesaj
  });
}

function okeyCalmaCezasiKontrol(oda, calanKoltuk, hedefPer, okeySlotIdx) {
  if (!oda || !oda.ekstraCezali || !hedefPer) return;
  const slot = hedefPer.cozulmusTaslar[okeySlotIdx];
  const okeySahipKoltuk =
    slot && typeof slot.okeySahipKoltuk === 'number' ? slot.okeySahipKoltuk : hedefPer.sahipKoltuk;

  if (typeof okeySahipKoltuk !== 'number' || okeySahipKoltuk === calanKoltuk) return;

  // Eşli modda eşinin okeyini yerden alıyorsa ceza yazılmaz
  if (oda.oyunModu === 'esli' && takimNoGetir(okeySahipKoltuk) === takimNoGetir(calanKoltuk)) {
    return;
  }

  const calanAd = oda.koltuklar[calanKoltuk]?.ad || 'Oyuncu';
  const sahipAd = oda.koltuklar[okeySahipKoltuk]?.ad || 'Oyuncu';
  anlikCezaUygula(
    oda,
    okeySahipKoltuk,
    101,
    'Okey Çalındı',
    `⚡ ${calanAd}, ${sahipAd}'in yerdeki okeyini aldı! (${sahipAd} +101 Ceza)`
  );
}

function botEnIyiPerleriBul(el, okey) {
  const normaller = el.filter((t) => !gercekOkeyMi(t, okey));
  const okeyler = el.filter((t) => gercekOkeyMi(t, okey));
  const adayPerler = [];

  const sayiyaGore = new Map();
  for (const t of normaller) {
    const ef = efektifTas(t, okey);
    if (!sayiyaGore.has(ef.sayi)) sayiyaGore.set(ef.sayi, new Map());
    if (!sayiyaGore.get(ef.sayi).has(ef.renk)) {
      sayiyaGore.get(ef.sayi).set(ef.renk, t);
    }
  }
  for (const [, renkMap] of sayiyaGore.entries()) {
    const grupTaslar = Array.from(renkMap.values());
    if (grupTaslar.length >= 3) {
      const res = grupCozumle(grupTaslar, okey);
      if (res.gecerli) adayPerler.push(res);
    } else if (grupTaslar.length === 2 && okeyler.length > 0) {
      const res = grupCozumle([...grupTaslar, okeyler[0]], okey);
      if (res.gecerli) adayPerler.push(res);
    }
  }

  for (const renk of RENKLER) {
    const rengeGore = new Map();
    for (const t of normaller) {
      const ef = efektifTas(t, okey);
      if (ef.renk === renk && !rengeGore.has(ef.sayi)) {
        rengeGore.set(ef.sayi, t);
      }
    }
    for (let start = 1; start <= 11; start++) {
      const zincir = [];
      let okeyKullanildi = 0;
      for (let s = start; s <= 13; s++) {
        if (rengeGore.has(s)) {
          zincir.push(rengeGore.get(s));
        } else if (okeyKullanildi < okeyler.length && zincir.length > 0) {
          zincir.push(okeyler[okeyKullanildi++]);
        } else {
          break;
        }
        if (zincir.length >= 3) {
          const res = seriCozumle([...zincir], okey);
          if (res.gecerli) adayPerler.push(res);
        }
      }
    }
  }

  adayPerler.sort((a, b) => b.puan - a.puan);
  const kullanilanIdler = new Set();
  const secilenPerler = [];
  let toplamPuan = 0;

  for (const per of adayPerler) {
    const cakisiyor = per.taslar.some((t) => kullanilanIdler.has(t.id));
    if (!cakisiyor && kullanilanIdler.size + per.taslar.length < el.length) {
      per.taslar.forEach((t) => kullanilanIdler.add(t.id));
      secilenPerler.push(per);
      toplamPuan += per.puan;
    }
  }

  return { secilenPerler, toplamPuan, kullanilanIdler };
}

function botAtilacakTasiSec(el, okey, oda = null) {
  const okeyOlmayanlar = el.filter((t) => !gercekOkeyMi(t, okey));
  const islekOlmayanlar = oda ? okeyOlmayanlar.filter((t) => !tasIslekMi(oda, t)) : okeyOlmayanlar;
  const havuz = islekOlmayanlar.length > 0 ? islekOlmayanlar : (okeyOlmayanlar.length > 0 ? okeyOlmayanlar : el);

  let enZayifTas = havuz[0];
  let enDusukSkor = Infinity;

  for (const tas of havuz) {
    const ef = efektifTas(tas, okey);
    let baglantiSkoru = 0;
    for (const diger of el) {
      if (diger.id === tas.id) continue;
      const dEf = efektifTas(diger, okey);
      if (dEf.sayi === ef.sayi && dEf.renk !== ef.renk) baglantiSkoru += 3;
      if (dEf.renk === ef.renk && Math.abs(dEf.sayi - ef.sayi) === 1) baglantiSkoru += 4;
      if (dEf.renk === ef.renk && Math.abs(dEf.sayi - ef.sayi) === 2) baglantiSkoru += 1;
    }
    if (baglantiSkoru < enDusukSkor) {
      enDusukSkor = baglantiSkoru;
      enZayifTas = tas;
    }
  }
  return enZayifTas;
}

function masaDurumuYayinla(oda) {
  const takimSkorlari = [
    (oda.koltuklar[0]?.toplamCeza || 0) + (oda.koltuklar[2]?.toplamCeza || 0),
    (oda.koltuklar[1]?.toplamCeza || 0) + (oda.koltuklar[3]?.toplamCeza || 0)
  ];

  oda.koltuklar.forEach((oyuncu) => {
    if (!oyuncu || !oyuncu.socketId) return;

    const gorunum = {
      odaKodu: oda.odaKodu,
      durum: oda.durum,
      oyunModu: oda.oyunModu,
      katlamali: Boolean(oda.katlamali),
      ekstraCezali: Boolean(oda.ekstraCezali),
      guncelAcmaBaraji: oda.katlamali ? (oda.guncelAcmaBaraji || ACMA_BARAJI) : ACMA_BARAJI,
      guncelCiftBaraji: oda.katlamali ? (oda.guncelCiftBaraji || MIN_CIFT_SAYISI) : MIN_CIFT_SAYISI,
      sonAcanKoltuk: typeof oda.sonAcanKoltuk === 'number' ? oda.sonAcanKoltuk : null,
      sonCiftAcanKoltuk: typeof oda.sonCiftAcanKoltuk === 'number' ? oda.sonCiftAcanKoltuk : null,
      turSuresiSn: oda.turSuresiSn,
      anlikCezalar: oda.anlikCezalar || [],
      kurucuKoltuk: oda.kurucuKoltuk,
      elSayisi: oda.elSayisi,
      siraKoltuk: oda.siraKoltuk,
      turAsamasi: oda.turAsamasi,
      turBitisZamani: oda.turBitisZamani,
      kalanDeste: oda.deste.length,
      gosterge: oda.gosterge,
      okey: oda.okey,
      takimSkorlari,
      yerdekiPerler: oda.yerdekiPerler.map((p) => ({
        id: p.id,
        sahipKoltuk: p.sahipKoltuk,
        sahipAd: oda.koltuklar[p.sahipKoltuk]?.ad || '',
        tip: p.tip,
        cozulmusTaslar: p.cozulmusTaslar
      })),
      sonSonuc: oda.sonSonuc,
      skorGecmisi: oda.skorGecmisi,
      benimKoltuk: oyuncu.koltuk,
      benimElim: oyuncu.el,
      yandanAlinanTasId: oyuncu.yandanAlinanTasId,
      koltuklar: oda.koltuklar.map((o, idx) =>
        o
          ? {
              koltuk: idx,
              takim: takimNoGetir(idx),
              ad: o.ad,
              botMu: o.botMu,
              bagli: o.bagli,
              tasSayisi: o.el.length,
              acmisMi: o.acmisMi,
              ciftActi: o.ciftActi,
              elAnlikCeza: o.elAnlikCeza || 0,
              toplamCeza: o.toplamCeza,
              atilanTaslar: o.atilanTaslar
            }
          : null
      )
    };

    io.to(oyuncu.socketId).emit('masa_durumu', gorunum);
  });
}

function turSayaciniBaslat(oda) {
  if (oda.zamanlayici) {
    clearTimeout(oda.zamanlayici);
    oda.zamanlayici = null;
  }
  if (oda.durum !== 'oynuyor') return;

  const aktifOyuncu = oda.koltuklar[oda.siraKoltuk];
  if (!aktifOyuncu) return;

  if (aktifOyuncu.botMu) {
    oda.turBitisZamani = Date.now() + 1650;
    oda.zamanlayici = setTimeout(() => botHamlesiYap(oda), 1200);
    return;
  }

  oda.turBitisZamani = Date.now() + oda.turSuresiSn * 1000;
  oda.zamanlayici = setTimeout(() => {
    sureDolduOtomatikOyna(oda, aktifOyuncu.koltuk);
  }, oda.turSuresiSn * 1000);
}

function yeniElBaslat(oda) {
  const deste = desteOlustur();
  const { gosterge, okey } = gostergeVeOkeyBelirle(deste);

  oda.elSayisi += 1;
  oda.durum = 'oynuyor';
  oda.deste = deste;
  oda.gosterge = gosterge;
  oda.okey = okey;
  oda.yerdekiPerler = [];
  oda.anlikCezalar = [];
  oda.guncelAcmaBaraji = ACMA_BARAJI;
  oda.guncelCiftBaraji = MIN_CIFT_SAYISI;
  oda.sonAcanKoltuk = null;
  oda.sonCiftAcanKoltuk = null;
  oda.sonSonuc = null;
  oda.siraKoltuk = (oda.elSayisi - 1) % 4;
  oda.turAsamasi = 'atacak';

  oda.koltuklar.forEach((oyuncu, idx) => {
    const tasSayisi = idx === oda.siraKoltuk ? 22 : 21;
    oyuncu.el = oda.deste.splice(0, tasSayisi);
    oyuncu.acmisMi = false;
    oyuncu.ciftActi = false;
    oyuncu.elAnlikCeza = 0;
    oyuncu.eldenActiBuTur = false;
    oyuncu.buTurIslenenTasSayisi = 0;
    oyuncu.yandanAlinanTasId = null;
    oyuncu.yandanAlinanTas = null;
    oyuncu.yandanAlinanKoltuk = null;
    oyuncu.atilanTaslar = [];
  });

  turSayaciniBaslat(oda);
  masaDurumuYayinla(oda);
}

function eliBitir(oda, kazananKoltuk, { okeyAtti = false, ciftBitti = false, eldenBitti = false, elIptal = false } = {}) {
  if (oda.zamanlayici) {
    clearTimeout(oda.zamanlayici);
    oda.zamanlayici = null;
  }

  oda.durum = 'el_bitti';

  if (elIptal) {
    oda.sonSonuc = {
      elNo: oda.elSayisi,
      elIptal: true,
      kazananKoltuk: null,
      kazananAd: 'Tüm Oyuncular Çift Açtı (El İptal / Tekrar)',
      carpan: 1,
      anlikCezalar: [...(oda.anlikCezalar || [])],
      elDetaylari: oda.koltuklar.map((o) => ({
        koltuk: o.koltuk,
        takim: takimNoGetir(o.koltuk),
        ad: o.ad,
        elSonuPuani: 0,
        elAnlikCeza: o.elAnlikCeza || 0,
        elPuani: o.elAnlikCeza || 0,
        toplamCeza: o.toplamCeza,
        acmisMi: o.acmisMi,
        ciftActi: o.ciftActi
      })),
      takimSkorlari: [
        oda.koltuklar[0].toplamCeza + oda.koltuklar[2].toplamCeza,
        oda.koltuklar[1].toplamCeza + oda.koltuklar[3].toplamCeza
      ]
    };
    oda.skorGecmisi.push(oda.sonSonuc);
    masaDurumuYayinla(oda);
    return;
  }

  let carpan = 1;
  if (okeyAtti) carpan *= 2;
  if (ciftBitti) carpan *= 2;
  if (eldenBitti) carpan *= 2;

  const kazananTakim = kazananKoltuk !== null ? takimNoGetir(kazananKoltuk) : null;
  const elDetaylari = [];

  oda.koltuklar.forEach((o) => {
    let elSonuPuani = 0;
    const oTakim = takimNoGetir(o.koltuk);

    if (kazananKoltuk !== null && o.koltuk === kazananKoltuk) {
      elSonuPuani = -101 * carpan;
    } else if (oda.oyunModu === 'esli' && kazananKoltuk !== null && oTakim === kazananTakim) {
      elSonuPuani = 0;
    } else {
      const okeySayisiElde = o.el.filter((t) => gercekOkeyMi(t, oda.okey)).length;
      const okeyCezasi = okeySayisiElde * 101;

      if (!o.acmisMi) {
        elSonuPuani = (202 + okeyCezasi) * carpan;
      } else {
        const kalanNormalToplam = o.el.reduce((acc, t) => {
          if (gercekOkeyMi(t, oda.okey)) return acc;
          return acc + efektifTas(t, oda.okey).sayi;
        }, 0);
        const ciftCarpani = o.ciftActi ? 2 : 1;
        elSonuPuani = (kalanNormalToplam * ciftCarpani + okeyCezasi) * carpan;
      }
    }

    o.toplamCeza += elSonuPuani;
    const elAnlikCeza = o.elAnlikCeza || 0;
    elDetaylari.push({
      koltuk: o.koltuk,
      takim: oTakim,
      ad: o.ad,
      elSonuPuani,
      elAnlikCeza,
      elPuani: elSonuPuani + elAnlikCeza,
      toplamCeza: o.toplamCeza,
      acmisMi: o.acmisMi,
      ciftActi: o.ciftActi
    });
  });

  const takimSkorlari = [
    oda.koltuklar[0].toplamCeza + oda.koltuklar[2].toplamCeza,
    oda.koltuklar[1].toplamCeza + oda.koltuklar[3].toplamCeza
  ];

  oda.sonSonuc = {
    elNo: oda.elSayisi,
    elIptal: false,
    kazananKoltuk,
    kazananTakim,
    kazananAd: kazananKoltuk !== null ? oda.koltuklar[kazananKoltuk].ad : 'Ortadaki Deste Bitti',
    okeyAtti,
    ciftBitti,
    eldenBitti,
    carpan,
    anlikCezalar: [...(oda.anlikCezalar || [])],
    elDetaylari,
    takimSkorlari
  };
  oda.skorGecmisi.push(oda.sonSonuc);

  masaDurumuYayinla(oda);
}

function ortadanTasCek(oda, koltuk) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk || oda.turAsamasi !== 'cekecek') {
    return { hata: 'Şu an ortadan taş çekemezsiniz.' };
  }
  if (oda.deste.length === 0) {
    eliBitir(oda, null);
    return { ok: true };
  }

  const oyuncu = oda.koltuklar[koltuk];
  oyuncu.buTurIslenenTasSayisi = 0;
  oyuncu.eldenActiBuTur = false;

  const cekilenTas = oda.deste.pop();
  oyuncu.el.push(cekilenTas);
  oda.turAsamasi = 'atacak';

  turSayaciniBaslat(oda);
  masaDurumuYayinla(oda);
  return { ok: true, cekilenTas };
}

function yandanTasAl(oda, koltuk) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk || oda.turAsamasi !== 'cekecek') {
    return { hata: 'Şu an yandan taş alamazsınız.' };
  }

  const oyuncu = oda.koltuklar[koltuk];
  if (oyuncu.acmisMi) {
    return { hata: 'Elini açmış oyuncu yandan taş alamaz, ortadan çekmelisiniz.' };
  }

  const solKoltuk = (koltuk + 3) % 4;
  const solOyuncu = oda.koltuklar[solKoltuk];
  if (solOyuncu.atilanTaslar.length === 0) {
    return { hata: 'Sol tarafta alınabilecek atılmış taş yok.' };
  }

  oyuncu.buTurIslenenTasSayisi = 0;
  oyuncu.eldenActiBuTur = false;

  const alinanTas = solOyuncu.atilanTaslar.pop();
  oyuncu.el.push(alinanTas);
  oyuncu.yandanAlinanTasId = alinanTas.id;
  oyuncu.yandanAlinanTas = alinanTas;
  oyuncu.yandanAlinanKoltuk = solKoltuk;

  oda.turAsamasi = 'atacak';
  turSayaciniBaslat(oda);
  masaDurumuYayinla(oda);
  return { ok: true, alinanTas };
}

function yandanAlinaniGeriBirak(oda, koltuk, { otomatik = false } = {}) {
  const oyuncu = oda.koltuklar[koltuk];
  if (!oyuncu || !oyuncu.yandanAlinanTasId || oda.siraKoltuk !== koltuk) {
    return { hata: 'Geri bırakılacak yandan alınmış taş yok.' };
  }

  const idx = oyuncu.el.findIndex((t) => t.id === oyuncu.yandanAlinanTasId);
  if (idx === -1) return { hata: 'Taş elinizde bulunamadı.' };

  const [iadeTas] = oyuncu.el.splice(idx, 1);
  const solKoltuk = (koltuk + 3) % 4;
  oda.koltuklar[solKoltuk].atilanTaslar.push(iadeTas);
  oyuncu.yandanAlinanTasId = null;
  oyuncu.yandanAlinanTas = null;
  oyuncu.yandanAlinanKoltuk = null;
  oda.turAsamasi = 'cekecek';

  // Resmi 101 Kuralı III.7 & Ekstra Cezalı Mod: Yandan taş alıp açamadan geri bırakana +101 ceza
  if (oda.ekstraCezali) {
    anlikCezaUygula(
      oda,
      koltuk,
      101,
      'Yandan Taş Geri Bırakıldı',
      `⚡ ${oyuncu.ad} yandan aldığı ${tasAdiGetir(iadeTas, oda.okey)} taşını açamayıp geri bıraktı! (${oyuncu.ad} +101 Ceza)`
    );
  }

  if (!otomatik) {
    turSayaciniBaslat(oda);
  }
  masaDurumuYayinla(oda);
  return { ok: true, cezali: Boolean(oda.ekstraCezali) };
}

function elAc(oda, koltuk, { tip = 'seri', perGruplari }) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk || oda.turAsamasi !== 'atacak') {
    return { hata: 'El açmak için sıranızda olmalı ve taş çekmiş olmalısınız.' };
  }

  const oyuncu = oda.koltuklar[koltuk];
  if (!Array.isArray(perGruplari) || perGruplari.length === 0) {
    return { hata: 'Açılacak per bulunamadı.' };
  }

  if (oyuncu.acmisMi) {
    if (oyuncu.ciftActi && tip === 'seri') {
      return { hata: 'Çift açan oyuncu sonradan seri veya grup per açamaz!' };
    }
    if (!oyuncu.ciftActi && tip === 'cift') {
      return { hata: 'Seri açan oyuncu sonradan çift el açamaz!' };
    }
  }

  const kullanilanIdler = new Set();
  const onaylananPerler = [];
  let toplamPuan = 0;

  for (const idListesi of perGruplari) {
    const taslar = [];
    for (const id of idListesi) {
      if (kullanilanIdler.has(id)) return { hata: 'Aynı taş birden fazla perde kullanılamaz.' };
      const tas = oyuncu.el.find((t) => t.id === id);
      if (!tas) return { hata: 'Seçilen taşlardan biri elinizde yok.' };
      kullanilanIdler.add(id);
      taslar.push(tas);
    }

    const sonuc = tip === 'cift' ? ciftCozumle(taslar, oda.okey) : perCozumle(taslar, oda.okey);
    if (!sonuc.gecerli) {
      if (oda.ekstraCezali && !oyuncu.acmisMi) {
        anlikCezaUygula(
          oda,
          koltuk,
          101,
          'Hatalı Per Açma Denemesi',
          `⚡ ${oyuncu.ad} geçersiz per dizilimiyle el açmaya çalıştı! (${oyuncu.ad} +101 Ceza)`
        );
        masaDurumuYayinla(oda);
      }
      return { hata: 'Istakadaki gruplardan biri geçersiz dizilime sahip (12-13-1 yapılamaz).' };
    }
    toplamPuan += sonuc.puan;
    onaylananPerler.push(sonuc);
  }

  const kalanTasSayisi = oyuncu.el.length - kullanilanIdler.size;
  if (kalanTasSayisi < 1) {
    return { hata: 'Oyunu bitirebilmek için elinizde en az 1 bitiş taşı kalmalıdır!' };
  }

  if (oyuncu.yandanAlinanTasId && !kullanilanIdler.has(oyuncu.yandanAlinanTasId)) {
    return { hata: 'Yandan aldığınız taşı açtığınız perlerde kullanmak zorundasınız.' };
  }

  const ilkAcilisMi = !oyuncu.acmisMi;
  const eldenBitmeyeGidiyor = ilkAcilisMi && kalanTasSayisi === 1;

  if (ilkAcilisMi) {
    if (!eldenBitmeyeGidiyor) {
      if (tip === 'cift') {
        const gerekenCift = oda.katlamali ? (oda.guncelCiftBaraji || MIN_CIFT_SAYISI) : MIN_CIFT_SAYISI;
        if (onaylananPerler.length < gerekenCift) {
          if (oda.ekstraCezali) {
            anlikCezaUygula(
              oda,
              koltuk,
              101,
              'Yetersiz Çift Açma Denemesi',
              `⚡ ${oyuncu.ad} ${gerekenCift} çift barajının altında (${onaylananPerler.length} çift) açmaya çalıştı! (${oyuncu.ad} +101 Ceza)`
            );
            masaDurumuYayinla(oda);
          }
          return {
            hata: `Çift açmak için en az ${gerekenCift} çift gereklidir${oda.katlamali && gerekenCift > MIN_CIFT_SAYISI ? ' (Katlamalı Baraj)' : ''}.`
          };
        }
      } else {
        const gerekenBaraj = oda.katlamali ? (oda.guncelAcmaBaraji || ACMA_BARAJI) : ACMA_BARAJI;
        if (toplamPuan < gerekenBaraj) {
          if (oda.ekstraCezali) {
            anlikCezaUygula(
              oda,
              koltuk,
              101,
              'Yetersiz Puanla El Açma Denemesi',
              `⚡ ${oyuncu.ad} ${gerekenBaraj} barajının altında (${toplamPuan} puan) açmaya çalıştı! (${oyuncu.ad} +101 Ceza)`
            );
            masaDurumuYayinla(oda);
          }
          return {
            hata: `Yetersiz puan: ${toplamPuan}. Açmak için en az ${gerekenBaraj} gerekir${oda.katlamali && gerekenBaraj > ACMA_BARAJI ? ' (Katlamalı Baraj)' : ''}.`
          };
        }
      }
    }
    if (tip === 'cift') {
      oyuncu.ciftActi = true;
    }
    oyuncu.acmisMi = true;
    if (eldenBitmeyeGidiyor) {
      oyuncu.eldenActiBuTur = true;
    }

    // Katlamalı modda ilk açılış sonrası bir sonraki açılış barajını yükselt
    if (oda.katlamali && !eldenBitmeyeGidiyor) {
      if (tip === 'cift') {
        oda.guncelCiftBaraji = onaylananPerler.length + 1;
        oda.sonCiftAcanKoltuk = koltuk;
        io.to(oda.odaKodu).emit('sohbet_geldi', {
          sistem: true,
          mesaj: `📈 Katlamalı Çift Barajı: ${oyuncu.ad} ${onaylananPerler.length} çift ile açtı → Yeni çift barajı: ${oda.guncelCiftBaraji} çift!`
        });
      } else {
        oda.guncelAcmaBaraji = toplamPuan + 1;
        oda.sonAcanKoltuk = koltuk;
        io.to(oda.odaKodu).emit('sohbet_geldi', {
          sistem: true,
          mesaj: `📈 Katlamalı Baraj: ${oyuncu.ad} ${toplamPuan} puanla açtı → Yeni açılış barajı: ${oda.guncelAcmaBaraji}+`
        });
      }
    }
  }

  const alinanYandanTas = oyuncu.yandanAlinanTas;
  const alinanYandanKoltuk = oyuncu.yandanAlinanKoltuk;

  oyuncu.yandanAlinanTasId = null;
  oyuncu.yandanAlinanTas = null;
  oyuncu.yandanAlinanKoltuk = null;
  oyuncu.el = oyuncu.el.filter((t) => !kullanilanIdler.has(t.id));

  if (oda.ekstraCezali && alinanYandanTas && typeof alinanYandanKoltuk === 'number' && alinanYandanKoltuk !== koltuk) {
    const ayniTakim = oda.oyunModu === 'esli' && takimNoGetir(alinanYandanKoltuk) === takimNoGetir(koltuk);
    if (!ayniTakim) {
      const tasDegeri = efektifTas(alinanYandanTas, oda.okey).sayi;
      const carpan = tip === 'cift' ? 20 : 10;
      const cezaPuani = tasDegeri * carpan;
      const atanOyuncu = oda.koltuklar[alinanYandanKoltuk];
      if (atanOyuncu && cezaPuani > 0) {
        const acisTuru = tip === 'cift' ? 'çift' : 'seri';
        anlikCezaUygula(
          oda,
          alinanYandanKoltuk,
          cezaPuani,
          `Yandan Taşla ${tip === 'cift' ? 'Çift' : 'Seri'} Açıldı`,
          `⚡ ${oyuncu.ad}, ${atanOyuncu.ad}'in attığı ${tasAdiGetir(alinanYandanTas, oda.okey)} ile ${acisTuru} açtı! (${atanOyuncu.ad} +${cezaPuani} Ceza)`
        );
      }
    }
  }

  onaylananPerler.forEach((per, idx) => {
    const cozulmus = per.cozulmusTaslar.map((s) =>
      s.okeyMi ? { ...s, okeySahipKoltuk: koltuk } : s
    );
    oda.yerdekiPerler.push({
      id: `per_${Date.now()}_${koltuk}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      sahipKoltuk: koltuk,
      tip: per.tip,
      taslar: per.taslar,
      cozulmusTaslar: cozulmus
    });
  });

  if (oda.koltuklar.every((o) => o.ciftActi)) {
    eliBitir(oda, null, { elIptal: true });
    return { ok: true };
  }

  masaDurumuYayinla(oda);
  return {
    ok: true,
    toplamPuan,
    eldenBitmeyeGidiyor,
    yeniBaraj: oda.katlamali ? oda.guncelAcmaBaraji : ACMA_BARAJI,
    yeniCiftBaraji: oda.katlamali ? oda.guncelCiftBaraji : MIN_CIFT_SAYISI
  };
}

function tasIsle(oda, koltuk, { tasId, hedefPerId, yon = 'son', ciftAlani = false }) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk || oda.turAsamasi !== 'atacak') {
    return { hata: 'Taş işlemek için sıranızda olmalı ve taş çekmiş olmalısınız.' };
  }

  const oyuncu = oda.koltuklar[koltuk];
  if (!oyuncu.acmisMi) {
    return { hata: 'Masaya taş işlemek için önce kendi elinizi açmalısınız.' };
  }

  if (oyuncu.ciftActi && oyuncu.buTurIslenenTasSayisi >= 2) {
    return { hata: 'Çift açan oyuncu bir turda en fazla 2 taş işleyebilir.' };
  }

  const tasIdx = oyuncu.el.findIndex((t) => t.id === tasId);
  if (tasIdx === -1) return { hata: 'Taş elinizde bulunamadı.' };

  const islenecekTas = oyuncu.el[tasIdx];
  const ef = efektifTas(islenecekTas, oda.okey);
  const yerdekiCiftler = oda.yerdekiPerler.filter((p) => p.tip === 'cift');
  const hedefPer = hedefPerId ? oda.yerdekiPerler.find((p) => p.id === hedefPerId) : null;

  if (ciftAlani || (hedefPer && hedefPer.tip === 'cift')) {
    const ciftAcanVar = oda.koltuklar.some((o) => o.ciftActi);
    if (!ciftAcanVar || yerdekiCiftler.length === 0) {
      return { hata: 'Masada çift açan kimse olmadığı için çift işlenemez.' };
    }

    if (!gercekOkeyMi(islenecekTas, oda.okey)) {
      const adayCiftler = hedefPer && hedefPer.tip === 'cift' ? [hedefPer, ...yerdekiCiftler] : yerdekiCiftler;
      for (const ciftPer of adayCiftler) {
        const okeySlotIdx = ciftPer.cozulmusTaslar.findIndex(
          (slot) => slot.okeyMi && slot.temsilRenk === ef.renk && slot.temsilSayi === ef.sayi
        );
        if (okeySlotIdx !== -1) {
          const calinanOkey = ciftPer.cozulmusTaslar[okeySlotIdx].tas;
          okeyCalmaCezasiKontrol(oda, koltuk, ciftPer, okeySlotIdx);
          ciftPer.taslar[okeySlotIdx] = islenecekTas;
          ciftPer.cozulmusTaslar[okeySlotIdx] = {
            tas: islenecekTas,
            okeyMi: false,
            temsilRenk: ef.renk,
            temsilSayi: ef.sayi
          };
          oyuncu.el[tasIdx] = calinanOkey;
          oyuncu.eldenActiBuTur = false;
          masaDurumuYayinla(oda);
          return { ok: true, okeyCalindi: true };
        }
      }
    }

    if (oyuncu.el.length - 2 < 1) {
      return { hata: 'Oyunu bitirmek için elinizde en az 1 bitiş taşı kalmalıdır!' };
    }
    if (oyuncu.ciftActi && oyuncu.buTurIslenenTasSayisi + 2 > 2) {
      return { hata: 'Çift açan oyuncu bir turda en fazla 2 taş işleyebilir.' };
    }

    let esIdx = -1;
    for (let i = 0; i < oyuncu.el.length; i++) {
      if (i === tasIdx) continue;
      if (ciftCozumle([islenecekTas, oyuncu.el[i]], oda.okey).gecerli) {
        esIdx = i;
        break;
      }
    }

    if (esIdx === -1) {
      return { hata: 'Çift işlemek için elinizde bu taşın eşi bulunmalıdır.' };
    }

    const esTas = oyuncu.el[esIdx];
    const ciftSonuc = ciftCozumle([islenecekTas, esTas], oda.okey);

    oyuncu.el = oyuncu.el.filter((_, idx) => idx !== tasIdx && idx !== esIdx);
    oyuncu.buTurIslenenTasSayisi += 2;
    oyuncu.eldenActiBuTur = false;

    oda.yerdekiPerler.push({
      id: `per_${Date.now()}_${koltuk}_cift_${Math.random().toString(36).slice(2, 6)}`,
      sahipKoltuk: koltuk,
      tip: 'cift',
      taslar: ciftSonuc.taslar,
      cozulmusTaslar: ciftSonuc.cozulmusTaslar
    });

    masaDurumuYayinla(oda);
    return { ok: true, ciftIslendi: true };
  }

  if (!hedefPer) return { hata: 'Hedef per masada bulunamadı.' };

  if (!gercekOkeyMi(islenecekTas, oda.okey)) {
    const okeySlotIdx = hedefPer.cozulmusTaslar.findIndex(
      (slot) => slot.okeyMi && slot.temsilRenk === ef.renk && slot.temsilSayi === ef.sayi
    );

    if (okeySlotIdx !== -1) {
      const calinanOkey = hedefPer.cozulmusTaslar[okeySlotIdx].tas;
      okeyCalmaCezasiKontrol(oda, koltuk, hedefPer, okeySlotIdx);
      hedefPer.taslar[okeySlotIdx] = islenecekTas;
      hedefPer.cozulmusTaslar[okeySlotIdx] = {
        tas: islenecekTas,
        okeyMi: false,
        temsilRenk: ef.renk,
        temsilSayi: ef.sayi
      };
      oyuncu.el[tasIdx] = calinanOkey;
      oyuncu.eldenActiBuTur = false;
      masaDurumuYayinla(oda);
      return { ok: true, okeyCalindi: true };
    }
  }

  if (oyuncu.el.length - 1 < 1) {
    return { hata: 'Oyunu bitirmek için elinizde en az 1 bitiş taşı kalmalıdır!' };
  }

  let yeniGuncelPer = null;
  if (hedefPer.tip === 'seri') {
    const denemeler =
      yon === 'bas'
        ? [[islenecekTas, ...hedefPer.taslar], [...hedefPer.taslar, islenecekTas]]
        : [[...hedefPer.taslar, islenecekTas], [islenecekTas, ...hedefPer.taslar]];
    for (const aday of denemeler) {
      const res = seriCozumle(aday, oda.okey);
      if (res.gecerli) {
        yeniGuncelPer = res;
        break;
      }
    }
  } else if (hedefPer.tip === 'grup') {
    const res = grupCozumle([...hedefPer.taslar, islenecekTas], oda.okey);
    if (res.gecerli) yeniGuncelPer = res;
  }

  if (!yeniGuncelPer) {
    return { hata: 'Bu taş seçilen pere işlenemiyor.' };
  }

  oyuncu.el.splice(tasIdx, 1);
  oyuncu.buTurIslenenTasSayisi += 1;
  oyuncu.eldenActiBuTur = false;
  const eskiOkeySahipleri = new Map();
  hedefPer.cozulmusTaslar.forEach((s) => {
    if (s.okeyMi && s.tas) {
      eskiOkeySahipleri.set(s.tas.id, typeof s.okeySahipKoltuk === 'number' ? s.okeySahipKoltuk : hedefPer.sahipKoltuk);
    }
  });
  hedefPer.taslar = yeniGuncelPer.taslar;
  hedefPer.cozulmusTaslar = yeniGuncelPer.cozulmusTaslar.map((s) => {
    if (s.okeyMi && s.tas) {
      const sahip = eskiOkeySahipleri.has(s.tas.id) ? eskiOkeySahipleri.get(s.tas.id) : koltuk;
      return { ...s, okeySahipKoltuk: sahip };
    }
    return s;
  });

  masaDurumuYayinla(oda);
  return { ok: true };
}

function tasAt(oda, koltuk, tasId) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk || oda.turAsamasi !== 'atacak') {
    return { hata: 'Şu an taş atamazsınız.' };
  }

  const oyuncu = oda.koltuklar[koltuk];
  if (oyuncu.yandanAlinanTasId) {
    return { hata: 'Yandan aldığınız taşı açmadan taş atamazsınız. Önce eli açın veya geri bırakın.' };
  }

  const idx = oyuncu.el.findIndex((t) => t.id === tasId);
  if (idx === -1) return { hata: 'Atılacak taş elinizde bulunamadı.' };

  const [atilanTas] = oyuncu.el.splice(idx, 1);
  oyuncu.atilanTaslar.push(atilanTas);

  if (oyuncu.el.length === 0) {
    const okeyAtti = gercekOkeyMi(atilanTas, oda.okey);
    eliBitir(oda, koltuk, {
      okeyAtti,
      ciftBitti: oyuncu.ciftActi,
      eldenBitti: oyuncu.eldenActiBuTur
    });
    return { ok: true };
  }

  // El bitmeden yere Okey atma veya yerdeki perlere işleyen işlek taş atma cezası (+101 Ceza)
  if (gercekOkeyMi(atilanTas, oda.okey)) {
    anlikCezaUygula(
      oda,
      koltuk,
      101,
      'Yere Okey Attı',
      `🚨 ${oyuncu.ad} yere Okey (${tasAdiGetir(atilanTas, oda.okey)}) attı! (+101 Ceza)`
    );
  } else if (tasIslekMi(oda, atilanTas)) {
    anlikCezaUygula(
      oda,
      koltuk,
      101,
      'İşlek Taş Attı',
      `🚨 ${oyuncu.ad} yere işlek taş (${tasAdiGetir(atilanTas, oda.okey)}) attı! (+101 Ceza)`
    );
  }

  oyuncu.eldenActiBuTur = false;
  oyuncu.buTurIslenenTasSayisi = 0;

  oda.siraKoltuk = (koltuk + 1) % 4;
  oda.turAsamasi = 'cekecek';
  const siradaki = oda.koltuklar[oda.siraKoltuk];
  if (siradaki) {
    siradaki.buTurIslenenTasSayisi = 0;
    siradaki.eldenActiBuTur = false;
  }

  turSayaciniBaslat(oda);
  masaDurumuYayinla(oda);
  return { ok: true };
}

function sureDolduOtomatikOyna(oda, koltuk) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk) return;
  const oyuncu = oda.koltuklar[koltuk];

  if (oyuncu.yandanAlinanTasId) {
    yandanAlinaniGeriBirak(oda, koltuk, { otomatik: true });
  }
  if (oda.turAsamasi === 'cekecek') {
    if (oda.deste.length === 0) {
      eliBitir(oda, null);
      return;
    }
    oyuncu.el.push(oda.deste.pop());
    oda.turAsamasi = 'atacak';
  }

  const sonTas = oyuncu.el[oyuncu.el.length - 1];
  if (sonTas) {
    tasAt(oda, koltuk, sonTas.id);
  }
}

function botHamlesiYap(oda) {
  if (oda.durum !== 'oynuyor') return;
  const bot = oda.koltuklar[oda.siraKoltuk];
  if (!bot || !bot.botMu) return;

  if (oda.turAsamasi === 'cekecek') {
    if (oda.deste.length === 0) {
      eliBitir(oda, null);
      return;
    }
    bot.el.push(oda.deste.pop());
    oda.turAsamasi = 'atacak';
  }

  if (!bot.acmisMi) {
    const gerekenBaraj = oda.katlamali ? (oda.guncelAcmaBaraji || ACMA_BARAJI) : ACMA_BARAJI;
    const { secilenPerler, toplamPuan } = botEnIyiPerleriBul(bot.el, oda.okey);
    if (toplamPuan >= gerekenBaraj && secilenPerler.length > 0) {
      elAc(oda, bot.koltuk, {
        tip: 'seri',
        perGruplari: secilenPerler.map((p) => p.taslar.map((t) => t.id))
      });
      if (oda.durum !== 'oynuyor') return;
    }
  }

  if (bot.acmisMi && oda.yerdekiPerler.length > 0) {
    for (const tas of [...bot.el]) {
      if (bot.el.length <= 1) break;
      for (const per of oda.yerdekiPerler) {
        if (per.tip === 'cift' && bot.el.length <= 2) continue;
        const res = tasIsle(oda, bot.koltuk, { tasId: tas.id, hedefPerId: per.id });
        if (res.ok) break;
      }
      if (oda.durum !== 'oynuyor') return;
    }
  }

  if (oda.durum === 'oynuyor' && bot.el.length > 0) {
    const atilacak = botAtilacakTasiSec(bot.el, oda.okey, oda);
    tasAt(oda, bot.koltuk, atilacak.id);
  }
}

io.on('connection', (socket) => {
  socket.on('oda_kur', ({ oyuncuAdi, oyunModu = 'tekli', turSuresiSn = 30, seciliKoltuk = 0, ekstraCezali = false, katlamali = false }, cb) => {
    const odaKodu = Math.random().toString(36).substring(2, 7).toUpperCase();
    const oyuncuToken = Math.random().toString(36).substring(2, 14);
    const gecerliMod = oyunModu === 'esli' ? 'esli' : 'tekli';
    const gecerliEkstraCezali = Boolean(ekstraCezali);
    const gecerliKatlamali = Boolean(katlamali);
    const gecerliSure = Math.min(MAX_TUR_SURESI_SN, Math.max(MIN_TUR_SURESI_SN, Number(turSuresiSn) || DEFAULT_TUR_SURESI_SN));
    const baslangicKoltuk = [0, 1, 2, 3].includes(Number(seciliKoltuk)) ? Number(seciliKoltuk) : 0;
    const temizAd = (oyuncuAdi || 'Oyuncu 1').trim().slice(0, 18);

    const koltuklar = [null, null, null, null];
    koltuklar[baslangicKoltuk] = {
      koltuk: baslangicKoltuk,
      ad: temizAd,
      gercekAd: temizAd,
      oyuncuToken,
      socketId: socket.id,
      botMu: false,
      insanMi: true,
      bagli: true,
      el: [],
      acmisMi: false,
      ciftActi: false,
      elAnlikCeza: 0,
      eldenActiBuTur: false,
      buTurIslenenTasSayisi: 0,
      yandanAlinanTasId: null,
      atilanTaslar: [],
      toplamCeza: 0
    };

    const oda = {
      odaKodu,
      kurucuSocketId: socket.id,
      kurucuKoltuk: baslangicKoltuk,
      durum: 'bekliyor',
      oyunModu: gecerliMod,
      katlamali: gecerliKatlamali,
      ekstraCezali: gecerliEkstraCezali,
      guncelAcmaBaraji: ACMA_BARAJI,
      guncelCiftBaraji: MIN_CIFT_SAYISI,
      sonAcanKoltuk: null,
      sonCiftAcanKoltuk: null,
      turSuresiSn: gecerliSure,
      elSayisi: 0,
      koltuklar,
      deste: [],
      gosterge: null,
      okey: null,
      yerdekiPerler: [],
      anlikCezalar: [],
      siraKoltuk: 0,
      turAsamasi: 'atacak',
      turBitisZamani: null,
      zamanlayici: null,
      temizlikZamanlayici: null,
      sonSonuc: null,
      skorGecmisi: []
    };

    odalar.set(odaKodu, oda);
    socket.join(odaKodu);
    socket.data = { odaKodu, koltuk: baslangicKoltuk, oyuncuToken };

    masaDurumuYayinla(oda);
    if (cb) cb({ ok: true, odaKodu, koltuk: baslangicKoltuk, oyuncuToken });
  });

  socket.on('odaya_katil', ({ odaKodu, oyuncuAdi, seciliKoltuk = null }, cb) => {
    const kod = (odaKodu || '').trim().toUpperCase();
    const oda = odalar.get(kod);
    if (!oda) return cb && cb({ hata: 'Oda bulunamadı. Kodu kontrol edin.' });
    if (oda.durum !== 'bekliyor') return cb && cb({ hata: 'Bu masada oyun zaten başlamış.' });

    let hedefKoltuk = -1;
    if (seciliKoltuk !== null && [0, 1, 2, 3].includes(Number(seciliKoltuk)) && oda.koltuklar[Number(seciliKoltuk)] === null) {
      hedefKoltuk = Number(seciliKoltuk);
    } else {
      hedefKoltuk = oda.koltuklar.findIndex((k) => k === null);
    }

    if (hedefKoltuk === -1) return cb && cb({ hata: 'Bu masa dolu (4/4).' });

    const oyuncuToken = Math.random().toString(36).substring(2, 14);
    const temizAd = (oyuncuAdi || `Oyuncu ${hedefKoltuk + 1}`).trim().slice(0, 18);

    oda.koltuklar[hedefKoltuk] = {
      koltuk: hedefKoltuk,
      ad: temizAd,
      gercekAd: temizAd,
      oyuncuToken,
      socketId: socket.id,
      botMu: false,
      insanMi: true,
      bagli: true,
      el: [],
      acmisMi: false,
      ciftActi: false,
      elAnlikCeza: 0,
      eldenActiBuTur: false,
      buTurIslenenTasSayisi: 0,
      yandanAlinanTasId: null,
      atilanTaslar: [],
      toplamCeza: 0
    };

    if (oda.temizlikZamanlayici) {
      clearTimeout(oda.temizlikZamanlayici);
      oda.temizlikZamanlayici = null;
    }

    socket.join(kod);
    socket.data = { odaKodu: kod, koltuk: hedefKoltuk, oyuncuToken };

    const doluSayisi = oda.koltuklar.filter(Boolean).length;
    io.to(kod).emit('sohbet_geldi', {
      sistem: true,
      mesaj: `${temizAd} Koltuk ${hedefKoltuk + 1}'e oturdu (${doluSayisi}/4).`
    });

    masaDurumuYayinla(oda);
    if (cb) cb({ ok: true, odaKodu: kod, koltuk: hedefKoltuk, oyuncuToken });
  });

  // Mobil tarayıcı yenileme / sekme geçişi sonrası masaya anında geri bağlanma
  socket.on('odaya_yeniden_baglan', ({ odaKodu, oyuncuToken }, cb) => {
    const kod = (odaKodu || '').trim().toUpperCase();
    const oda = odalar.get(kod);
    if (!oda || !oyuncuToken) return cb && cb({ hata: 'Oturum bulunamadı.' });

    const koltuk = oda.koltuklar.findIndex((o) => o && o.oyuncuToken === oyuncuToken);
    if (koltuk === -1) return cb && cb({ hata: 'Koltuk bulunamadı.' });

    const oyuncu = oda.koltuklar[koltuk];
    if (oda.temizlikZamanlayici) {
      clearTimeout(oda.temizlikZamanlayici);
      oda.temizlikZamanlayici = null;
    }

    oyuncu.socketId = socket.id;
    oyuncu.bagli = true;
    oyuncu.botMu = false;
    oyuncu.ad = oyuncu.gercekAd || oyuncu.ad.replace(' (Bot)', '');
    if (oda.kurucuKoltuk === koltuk) {
      oda.kurucuSocketId = socket.id;
    }

    socket.join(kod);
    socket.data = { odaKodu: kod, koltuk, oyuncuToken };

    io.to(kod).emit('sohbet_geldi', {
      sistem: true,
      mesaj: `${oyuncu.ad} masaya yeniden bağlandı.`
    });

    masaDurumuYayinla(oda);
    if (cb) cb({ ok: true, odaKodu: kod, koltuk });
  });

  socket.on('koltuk_degistir', ({ hedefKoltuk }, cb) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda || oda.durum !== 'bekliyor') return cb && cb({ hata: 'Oyun başladıktan sonra koltuk değiştirilemez.' });

    const yeniKoltuk = Number(hedefKoltuk);
    if (![0, 1, 2, 3].includes(yeniKoltuk)) return cb && cb({ hata: 'Geçersiz koltuk.' });
    if (yeniKoltuk === koltuk) return cb && cb({ ok: true });
    if (oda.koltuklar[yeniKoltuk] !== null) {
      return cb && cb({ hata: 'Bu koltuk şu an başka bir oyuncu tarafından dolu.' });
    }

    const oyuncu = oda.koltuklar[koltuk];
    if (!oyuncu) return;

    oda.koltuklar[koltuk] = null;
    oyuncu.koltuk = yeniKoltuk;
    oda.koltuklar[yeniKoltuk] = oyuncu;
    socket.data.koltuk = yeniKoltuk;

    if (oda.kurucuSocketId === socket.id) {
      oda.kurucuKoltuk = yeniKoltuk;
    }

    io.to(odaKodu).emit('sohbet_geldi', {
      sistem: true,
      mesaj: `${oyuncu.ad} yerini değiştirdi → Koltuk ${yeniKoltuk + 1}.`
    });

    masaDurumuYayinla(oda);
    if (cb) cb({ ok: true, koltuk: yeniKoltuk });
  });

  socket.on('oyunu_baslat', ({ botlarlaDoldur = true } = {}, cb) => {
    const { odaKodu } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda || oda.durum !== 'bekliyor') return;
    if (oda.kurucuSocketId !== socket.id) {
      return cb && cb({ hata: 'Sadece masa kurucusu oyunu başlatabilir.' });
    }

    const bosSayisi = oda.koltuklar.filter((k) => k === null).length;
    if (bosSayisi > 0 && !botlarlaDoldur) {
      return cb && cb({ hata: 'Masada boş koltuklar var.' });
    }

    let botIdx = 0;
    for (let i = 0; i < 4; i++) {
      if (oda.koltuklar[i] === null) {
        oda.koltuklar[i] = {
          koltuk: i,
          ad: BOT_ISIMLERI[botIdx++] || `Bot ${i + 1}`,
          gercekAd: BOT_ISIMLERI[botIdx - 1] || `Bot ${i + 1}`,
          oyuncuToken: null,
          socketId: null,
          botMu: true,
          insanMi: false,
          bagli: true,
          el: [],
          acmisMi: false,
          ciftActi: false,
          elAnlikCeza: 0,
          eldenActiBuTur: false,
          buTurIslenenTasSayisi: 0,
          yandanAlinanTasId: null,
          atilanTaslar: [],
          toplamCeza: 0
        };
      }
    }

    yeniElBaslat(oda);
    if (cb) cb({ ok: true });
  });

  socket.on('ortadan_cek', (_, cb) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda) return;
    const res = ortadanTasCek(oda, koltuk);
    if (cb) cb(res);
  });

  socket.on('yandan_al', (_, cb) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda) return;
    const res = yandanTasAl(oda, koltuk);
    if (cb) cb(res);
  });

  socket.on('yandan_geri_birak', (_, cb) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda) return;
    const res = yandanAlinaniGeriBirak(oda, koltuk);
    if (cb) cb(res);
  });

  socket.on('el_ac', (payload, cb) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda) return;
    const res = elAc(oda, koltuk, payload);
    if (cb) cb(res);
  });

  socket.on('tas_isle', (payload, cb) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda) return;
    const res = tasIsle(oda, koltuk, payload);
    if (cb) cb(res);
  });

  socket.on('tas_at', ({ tasId }, cb) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda) return;
    const res = tasAt(oda, koltuk, tasId);
    if (cb) cb(res);
  });

  socket.on('yeni_el_baslat', (_, cb) => {
    const { odaKodu } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda || oda.durum !== 'el_bitti') return;
    yeniElBaslat(oda);
    if (cb) cb({ ok: true });
  });

  socket.on('skorlari_sifirla', (_, cb) => {
    const { odaKodu } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda) return;
    if (oda.kurucuSocketId !== socket.id) {
      return cb && cb({ hata: 'Sadece masa kurucusu skorları sıfırlayabilir.' });
    }
    oda.elSayisi = 0;
    oda.skorGecmisi = [];
    oda.anlikCezalar = [];
    oda.koltuklar.forEach((o) => {
      if (o) {
        o.toplamCeza = 0;
        o.elAnlikCeza = 0;
      }
    });
    io.to(odaKodu).emit('sohbet_geldi', {
      sistem: true,
      mesaj: 'Skorlar sıfırlandı! Yeni oyun başladı.'
    });
    yeniElBaslat(oda);
    if (cb) cb({ ok: true });
  });

  socket.on('sohbet_gonder', ({ mesaj }) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda || !mesaj || !mesaj.trim()) return;
    const gonderen = oda.koltuklar[koltuk];
    io.to(odaKodu).emit('sohbet_geldi', {
      sistem: false,
      koltuk,
      ad: gonderen ? gonderen.ad : 'Oyuncu',
      mesaj: mesaj.trim().slice(0, 140)
    });
  });

  socket.on('disconnect', () => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda) return;

    const oyuncu = oda.koltuklar[koltuk];
    if (oyuncu) {
      if (oda.durum === 'bekliyor') {
        oda.koltuklar[koltuk] = null;
        if (oda.kurucuSocketId === socket.id) {
          const sonrakiInsan = oda.koltuklar.find((o) => o && o.socketId);
          if (sonrakiInsan) {
            oda.kurucuSocketId = sonrakiInsan.socketId;
            oda.kurucuKoltuk = sonrakiInsan.koltuk;
          }
        }
      } else {
        oyuncu.bagli = false;
        oyuncu.socketId = null;
        oyuncu.botMu = true;
        oyuncu.ad = `${oyuncu.gercekAd || oyuncu.ad} (Bot)`;
        io.to(odaKodu).emit('sohbet_geldi', {
          sistem: true,
          mesaj: `${oyuncu.gercekAd || oyuncu.ad} bağlantısı kesildi, geçici olarak bot devraldı.`
        });
        if (oda.siraKoltuk === koltuk) {
          turSayaciniBaslat(oda);
        }
      }
      masaDurumuYayinla(oda);
    }

    const bagliInsanVar = oda.koltuklar.some((o) => o && o.bagli && !o.botMu);
    if (!bagliInsanVar) {
      // Mobil sayfa yenileme durumları için odayı 45 saniye canlı tut
      if (oda.temizlikZamanlayici) clearTimeout(oda.temizlikZamanlayici);
      oda.temizlikZamanlayici = setTimeout(() => {
        const halaInsanYok = !oda.koltuklar.some((o) => o && o.bagli && !o.botMu);
        if (halaInsanYok) {
          if (oda.zamanlayici) clearTimeout(oda.zamanlayici);
          odalar.delete(odaKodu);
        }
      }, 45000);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`101 OKEY YANYANA v4.6 SUNUCUSU AKTIF (Made by Semih Ipek): http://localhost:${PORT}`);
});