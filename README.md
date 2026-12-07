# 101 Okey Yanyana v4.7

**Geliştirici:** Semih İpek

## v4.7 Yenilikleri
1. **4 Oyuncunun Attığı Taşları Görme:** Masadaki tüm oyuncuların (`Sol Atılan`, `Üst Atılan`, `Sağ Atılan`, `Senin Attığın`) attığı taşlar kendi köşe slotlarında anlık olarak görünür. Yandan taş çekildiğinde alttaki taş ortaya çıkar; ayrıca **Atılan Taşlar** butonuna veya herhangi bir desteye dokunarak 4 oyuncunun attığı tüm taşların geçmişini kronolojik olarak görebilirsiniz.
2. **Katlamalı / Katlamasız Mod ve Dinamik Baraj:** Oda kurulumunda **Katlamasız** (sabit 101 / 5 çift) veya **Katlamalı** seçilebilir. Katlamalı modda bir oyuncu el açtığında (örneğin 106 puanla), sonraki seri açacak oyuncu için baraj otomatik olarak **107**'ye yükselir; çift açıldığında ise çift barajı **+1** artar. Üst bardaki rozet ve ıstaka üzerindeki sayaçlar (`Per: X / 107`, `El Aç (107)`) canlı güncellenir ve yapay zeka botları da güncel baraja göre oynar.

## Kurulum ve Çalıştırma
- **Windows:** `BASLAT.bat` dosyasına çift tıklayın.
- **Linux / macOS:** Terminalde `chmod +x baslat.sh && ./baslat.sh` çalıştırın.
- Tarayıcıdan `http://localhost:3000` adresine girin.
