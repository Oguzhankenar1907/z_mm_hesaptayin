# Toplu kayıt girişi

Liste raporu ilk açıldığında **Toplu Kayıt Girişi** sekmesi gösterilir. **Ekle** her basışta tablonun başına boş satır ekler. Şirket Kodu (4), Hesap Tayin Kategorisi (1) ve Ana Hesap (10 karakter) alanları doldurulur. Çöp kutusu yalnızca ilgili yeni satırı kaldırır; **Yeni Satırlardan Vazgeç** bekleyen tüm yeni satırları kaldırır.

**Tümünü Kaydet** zorunlu alanları, uzunlukları ve yeni satırlar arasındaki aynı anahtarları kontrol eder. `bulkCreate` OData grubu `API` gönderim modundadır; Ekle ve alan değişiklikleri kendi başına POST göndermez. Kaydet önce taslakları bir batch ile oluşturur, ardından her kayıt için servisin `Prepare` ve `Activate` işlemlerini çağırır.

Aktifleştirme kayıt bazındadır, tüm kayıtları kapsayan atomik bir işlem değildir. Bir kayıt başarısız olursa daha önce kaydedilen kayıtlar korunur; ekranda kaydedilen/bekleyen adetleri ve SAP hata ayrıntıları gösterilir. Tekrar Kaydet yalnızca bekleyen kayıtları işler. Oluşturma isteği reddedilen satırlar düzenlenebilir. Taslağı oluşmuş satırların anahtarları kilitlidir; bu satırlar tekrar kaydedilebilir veya Vazgeç ile taslakları silinebilir.

Toplu giriş tablosu yalnızca bu ekranda eklenen yeni satırları gösterir. Tüm kayıtlar başarıyla kaydedildiğinde tablo temizlenir; kaydedilmiş veriler SAP'den silinmez. Hata durumunda bekleyen satırlar korunur. Mevcut kayıtlar, standart liste özellikleri, silme ve detay sayfası **Kayıtlar** sekmesindedir. Standart Create gizlenmiştir. Filtreler yeni satırlar varken uygulanmaz; önce kaydedin/vazgeçin, sonra Git/Go ile yeniden uygulayın. Tarayıcı yenilenirken kaydedilmemiş satırlar için çıkış uyarısı gösterilir.

SAP Fiori elements List Report'ta standart `Inline` oluşturma desteklenmediğinden, desteklenen custom view ve controller extension kullanılır:
https://help.sap.com/docs/ABAP_PLATFORM_2021/468a97775123488ab3345a0c48cadd8f/eb37203f2b884b5097c3c858107cae1f.html

Kontroller:

```sh
npm run test:bulk
npm run build
npm run lint
npm run start-mock
```

Mock servis testi gerçek SAP davranış implementasyonunun yetkilerini ve iş kurallarını doğrulamaz. Canlı sistemde bu işlemler servisin oluşturma, taslak silme, Prepare ve Activate yetkilerine tabidir.
