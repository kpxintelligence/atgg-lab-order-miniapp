# ATGG Lab Order — ต้นแบบ LINE MINI App และหน้าร้านคลินิก (Multi-tenant Storefront)

ต้นแบบเว็บแอปสำหรับหน้าร้านคลินิกสั่งซื้อชุดตรวจแล็บจาก **ATGG** (ผู้ขาย) โดย **ATGenes** (บริษัทในเครือ) เป็นห้องปฏิบัติการผู้ตรวจ  
**สถานะ:** ต้นแบบสำหรับสาธิตบนเครื่องนี้เท่านั้น (`localhost`) · ข้อมูลคลินิกและคำสั่งซื้อทั้งหมดเป็นข้อมูลสมมติ · ยังไม่มีการชำระเงินจริง · ยังไม่เชื่อมต่อบัญชี LINE จริง · ไม่เก็บข้อมูลคนไข้

## เวอร์ชันหลักและกติกา Git
- **Branch หลักสำหรับการพัฒนาต่อจากนี้:** `feat/clinic-storefront` (ครอบคลุมหน้าร้านคลินิก Multi-tenant, หลังบ้านคลินิก, Dashboard ยอดขายรายสาขา, พรีวิว LINE OA Flex/Mock Webhook, PromptPay QR จำลอง และระบบระงับราคาชั่วคราว `priceHoldConfig.json`)
- **ห้ามรวม (merge) เข้า `main`** โดยไม่ได้รับอนุมัติจาก CEO
- **กติกาการทำงาน:** ต้อง `git commit` งานทุกครั้งเมื่อจบช่วงงาน ห้ามปล่อยงานค้างแบบไม่ commit (และกันโฟลเดอร์ชั่วคราวเช่น `.omc/`, `data/*.json`, `data/uploads/`, `.env` ไว้ใน `.gitignore`)

## วิธีเปิดใช้งานและทดสอบในเครื่องนี้

```bash
cd /Users/ballbadboy/OpenBot/Shared/ATGG-lab-order-miniapp
npm install
npm run build
npm start
```

รันชุดทดสอบ API (ขณะที่เซิร์ฟเวอร์เปิดอยู่ที่พอร์ต `3456`):
```bash
npm run test:api
```

เปิดเบราว์เซอร์ไปที่:
- **หน้าร้านคลินิก (Storefront):** `http://localhost:3456` (หรือระบุคลินิก `http://localhost:3456/?clinic=lumpini-wellness`)
- **หลังบ้านคลินิก (Clinic Admin):** `http://localhost:3456/#clinic-admin`
- **แดชบอร์ดยอดขายรายสาขา (Dashboard):** `http://localhost:3456/#dashboard`
- **หลังบ้าน ATGG (Super Admin):** `http://localhost:3456/#admin`

## แหล่งข้อมูลแค็ตตาล็อกและรายการรอยืนยันราคา (Price Hold)
- แค็ตตาล็อกกลางอยู่ที่ `src/data/catalog.json` (41 รายการสถานะ "ปัจจุบัน" จากไฟล์ราคา ATGenes ณ 28 พ.ย. 2569) — **ห้ามแก้ไขตัวเลขราคาใน `catalog.json` เอง**
- รายการที่ระงับการสั่งซื้อชั่วคราวตามมติ CEO รวมไว้ไฟล์เดียวที่ **`src/data/priceHoldConfig.json`** (ปัจจุบัน: `ATG-G05` และ `ATG-G06` แสดงป้าย **"รอยืนยันราคา"** ปิดการเพิ่มลงตะกร้า/ตั้งราคาขาย และ API `POST /api/orders` ปฏิเสธด้วย HTTP `400`) เมื่อ ATGenes ยืนยันราคาแล้วสามารถปลดล็อกได้จากการนำรหัสออกจาก `heldCodes` ในไฟล์นี้ไฟล์เดียว

## การเชื่อมต่อ LINE MINI App / Messaging API ในอนาคต
- เตรียมตัวเชื่อม `@line/liff` ใน `src/lib/liffAdapter.ts` และ LINE Messaging API (Flex + HMAC Webhook) ใน `server/lineMessaging.mjs`
- โหมดเริ่มต้นในเครื่องเป็น `mock` (`LINE_LIVE_SEND_ENABLED=false`) ไม่ยิงออกบัญชี LINE จริง เมื่อได้รับอนุมัติขึ้นระบบจริงให้ตั้งค่าผ่าน `.env` ตาม `.env.example` (ห้ามเขียนคีย์หรือโทเคนลงในโค้ดหรือ git)
