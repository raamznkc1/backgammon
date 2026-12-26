# Tavla

İki kişilik 3D tavla. Aynı telefonda veya oda koduyla online oynanır. Tarayıcıda çalışır, kurulum veya derleme gerektirmez.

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

## Online oyun

Bir kişi oda kurar, diğeri 5 karakterlik kodla katılır. Telefonlar WebRTC ile doğrudan bağlanır; PeerJS'in ücretsiz sunucusu yalnızca tarafları buluşturur. Oyun iki telefonda da saklanır, bağlantı kopunca kendiliğinden yeniden bağlanır.

## Telefona yükleme

- iPhone: Safari'de aç, Paylaş, Ana Ekrana Ekle
- Android: Chrome'da aç, menü, Ana ekrana ekle

## Kullanılanlar

Three.js (MIT), PeerJS (MIT) ve Yeseva One yazı tipi (OFL). Lisansları yanlarında.
