# 101 Okey Yanyana — Tam Çevrimiçi Web Oyunu

Tüm oyun kuralları, 101 puan hesaplama, seri/grup/çift per doğrulama, yandan taş alma, masaya işleme, Okey çalma, 30 saniyelik tur sayacı, yazboz ceza tablosu, masa sohbeti ve akıllı bot yapay zekasını içeren **eksiksiz, kuruluma hazır** projedir.

## Bilgisayarda Çalıştırma (Tek Tık)

1. ZIP dosyasını bir klasöre çıkartın.
2. **Windows** kullanıyorsanız `BASLAT.bat` dosyasına çift tıklayın (gerekli paketleri otomatik kurar ve tarayıcıda oyunu açar).
3. **Mac / Linux** kullanıyorsanız terminalde `chmod +x baslat.sh && ./baslat.sh` komutunu çalıştırın.
4. Manuel çalıştırmak için klasörde terminal açıp:
   ```bash
   npm install
   npm start
   ```
   ardından tarayıcıda `http://localhost:3000` adresine gidin.

## Arkadaşlarla İnternet Üzerinden Oynama (Ücretsiz Yayınlama)

Arkadaşlarınızın kendi telefon veya bilgisayarlarından masanıza katılabilmesi için projeyi ücretsiz bir Node.js sunucusuna yükleyebilirsiniz:

1. **Render.com** veya **Railway.app** üzerinde ücretsiz bir hesap açın.
2. Bu klasörü GitHub'a yükleyin (veya doğrudan sürükleyip bırakın).
3. **Build Command:** `npm install` — **Start Command:** `npm start` olarak ayarlayın.
4. Size verilen `https://...onrender.com` adresini arkadaşlarınıza gönderin; herkes aynı anda oda koduyla masaya katılabilir!
