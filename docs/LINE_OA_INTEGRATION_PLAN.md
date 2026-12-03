# แผนเตรียมโครงเชื่อมต่อ LINE OA (Messaging API + Webhook + Rich Menu + Flex Message)

ต่อยอดบน branch `feat/clinic-storefront` ใน `/Users/ballbadboy/OpenBot/Shared/ATGG-lab-order-miniapp`

## ขอบเขตและข้อจำกัดความปลอดภัย (บังคับ)
- **รันเฉพาะในเครื่องนี้ (`http://127.0.0.1:3456`)** ด้วยข้อมูลสมมติเท่านั้น
- **ห้ามนำขึ้นออนไลน์ ห้ามแตะบัญชี LINE จริง (LINE Developers / LINE OA) ห้ามยิงข้อความออกหาคนจริง**
- **ห้ามเขียนคีย์ โทเคน หรือ Channel Secret ลงในโค้ด หรือใน `data/*.json` หรือ git** — รองรับการอ่าน secret จริงจาก environment variables (`.env` ที่กันไว้ใน `.gitignore`) เท่านั้น และอัปเดต `.env.example` ให้ครบ
- **ห้ามใส่ข้อมูลคนไข้ใด ๆ** (ชื่อคนไข้, เลขบัตร 13 หลัก, ผลตรวจ, วันเกิด) ในข้อความหรือ Flex Message ที่ส่งผ่าน LINE — ใส่เฉพาะรหัสคำสั่งซื้อ ชื่อคลินิก จำนวนชุด และสถานะตามหลัก CTO/General Counsel
- ห้ามเปลี่ยนราคาอ้างอิงใน `src/data/catalog.json`

## สิ่งที่ต้องสร้าง
1. **โมดูลสร้างการ์ด LINE Flex Message และตัวส่งแบบปลอดภัย (`server/lineMessaging.mjs`)**
   - ฟังก์ชันสร้าง Flex Message JSON (Bubble) 2 แบบ (PDPA-safe ไม่มีข้อมูลคนไข้):
     1. **การ์ดยืนยันคำสั่งซื้อใหม่** (`order_created`): แสดงรหัสคำสั่งซื้อ, ชื่อคลินิก, จำนวนชุดตรวจรวม, ยอดอ้างอิง/ยอดหน้าร้าน, ช่องทางชำระเงิน และสถานะ `รอ ATGG ตรวจสอบ` + ปุ่ม URI เปิดดูสถานะในแอป
     2. **การ์ดอัปเดตสถานะคำสั่งซื้อ** (`order_status_updated`): แสดงรหัสคำสั่งซื้อ, สถานะล่าสุด, บันทึกจาก ATGG และเวลาอัปเดต (เมื่อสถานะเป็น `result_sent_to_doctor` ให้ย้ำว่า "ATGenes ส่งผลถึงแพทย์โดยตรง ไม่มีไฟล์ผลตรวจในแชทนี้")
   - ฟังก์ชัน `dispatchClinicLineNotification(clinic, payload)`:
     - โหมดต้นแบบในเครื่อง (`mock` — ค่าเริ่มต้นเมื่อไม่ตั้ง `LINE_LIVE_SEND_ENABLED=true` และไม่มี token ใน `.env`): ไม่เรียก API ภายนอก แต่บันทึกประวัติการส่งจำลองลง `data/line-dispatch-log.json` (กันไว้ใน `.gitignore`) พร้อมคืน Flex JSON + สถานะ `simulated`
     - โหมดพร้อมเชื่อมจริงในอนาคต: ตรวจหา token จาก env ตามรหัสร้าน (เช่น `LINE_OA_ACCESS_TOKEN_<CLINIC_ENV_KEY>` หรือ `LINE_CHANNEL_ACCESS_TOKEN`) และรองรับส่งผ่าน LINE Messaging API (`https://api.line.me/v2/bot/message/push`) เฉพาะเมื่อเปิด `LINE_LIVE_SEND_ENABLED=true`
   - ฟังก์ชันตรวจลายเซ็น Webhook (`verifyLineSignature(rawBody, signatureHeader, channelSecret)` ด้วย HMAC-SHA256 + timingSafeEqual)

2. **API ฝั่ง local server (`server/index.mjs`)**
   - `POST /api/line/webhook/:clinicSlug`:
     - รับ Webhook event จาก LINE Messaging API (อ่าน raw body, ตรวจ `X-Line-Signature` เมื่อมี secret ตั้งใน env หรือรองรับโหมดทดสอบในเครื่องเมื่อส่ง header `X-Mock-Webhook: true`)
     - ตอบกลับ 200 OK พร้อมสรุป event ที่รับ (เช่น `follow`, `message`, `postback`) และบันทึกลง log ในเครื่อง
   - `POST /api/line/preview`:
     - รับ `{ clinicSlug, orderId?, eventType: 'order_created' | 'order_status_updated' }` คืนค่า Flex Message JSON + ข้อความ fallback + ข้อมูลปลายทางจำลอง
   - `POST /api/line/test-dispatch`:
     - ทดสอบยิงแจ้งเตือนจำลอง (dry-run ในเครื่องเท่านั้น ไม่ยิงออกอินเทอร์เน็ต) และคืนรายการ log ล่าสุด
   - `GET /api/line/logs?clinicSlug=...`:
     - คืนประวัติการส่งแจ้งเตือนจำลองและ Webhook events ล่าสุดของคลินิกนั้น
   - ผูกการสร้างคำสั่งซื้อใหม่ (`POST /api/orders`) และการเปลี่ยนสถานะ (`PATCH /api/orders/:id/status`) ให้สร้างบันทึกแจ้งเตือนจำลอง (mock dispatch) เข้า log ของคลินิกนั้นอัตโนมัติ (เฉพาะเมื่อคลินิกเปิด `lineMessagingWebhookReady`)

3. **อัปเกรดแท็บ LINE OA ในหน้าหลังบ้านคลินิก (`src/components/ClinicAdminView.tsx`)**
   - **ตัวสร้างลิงก์ติด Rich Menu**:
     - แสดงทั้งลิงก์พรีวิวในเครื่อง (`http://localhost:3456/?clinic=<slug>`) และลิงก์รูปแบบ LIFF สำหรับใช้จริง (`https://liff.line.me/<VITE_LIFF_ID>?clinic=<slug>`) พร้อมปุ่มคัดลอก 1 คลิก
     - แสดงขั้นตอนสั้น ๆ 3 ขั้นสำหรับการนำลิงก์ไปวางใน LINE Official Account Manager → Rich Menu
   - **ตั้งค่า Webhook & เช็กลิสต์ Messaging API**:
     - แสดง Webhook URL สำหรับคลินิกนั้น (`https://<your-https-domain>/api/line/webhook/<slug>`) พร้อมปุ่มคัดลอก
     - แสดงชื่อตัวแปร `.env` ที่ต้องตั้งเมื่อขึ้นเซิร์ฟเวอร์จริง (เช่น `LINE_OA_CHANNEL_SECRET_<KEY>`, `LINE_OA_ACCESS_TOKEN_<KEY>`) โดย**ไม่มีช่องเก็บ Secret/Token ในเบราว์เซอร์หรือไฟล์ JSON ธรรมดา** เพื่อความปลอดภัย
   - **พรีวิวการ์ดแจ้งเตือน LINE (Flex Message Preview) + ทดสอบส่งจำลอง**:
     - แสดงจำลองหน้าตาการ์ดแชท LINE สวยงามสมจริง (สลับดูแบบ "คำสั่งซื้อใหม่" กับ "อัปเดตสถานะ" ได้ และดู JSON ดิบได้)
     - ปุ่ม **"ทดสอบยิงแจ้งเตือนจำลอง (ในเครื่อง)"** และ **"ทดสอบรับ Webhook จำลอง"** พร้อมแสดงประวัติ log ล่าสุด 5 รายการด้านล่าง

4. **อัปเดต `.env.example`, `.gitignore`, API Tests และการทดสอบจริง**
   - เพิ่มตัวแปรตัวอย่างใน `.env.example` (ไม่มีค่าจริง) และเพิ่ม `data/line-dispatch-log.json` ใน `.gitignore`
   - เพิ่ม test cases ใน `scripts/test_api.mjs`: ตรวจ HMAC signature verification (ผ่านเมื่อลายเซ็นถูก / ปฏิเสธ 401 เมื่อลายเซ็นผิด), ทดสอบ mock webhook, ทดสอบ Flex Message preview & mock dispatch และตรวจว่าไม่มีข้อมูลคนไข้ใน payload
   - รัน `npm run build` และ `npm run test:api` ให้ผ่านทั้งหมด
   - รีสตาร์ตเซิร์ฟเวอร์ที่ `http://127.0.0.1:3456` และตรวจหน้าจอจริงทั้งมือถือ (`390×844` และ `360×780` ไม่มี horizontal overflow) และจอคอม
