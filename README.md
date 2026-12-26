# Tavla

İki kişilik tavla. Tarayıcıda çalışır, kurulum veya derleme gerektirmez.

## Çalıştırma

```
npm start   # http://localhost:8080 (Python 3 gerekir)
npm test    # kural testleri (Node 20+)
```

## Kurallar

- Her oyuncu bir zar atar, büyük atan başlar ve iki zarı yeniden atar.
- Çift zar dört kez oynanır.
- Mümkünse bütün zarlar oynanır. Yalnızca biri oynanabiliyorsa büyük olan oynanır.
- Normal galibiyet 1, mars 2 puan. 5 puana ulaşan maçı kazanır.

## Yol haritası

- [x] Kural motoru ve aynı telefonda iki kişilik oyun
- [x] 3D tahta, zar ve pul animasyonları, ses
- [ ] Telefona yükleme (PWA) ve GitHub Pages
- [ ] Oda koduyla online oyun
- [ ] İsimler, emoji, toplam skor

## Kullanılanlar

Three.js (MIT) ve Yeseva One yazı tipi (OFL). Lisansları yanlarında.
