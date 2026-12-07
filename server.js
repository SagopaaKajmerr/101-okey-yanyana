const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_, res) => {
  res.json({ status: 'ok', aktifOdaSayisi: odalar.size, uptime: process.uptime() });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

const RENKLER = ['sari', 'mavi', 'siyah', 'kirmizi'];
const BOT_ISIMLERI = ['Bot Ahmet', 'Bot Zeynep', 'Bot Kerem', 'Bot Selin'];
const TUR_SURESI_SN = 30;
const ACMA_BARAJI = 101;
const MIN_CIFT_SAYISI = 5;

const odalar = new Map();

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
    for (let start = 1; start <= 13; start++) {
      if (start > 1 && start + L - 1 > 14) continue;

      let uyumlu = true;
      let puan = 0;
      const cozulmusTaslar = [];

      for (let i = 0; i < L; i++) {
        const beklenenSayi = ((start - 1 + i) % 13) + 1;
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
  for (let start = 1; start <= 13; start++) {
    if (start > 1 && start + L - 1 > 14) continue;
    const beklenenSet = [];
    for (let i = 0; i < L; i++) {
      beklenenSet.push(((start - 1 + i) % 13) + 1);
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
    for (let start = 1; start <= 13; start++) {
      const zincir = [];
      let okeyKullanildi = 0;
      for (let offset = 0; offset < 13; offset++) {
        if (start > 1 && start + offset > 14) break;
        const s = ((start - 1 + offset) % 13) + 1;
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

function botAtilacakTasiSec(el, okey) {
  const adaylar = el.filter((t) => !gercekOkeyMi(t, okey));
  const havuz = adaylar.length > 0 ? adaylar : el;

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
  oda.oyuncular.forEach((oyuncu) => {
    if (oyuncu.botMu || !oyuncu.socketId) return;

    const gorunum = {
      odaKodu: oda.odaKodu,
      durum: oda.durum,
      elSayisi: oda.elSayisi,
      siraKoltuk: oda.siraKoltuk,
      turAsamasi: oda.turAsamasi,
      turBitisZamani: oda.turBitisZamani,
      turSuresiSn: TUR_SURESI_SN,
      kalanDeste: oda.deste.length,
      gosterge: oda.gosterge,
      okey: oda.okey,
      yerdekiPerler: oda.yerdekiPerler.map((p) => ({
        id: p.id,
        sahipKoltuk: p.sahipKoltuk,
        sahipAd: oda.oyuncular[p.sahipKoltuk]?.ad || '',
        tip: p.tip,
        cozulmusTaslar: p.cozulmusTaslar
      })),
      sonSonuc: oda.sonSonuc,
      skorGecmisi: oda.skorGecmisi,
      benimKoltuk: oyuncu.koltuk,
      benimElim: oyuncu.el,
      yandanAlinanTasId: oyuncu.yandanAlinanTasId,
      oyuncular: oda.oyuncular.map((o) => ({
        koltuk: o.koltuk,
        ad: o.ad,
        botMu: o.botMu,
        bagli: o.bagli,
        tasSayisi: o.el.length,
        acmisMi: o.acmisMi,
        ciftActi: o.ciftActi,
        toplamCeza: o.toplamCeza,
        atilanTaslar: o.atilanTaslar
      }))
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

  const aktifOyuncu = oda.oyuncular[oda.siraKoltuk];

  if (aktifOyuncu.botMu) {
    oda.turBitisZamani = Date.now() + 1800;
    oda.zamanlayici = setTimeout(() => botHamlesiYap(oda), 1300);
    return;
  }

  oda.turBitisZamani = Date.now() + TUR_SURESI_SN * 1000;
  oda.zamanlayici = setTimeout(() => {
    sureDolduOtomatikOyna(oda, aktifOyuncu.koltuk);
  }, TUR_SURESI_SN * 1000);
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
  oda.sonSonuc = null;
  oda.siraKoltuk = (oda.elSayisi - 1) % 4;
  oda.turAsamasi = 'atacak';

  oda.oyuncular.forEach((oyuncu, idx) => {
    const tasSayisi = idx === oda.siraKoltuk ? 22 : 21;
    oyuncu.el = oda.deste.splice(0, tasSayisi);
    oyuncu.acmisMi = false;
    oyuncu.ciftActi = false;
    oyuncu.yandanAlinanTasId = null;
    oyuncu.atilanTaslar = [];
  });

  turSayaciniBaslat(oda);
  masaDurumuYayinla(oda);
}

function eliBitir(oda, kazananKoltuk, { okeyAtti = false, ciftBitti = false, eldenBitti = false } = {}) {
  if (oda.zamanlayici) {
    clearTimeout(oda.zamanlayici);
    oda.zamanlayici = null;
  }

  oda.durum = 'el_bitti';
  const carpan = okeyAtti || ciftBitti || eldenBitti ? 2 : 1;
  const elDetaylari = [];

  oda.oyuncular.forEach((o) => {
    let elPuani = 0;

    if (kazananKoltuk !== null && o.koltuk === kazananKoltuk) {
      elPuani = -101 * carpan;
    } else if (!o.acmisMi) {
      elPuani = 202 * carpan;
    } else {
      const kalanToplam = o.el.reduce((acc, t) => {
        if (gercekOkeyMi(t, oda.okey)) return acc + 101;
        return acc + efektifTas(t, oda.okey).sayi;
      }, 0);
      elPuani = kalanToplam * carpan;
    }

    o.toplamCeza += elPuani;
    elDetaylari.push({
      koltuk: o.koltuk,
      ad: o.ad,
      elPuani,
      toplamCeza: o.toplamCeza,
      acmisMi: o.acmisMi
    });
  });

  oda.sonSonuc = {
    elNo: oda.elSayisi,
    kazananKoltuk,
    kazananAd: kazananKoltuk !== null ? oda.oyuncular[kazananKoltuk].ad : 'Ortadaki Deste Bitti',
    okeyAtti,
    ciftBitti,
    eldenBitti,
    carpan,
    elDetaylari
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

  const oyuncu = oda.oyuncular[koltuk];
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

  const solKoltuk = (koltuk + 3) % 4;
  const solOyuncu = oda.oyuncular[solKoltuk];
  if (solOyuncu.atilanTaslar.length === 0) {
    return { hata: 'Sol tarafta alınabilecek atılmış taş yok.' };
  }

  const oyuncu = oda.oyuncular[koltuk];
  const alinanTas = solOyuncu.atilanTaslar.pop();
  oyuncu.el.push(alinanTas);

  if (!oyuncu.acmisMi) {
    oyuncu.yandanAlinanTasId = alinanTas.id;
  }

  oda.turAsamasi = 'atacak';
  turSayaciniBaslat(oda);
  masaDurumuYayinla(oda);
  return { ok: true, alinanTas };
}

function yandanAlinaniGeriBirak(oda, koltuk) {
  const oyuncu = oda.oyuncular[koltuk];
  if (!oyuncu || !oyuncu.yandanAlinanTasId || oda.siraKoltuk !== koltuk) {
    return { hata: 'Geri bırakılacak yandan alınmış taş yok.' };
  }

  const idx = oyuncu.el.findIndex((t) => t.id === oyuncu.yandanAlinanTasId);
  if (idx === -1) return { hata: 'Taş elinizde bulunamadı.' };

  const [iadeTas] = oyuncu.el.splice(idx, 1);
  const solKoltuk = (koltuk + 3) % 4;
  oda.oyuncular[solKoltuk].atilanTaslar.push(iadeTas);
  oyuncu.yandanAlinanTasId = null;
  oda.turAsamasi = 'cekecek';

  turSayaciniBaslat(oda);
  masaDurumuYayinla(oda);
  return { ok: true };
}

function elAc(oda, koltuk, { tip = 'seri', perGruplari }) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk || oda.turAsamasi !== 'atacak') {
    return { hata: 'El açmak için sıranızda olmalı ve taş çekmiş olmalısınız.' };
  }

  const oyuncu = oda.oyuncular[koltuk];
  if (!Array.isArray(perGruplari) || perGruplari.length === 0) {
    return { hata: 'Açılacak per bulunamadı.' };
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
      return { hata: 'Istakadaki gruplardan biri geçersiz dizilime sahip.' };
    }
    toplamPuan += sonuc.puan;
    onaylananPerler.push(sonuc);
  }

  if (oyuncu.yandanAlinanTasId && !kullanilanIdler.has(oyuncu.yandanAlinanTasId)) {
    return { hata: 'Yandan aldığınız taşı açtığınız perlerde kullanmak zorundasınız.' };
  }

  if (!oyuncu.acmisMi) {
    if (tip === 'cift') {
      if (onaylananPerler.length < MIN_CIFT_SAYISI) {
        return { hata: `Çift açmak için en az ${MIN_CIFT_SAYISI} çift gereklidir.` };
      }
      oyuncu.ciftActi = true;
    } else {
      if (toplamPuan < ACMA_BARAJI) {
        return { hata: `Yetersiz puan: ${toplamPuan}. Açmak için en az ${ACMA_BARAJI} gerekir.` };
      }
    }
    oyuncu.acmisMi = true;
  }

  oyuncu.yandanAlinanTasId = null;
  oyuncu.el = oyuncu.el.filter((t) => !kullanilanIdler.has(t.id));

  onaylananPerler.forEach((per, idx) => {
    oda.yerdekiPerler.push({
      id: `per_${Date.now()}_${koltuk}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      sahipKoltuk: koltuk,
      tip: per.tip,
      taslar: per.taslar,
      cozulmusTaslar: per.cozulmusTaslar
    });
  });

  if (oyuncu.el.length === 0) {
    eliBitir(oda, koltuk, { ciftBitti: oyuncu.ciftActi, eldenBitti: true });
    return { ok: true };
  }

  masaDurumuYayinla(oda);
  return { ok: true, toplamPuan };
}

function tasIsle(oda, koltuk, { tasId, hedefPerId, yon = 'son', ciftAlani = false }) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk || oda.turAsamasi !== 'atacak') {
    return { hata: 'Taş işlemek için sıranızda olmalı ve taş çekmiş olmalısınız.' };
  }

  const oyuncu = oda.oyuncular[koltuk];
  if (!oyuncu.acmisMi) {
    return { hata: 'Masaya taş işlemek için önce kendi elinizi açmalısınız.' };
  }

  const tasIdx = oyuncu.el.findIndex((t) => t.id === tasId);
  if (tasIdx === -1) return { hata: 'Taş elinizde bulunamadı.' };

  const islenecekTas = oyuncu.el[tasIdx];
  const ef = efektifTas(islenecekTas, oda.okey);
  const yerdekiCiftler = oda.yerdekiPerler.filter((p) => p.tip === 'cift');

  // 1) Yerde açılmış ÇİFT varsa ve oyuncu çift alanına veya bir çifte taş işliyorsa:
  const hedefPer = hedefPerId ? oda.yerdekiPerler.find((p) => p.id === hedefPerId) : null;

  if (ciftAlani || (hedefPer && hedefPer.tip === 'cift')) {
    if (yerdekiCiftler.length === 0) {
      return { hata: 'Masada henüz açılmış çift bulunmuyor.' };
    }

    // Önce: Seçilen taş yerdeki bir çiftteki Okey'in yerine geçebiliyor mu? (Okey Çalma)
    if (!gercekOkeyMi(islenecekTas, oda.okey)) {
      const adayCiftler = hedefPer && hedefPer.tip === 'cift' ? [hedefPer, ...yerdekiCiftler] : yerdekiCiftler;
      for (const ciftPer of adayCiftler) {
        const okeySlotIdx = ciftPer.cozulmusTaslar.findIndex(
          (slot) => slot.okeyMi && slot.temsilRenk === ef.renk && slot.temsilSayi === ef.sayi
        );
        if (okeySlotIdx !== -1) {
          const calinanOkey = ciftPer.cozulmusTaslar[okeySlotIdx].tas;
          ciftPer.taslar[okeySlotIdx] = islenecekTas;
          ciftPer.cozulmusTaslar[okeySlotIdx] = {
            tas: islenecekTas,
            okeyMi: false,
            temsilRenk: ef.renk,
            temsilSayi: ef.sayi
          };
          oyuncu.el[tasIdx] = calinanOkey;
          masaDurumuYayinla(oda);
          return { ok: true, okeyCalindi: true };
        }
      }
    }

    // İkinci: Elindeki bu taşla eşleşen ikinci bir taş (veya Okey) varsa ÇİFT olarak yere düş!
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
    oda.yerdekiPerler.push({
      id: `per_${Date.now()}_${koltuk}_cift_${Math.random().toString(36).slice(2, 6)}`,
      sahipKoltuk: koltuk,
      tip: 'cift',
      taslar: ciftSonuc.taslar,
      cozulmusTaslar: ciftSonuc.cozulmusTaslar
    });

    if (oyuncu.el.length === 0) {
      eliBitir(oda, koltuk, { ciftBitti: oyuncu.ciftActi });
      return { ok: true };
    }

    masaDurumuYayinla(oda);
    return { ok: true, ciftIslendi: true };
  }

  // 2) SERİ veya GRUP perine taş işleme:
  if (!hedefPer) return { hata: 'Hedef per masada bulunamadı.' };

  // Yerdeki seri/grup perinden Okey çalma kontrolü
  if (!gercekOkeyMi(islenecekTas, oda.okey)) {
    const okeySlotIdx = hedefPer.cozulmusTaslar.findIndex(
      (slot) => slot.okeyMi && slot.temsilRenk === ef.renk && slot.temsilSayi === ef.sayi
    );

    if (okeySlotIdx !== -1) {
      const calinanOkey = hedefPer.cozulmusTaslar[okeySlotIdx].tas;
      hedefPer.taslar[okeySlotIdx] = islenecekTas;
      hedefPer.cozulmusTaslar[okeySlotIdx] = {
        tas: islenecekTas,
        okeyMi: false,
        temsilRenk: ef.renk,
        temsilSayi: ef.sayi
      };
      oyuncu.el[tasIdx] = calinanOkey;
      masaDurumuYayinla(oda);
      return { ok: true, okeyCalindi: true };
    }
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
  hedefPer.taslar = yeniGuncelPer.taslar;
  hedefPer.cozulmusTaslar = yeniGuncelPer.cozulmusTaslar;

  if (oyuncu.el.length === 0) {
    eliBitir(oda, koltuk, { ciftBitti: oyuncu.ciftActi });
    return { ok: true };
  }

  masaDurumuYayinla(oda);
  return { ok: true };
}

function tasAt(oda, koltuk, tasId) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk || oda.turAsamasi !== 'atacak') {
    return { hata: 'Şu an taş atamazsınız.' };
  }

  const oyuncu = oda.oyuncular[koltuk];
  if (oyuncu.yandanAlinanTasId) {
    return { hata: 'Yandan aldığınız taşı açmadan taş atamazsınız. Önce eli açın veya geri bırakın.' };
  }

  const idx = oyuncu.el.findIndex((t) => t.id === tasId);
  if (idx === -1) return { hata: 'Atılacak taş elinizde bulunamadı.' };

  const [atilanTas] = oyuncu.el.splice(idx, 1);
  oyuncu.atilanTaslar.push(atilanTas);

  if (oyuncu.el.length === 0) {
    const okeyAtti = gercekOkeyMi(atilanTas, oda.okey);
    eliBitir(oda, koltuk, { okeyAtti, ciftBitti: oyuncu.ciftActi });
    return { ok: true };
  }

  oda.siraKoltuk = (koltuk + 1) % 4;
  oda.turAsamasi = 'cekecek';

  turSayaciniBaslat(oda);
  masaDurumuYayinla(oda);
  return { ok: true };
}

function sureDolduOtomatikOyna(oda, koltuk) {
  if (oda.durum !== 'oynuyor' || oda.siraKoltuk !== koltuk) return;
  const oyuncu = oda.oyuncular[koltuk];

  if (oyuncu.yandanAlinanTasId) {
    yandanAlinaniGeriBirak(oda, koltuk);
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
  const bot = oda.oyuncular[oda.siraKoltuk];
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
    const { secilenPerler, toplamPuan } = botEnIyiPerleriBul(bot.el, oda.okey);
    if (toplamPuan >= ACMA_BARAJI && secilenPerler.length > 0) {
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
    const atilacak = botAtilacakTasiSec(bot.el, oda.okey);
    tasAt(oda, bot.koltuk, atilacak.id);
  }
}

io.on('connection', (socket) => {
  socket.on('oda_kur', ({ oyuncuAdi }, cb) => {
    const odaKodu = Math.random().toString(36).substring(2, 7).toUpperCase();
    const oda = {
      odaKodu,
      durum: 'bekliyor',
      elSayisi: 0,
      oyuncular: [
        {
          koltuk: 0,
          ad: (oyuncuAdi || 'Oyuncu 1').trim().slice(0, 18),
          socketId: socket.id,
          botMu: false,
          bagli: true,
          el: [],
          acmisMi: false,
          ciftActi: false,
          yandanAlinanTasId: null,
          atilanTaslar: [],
          toplamCeza: 0
        }
      ],
      deste: [],
      gosterge: null,
      okey: null,
      yerdekiPerler: [],
      siraKoltuk: 0,
      turAsamasi: 'atacak',
      turBitisZamani: null,
      zamanlayici: null,
      sonSonuc: null,
      skorGecmisi: []
    };

    odalar.set(odaKodu, oda);
    socket.join(odaKodu);
    socket.data = { odaKodu, koltuk: 0 };

    masaDurumuYayinla(oda);
    if (cb) cb({ ok: true, odaKodu, koltuk: 0 });
  });

  socket.on('odaya_katil', ({ odaKodu, oyuncuAdi }, cb) => {
    const kod = (odaKodu || '').trim().toUpperCase();
    const oda = odalar.get(kod);
    if (!oda) return cb && cb({ hata: 'Oda bulunamadı. Kodu kontrol edin.' });
    if (oda.oyuncular.length >= 4) return cb && cb({ hata: 'Bu masa dolu (4/4).' });

    const koltuk = oda.oyuncular.length;
    oda.oyuncular.push({
      koltuk,
      ad: (oyuncuAdi || `Oyuncu ${koltuk + 1}`).trim().slice(0, 18),
      socketId: socket.id,
      botMu: false,
      bagli: true,
      el: [],
      acmisMi: false,
      ciftActi: false,
      yandanAlinanTasId: null,
      atilanTaslar: [],
      toplamCeza: 0
    });

    socket.join(kod);
    socket.data = { odaKodu: kod, koltuk };

    io.to(kod).emit('sohbet_geldi', {
      sistem: true,
      mesaj: `${oda.oyuncular[koltuk].ad} masaya oturdu (${oda.oyuncular.length}/4).`
    });

    if (oda.oyuncular.length === 4) {
      yeniElBaslat(oda);
    } else {
      masaDurumuYayinla(oda);
    }
    if (cb) cb({ ok: true, odaKodu: kod, koltuk });
  });

  socket.on('botlarla_tamamla', (_, cb) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda || koltuk !== 0 || oda.durum !== 'bekliyor') {
      return cb && cb({ hata: 'Sadece masa kurucusu oyunu başlatabilir.' });
    }

    while (oda.oyuncular.length < 4) {
      const idx = oda.oyuncular.length;
      oda.oyuncular.push({
        koltuk: idx,
        ad: BOT_ISIMLERI[idx - 1] || `Bot ${idx}`,
        socketId: null,
        botMu: true,
        bagli: true,
        el: [],
        acmisMi: false,
        ciftActi: false,
        yandanAlinanTasId: null,
        atilanTaslar: [],
        toplamCeza: 0
      });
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

  socket.on('sohbet_gonder', ({ mesaj }) => {
    const { odaKodu, koltuk } = socket.data || {};
    const oda = odalar.get(odaKodu);
    if (!oda || !mesaj || !mesaj.trim()) return;
    const gonderen = oda.oyuncular[koltuk];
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

    const oyuncu = oda.oyuncular[koltuk];
    if (oyuncu) {
      oyuncu.bagli = false;
      oyuncu.socketId = null;
      if (oda.durum === 'oynuyor') {
        oyuncu.botMu = true;
        oyuncu.ad = `${oyuncu.ad} (Bot)`;
        io.to(odaKodu).emit('sohbet_geldi', {
          sistem: true,
          mesaj: `${oyuncu.ad} bağlantısı koptuğu için bot devraldı.`
        });
        if (oda.siraKoltuk === koltuk) {
          turSayaciniBaslat(oda);
        }
      }
      masaDurumuYayinla(oda);
    }

    const bagliInsanVar = oda.oyuncular.some((o) => o.bagli && !o.botMu);
    if (!bagliInsanVar) {
      if (oda.zamanlayici) clearTimeout(oda.zamanlayici);
      odalar.delete(odaKodu);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`101 OKEY YANYANA SUNUCUSU AKTIF (Made by Semih Ipek): http://localhost:${PORT}`);
});
