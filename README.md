# lotto-bridge-linebot

Bridge + Cache ผลหวย และ LINE OA webhook ในตัวเดียว

## คุณสมบัติ
- ดึงผลจาก `UPSTREAM_URL` (ดีฟอลต์: https://api.lotteryresulte.org/results)
- แคชในหน่วยความจำ (ตั้งช่วงเวลา REFRESH_MS)
- เปิด REST API ของคุณเอง
- รองรับ LINE OA Webhook (ตอบตามชื่อหวย)

## การติดตั้ง
```bash
npm install
cp .env.example .env
# แก้ .env ให้เรียบร้อย
npm start
```

### Endpoint
- `GET /health` — สถานะ
- `GET /api/results` — ทั้งก้อน
- `GET /api/results/:key` — รายการเดียว

### LINE Webhook
ตั้งค่า `.env` ให้ครบ จากนั้นตั้ง Webhook URL เป็น `https://yourdomain.com/webhook`

## Deploy
- ใช้ PM2, systemd, Docker ได้ตามถนัด
# niranam
# lotto-bridge-linebot
