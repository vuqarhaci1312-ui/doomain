# doomain.az

1. Node.js 18.14 və ya daha yenisini qurun: https://nodejs.org
2. Windows: `start.bat` faylını iki dəfə klikləyin. Mac və Linux: `node server.mjs`
3. http://localhost:3000 ünvanını açın.

- Axtarış real DNS-dən gedir.
- "Domenlərim" online.az hesabınıza real sorğu göndərir. "online.az-da saxla" real domeni dəyişir.
- Şifrə və məlumat diskə yazılmır. Server bağlananda sessiya silinir.
- Server yalnız bu kompüterdən açılır. İnternetə yerləşdirməyin.
- Bu, online.az-ın rəsmi API-si deyil. Sayt dəyişsə, bəzi funksiyalar dayana bilər.

| Fayl | Vəzifəsi |
| --- | --- |
| `server.mjs` | lokal server |
| `lib/dns.mjs` | real DNS yoxlaması |
| `lib/online.mjs` | online.az sorğuları |
| `public/index.html` | sayt |
