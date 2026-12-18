# QR Menu + WhatsApp Order

Restaurant ke liye QR menu system. Customer table par laga QR scan karta hai,
menu khulta hai, khana select karke cart banata hai, aur order seedha
restaurant ke **WhatsApp** par bhej deta hai. Order system mein bhi save ho
jata hai taake Admin mein saare orders nazar aayein.

## Technology

- **Frontend:** React + Vite — port **5175**
- **Backend:** Node.js + Express — port **5000**
- **Data:** JSON file `server/data/db.json` (koi MongoDB / database setup nahi)
- Koi `.env` file banane ki zaroorat nahi. Sirf Node.js installed hona chahiye.

## Chalana kaise hai (sab se asaan tareeqa)

1. ZIP extract karo.
2. **`START.bat`** par double-click karo.
   - Pehli dafa packages khud install ho jayenge (thoda time lagega).
   - Frontend aur backend dono aik sath start ho jayenge.
   - Browser mein khud khul jayega: **http://localhost:5175**
3. Band karne ke liye "QR Menu Servers" wala kaala terminal band kar do.

### Terminal se chalana ho to

```bash
npm install     # sirf pehli dafa
npm run dev     # frontend (5175) + backend (5000) dono aik sath
```

Alag alag chalane ke liye: `npm run server` (sirf backend),
`npm run client` (sirf frontend).
Production build ke liye: `npm run build` phir `npm start`
(backend hi website aur API dono serve karega).

## Pehli dafa use karna

Website **demo menu** ke sath shuru hoti hai (12 items, "Example
Restaurant" naam aur tagline ke sath), taake menu khaali na lage.
Admin se naam, tagline aur items apne asal restaurant ke hisaab se
badal lo, ya **"Saara menu delete karo"** se demo saaf karke apna
menu banao — demo menu dobara khud load nahi hoga.

1. Upar **Admin** par click karo.
2. **Restaurant settings** mein naam, tagline, address, **WhatsApp number**
   aur delivery fee likh kar *Settings save karein* dabao.
   - WhatsApp number country code ke sath likho, masalan `923001234567`
     (92 Pakistan ka code hai, `+` aur spaces nahi lagane).
   - Jab tak number set nahi hoga, order WhatsApp par nahi bheja ja sakega.
3. **Naya item add karein** se khane add karo. Sirf **naam aur price** lazmi
   hain; category, description aur photo optional hain. Items ki koi limit
   nahi hai.
   - Aik sath bohat se items ke liye **Bulk add** use karo, har line is
     tarah: `Chicken Biryani, 350, Biryani`
4. Demo menu dobara chahiye to Admin ke neeche
   **"Example menu load karo (sirf test ke liye)"** wala button hai.
5. **Menu** tab par ja kar khud order karke test karo. Order pehle system
   mein save hota hai, phir WhatsApp khulta hai jahan message ready milta
   hai — bas Send dabana hota hai.
6. Aaye hue orders **Admin → Orders** tab mein nazar aate hain. Wahan status
   change kar sakte ho: *Naya → Ban raha hai → Complete*.

## QR Code lagana

1. Upar **QR Code** tab kholo.
2. **QR PNG download karein** ya **Poster print karein** se poster print
   karke table par lagao. Poster par restaurant ka naam aur
   "Scan karke menu dekhein" likha aata hai.

> **Zaroori note:** Jab website tumhare computer par chal rahi hai
> (localhost), to QR sirf isi computer par chalega — customers ke phone par
> nahi khulega. Pehle website ko internet par **deploy** karo, phir deploy
> wale link se QR dobara download karke table par lagao. QR wale page par
> link khud likh kar bhi QR bana sakte ho.

## Data kahan save hota hai?

Saara data (settings, menu, orders) is file mein hai:

```
server/data/db.json
```

- Ye file pehli dafa server chalne par khud ban jati hai.
- **Backup** lena hai to bas is file ki copy bana lo. Ya Admin se
  *Backup download karein (JSON)* wala button use karo, aur doosri jagah
  *Backup import karein* se wapas le aao.
- Item ki photos bhi isi file mein save hoti hain (photo browser mein chhoti
  karke bheji jati hai). Bohat zyada bari photos lagao ge to file bari ho
  jayegi, is liye normal size ki photos theek hain.

## Admin password (deploy se pehle zaroor parho)

- Apne computer par Admin bina password ke khula hai — test ke liye theek hai.
- Website internet par lagane se pehle server par **ADMIN_PASSWORD** set
  karna, warna koi bhi Admin mein ja kar menu change kar sakega.
  Masalan terminal mein: `ADMIN_PASSWORD=apna-password npm start`
  (hosting par ye environment variable settings mein set hota hai).
- Password set ho to Admin page password maangega.

## Vercel par deploy karna

Project Vercel ke liye tayyar hai (`vercel.json` + `api/index.js`):
backend wahan serverless function ke tor par chalta hai.

1. Vercel par **Add New → Project** aur GitHub repo
   `qr-menu-whatsapp-order` import karo.
2. Framework **Vite** hi rehne do, koi setting change nahi karni.
3. **Environment Variables** mein `ADMIN_PASSWORD` apna password set karo.
4. **Deploy** dabao. Deploy ke baad jo link mile, website khol kar
   Admin mein restaurant ka naam + WhatsApp number set karo, menu add
   karo, phir usi link se **QR download** karke table par lagao.

> **Zaroori warning:** Vercel par data **permanent save nahi hota**.
> Wahan file system temporary hai, is liye menu, settings aur orders
> function restart ya dobara deploy par reset ho sakte hain. Vercel
> demo/portfolio ke liye theek hai. Asal restaurant ke liye proper
> database (masalan MongoDB Atlas) add karna hoga, ya aisi hosting
> (Railway/Render/VPS) jahan `npm start` se server chale aur
> `server/data/db.json` mehfooz rahe.

## Folder structure

```
qr-menu-whatsapp-order/
├── START.bat          <- double-click karke chalao
├── vercel.json        <- Vercel deploy settings
├── api/
│   └── index.js       <- Vercel serverless backend entry
├── package.json
├── vite.config.js     <- frontend port 5175, /api proxy backend par
├── index.html
├── src/
│   ├── main.jsx
│   ├── App.jsx        <- Menu, Cart, Admin, Orders, QR — poori website
│   └── styles.css
└── server/
    ├── index.js       <- Node.js + Express backend (port 5000)
    └── data/
        └── db.json    <- saara data (khud banta hai)
```

## API (developers ke liye)

| Method | Route | Kaam |
|---|---|---|
| GET | `/api/health` | Server chal raha hai ya nahi |
| GET | `/api/menu` | Settings + menu items |
| PUT | `/api/settings` | Settings save (admin) |
| POST | `/api/items` | Item add (admin) |
| PUT | `/api/items/:id` | Item edit (admin) |
| DELETE | `/api/items/:id` | Item delete (admin) |
| POST | `/api/items/bulk` | Bulk items add (admin) |
| POST | `/api/orders` | Order save karo |
| GET | `/api/orders` | Saare orders (admin) |
| PATCH | `/api/orders/:id` | Order status change (admin) |
| DELETE | `/api/orders/:id` | Order delete (admin) |
| POST | `/api/admin/example-menu` | Example menu load (admin, test) |
| DELETE | `/api/admin/menu` | Saara menu delete (admin) |
| GET | `/api/admin/backup` | Backup JSON (admin) |
| POST | `/api/admin/restore` | Backup import (admin) |
