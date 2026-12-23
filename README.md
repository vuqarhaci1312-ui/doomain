# doomain.az

## Kompüterdə işə salmaq

1. Node.js 18.14 və ya daha yenisini qurun: https://nodejs.org
2. Windows: `start.bat` faylını iki dəfə klikləyin. Mac və Linux: `node server.mjs`
3. http://localhost:3000 ünvanını açın.

## Vercel-də

Vercel-də layihənin **Settings → Environment Variables** bölməsinə bunları əlavə edin, sonra yenidən deploy edin:

| Dəyişən | Nə üçün | Nümunə |
| --- | --- | --- |
| `SESSION_SECRET` | **Mütləqdir.** Sessiya cookie-lərini şifrələyən gizli açar, ən azı 32 simvol. Heç kimə göstərməyin. | PowerShell-də yaradın: `[Convert]::ToBase64String((1..48 \| % { Get-Random -Max 256 }))` |
| `ALLOWED_USERS` | **Tövsiyə olunur.** Girişə icazə verilən online.az istifadəçi adları, vergüllə. Başqa adla girmək istəyənin şifrəsi online.az-a heç göndərilmir. Boş saxlasanız, hər kəs öz hesabı ilə girə bilər. | `menim_istifadeci_adim` |
| `ALLOWED_HOSTS` | Yalnız öz domeninizi (məsələn, doomain.az) qoşsanız. `*.vercel.app` ünvanları özü tanınır. | `doomain.az,www.doomain.az` |

`SESSION_SECRET` olmadan axtarış işləyir, "Domenlərim" isə xəta verir.

## Təhlükəsizlik

- Hər ziyarətçinin öz sessiyası var. Ümumi sessiya yoxdur: biri daxil olanda başqası onun hesabını görə bilməz.
- online.az sessiyası serverdə saxlanmır. O, AES-256-GCM ilə şifrələnib ziyarətçinin öz brauzerində `HttpOnly`, `Secure`, `SameSite=Strict` cookie kimi qalır. 8 saat hərəkətsizlikdən sonra bitir.
- Şifrə heç yerdə saxlanmır və jurnala yazılmır. O, birbaşa online.az-a gedir.
- Server yalnız tanıdığı ünvanlara cavab verir. Başqa saytlardan göndərilən sorğuları qəbul etmir.
- Dəyişikliklər domen adını yazmaqla təsdiqlənir. "online.az-da saxla" real domeni dəyişir.
- Bu, online.az-ın rəsmi API-si deyil. Sayt dəyişsə, bəzi funksiyalar dayana bilər.

| Fayl | Vəzifəsi |
| --- | --- |
| `app.mjs` | sorğu emalçısı, təhlükəsizlik yoxlamaları |
| `server.mjs` | lokal server |
| `api/index.mjs`, `vercel.json` | Vercel |
| `lib/session.mjs` | şifrəli şəxsi sessiya |
| `lib/dns.mjs` | real DNS yoxlaması |
| `lib/online.mjs` | online.az sorğuları |
| `public/index.html` | sayt |
