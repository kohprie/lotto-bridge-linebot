// index.js
require("dotenv").config();
const express = require("express");
const axios = require("axios");
const { Client, middleware } = require("@line/bot-sdk");

const PORT = Number(process.env.PORT || 3000);
const UPSTREAM = process.env.UPSTREAM_URL || "https://api.lotteryresulte.org/results";
const REFRESH_MS = Number(process.env.REFRESH_MS || 60000);

// LINE config (optional: API still serves without webhook)
const LINE_OK = !!(process.env.CHANNEL_ACCESS_TOKEN && process.env.CHANNEL_SECRET);
const lineConfig = LINE_OK ? {
  channelAccessToken: process.env.CHANNEL_ACCESS_TOKEN,
  channelSecret: process.env.CHANNEL_SECRET
} : null;
const lineClient = LINE_OK ? new Client(lineConfig) : null;

const app = express();

// ===== In-memory cache =====
let CACHE = {
  updatedAt: null,
  data: null,
  index: {}
};

// helpers
const norm = (s) => (s || "").toString().trim().toLowerCase().replace(/\s+/g, " ");
function buildIndex(obj) {
  const idx = {};
  for (const [key, v] of Object.entries(obj || {})) {
    idx[norm(key)] = key;
    if (v && v.lotteryName) idx[norm(v.lotteryName)] = key;
  }
  return idx;
}
function formatResult(key, r) {
  const nums = [r.st1, r.st2, r.st3].filter(Boolean).join(" - ") || "-";
  const date = r.thaiDate || r.Date || "-";
  const time = r.time || "-";
  const name = r.lotteryName || key;
  return `📌 ${name}\n📅 ${date}\n🕒 ${time}\nเลข: ${nums}`;
}

const ALIASES = {
  "ลาวพิเศษ": "LAO_EXTA",
  "ดาวโจนส์": "DOW_JONES_VIP",
  "ดาวโจนส์ vip": "DOW_JONES_VIP",
  "ดาวโจนส์ star": "DOW_JONES_STAR",
  "นิกเกอิ เช้า vip": "NIKKEI_VIP_MORNING",
  "ฮานอย asean": "HANOL_ASEAN"
};

async function refresh() {
  try {
    const { data } = await axios.get(UPSTREAM, {
      timeout: 8000,
      headers: {
        "User-Agent": "YourLottoBridge/1.0 (contact: you@example.com)"
      }
    });
    CACHE = {
      updatedAt: new Date().toISOString(),
      data,
      index: buildIndex(data)
    };
  } catch (e) {
    console.error("upstream fetch failed:", e.message);
  }
}

refresh();
setInterval(refresh, REFRESH_MS);

// ===== REST API =====
app.get("/health", (req, res) => {
  res.json({
    ok: true,
    updatedAt: CACHE.updatedAt,
    hasData: !!CACHE.data,
    count: CACHE.data ? Object.keys(CACHE.data).length : 0
  });
});

app.get("/api/results", (req, res) => {
  if (!CACHE.data) return res.status(503).json({ ok: false, error: "no data yet" });
  res.json({ ok: true, updatedAt: CACHE.updatedAt, results: CACHE.data });
});

app.get("/api/results/:key", (req, res) => {
  const k = req.params.key;
  const r = CACHE.data?.[k];
  if (!r) return res.status(404).json({ ok: false, error: "not found" });
  res.json({ ok: true, updatedAt: CACHE.updatedAt, key: k, result: r, pretty: formatResult(k, r) });
});

// ===== LINE Webhook =====
if (LINE_OK) {
  app.post("/webhook", middleware(lineConfig), async (req, res) => {
    const events = req.body.events || [];
    await Promise.all(events.map(handleEvent));
    res.status(200).end();
  });

  async function handleEvent(event) {
    if (event.type !== "message" || event.message.type !== "text") return;
    const qRaw = (event.message.text || "").trim();
    const q = norm(qRaw);

    if (!CACHE.data) {
      return lineClient.replyMessage(event.replyToken, { type: "text", text: "ระบบกำลังอัปเดตผลล่าสุด โปรดลองอีกครั้งครับ" });
    }

    if (["help", "ช่วย", "คำสั่ง", "รายการ", "list"].includes(q)) {
      const keys = Object.keys(CACHE.data).slice(0, 20);
      const names = keys.map(k => (CACHE.data[k].lotteryName || k));
      return lineClient.replyMessage(event.replyToken, {
        type: "text",
        text: `พิมพ์ชื่อหวย/คีย์เพื่อดูผล เช่น:\n- ${names.slice(0,10).join("\n- ")}\n\nหรือพิมพ์คีย์โดยตรง เช่น ${keys.slice(0,5).join(", ")}`
      });
    }

    let key = ALIASES[qRaw.toLowerCase()];
    if (!key) key = CACHE.index[q];
    if (!key) {
      const hit = Object.entries(CACHE.index).find(([name]) => name.includes(q));
      if (hit) key = hit[1];
    }
    if (!key && CACHE.data[qRaw]) key = qRaw;

    if (!key) {
      return lineClient.replyMessage(event.replyToken, { type: "text", text: "ไม่พบหวยที่ระบุ ลองพิมพ์ “รายการ” เพื่อดูตัวอย่างครับ" });
    }

    const r = CACHE.data[key];
    if (!r) {
      return lineClient.replyMessage(event.replyToken, { type: "text", text: "ไม่พบผลของรายการนี้ในขณะนี้ครับ" });
    }

    return lineClient.replyMessage(event.replyToken, { type: "text", text: formatResult(key, r) });
  }
} else {
  console.log("LINE credentials not set — webhook is disabled. REST API still available.");
}

app.listen(PORT, () => console.log(`Server running on :${PORT}`));
