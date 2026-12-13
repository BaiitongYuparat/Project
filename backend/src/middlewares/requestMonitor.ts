import { Request, Response, NextFunction } from "express";
import { prisma } from "../../lib/prisma";
import { getAlertConfig, raiseAlert } from "../services/alertService";

// เฝ้าดูพฤติกรรมผิดปกติของ request แล้วสร้าง SystemAlert ให้ Super Admin (แจ้งเตือนอย่างเดียว ไม่บล็อก)
// ตัวนับเป็น in-memory ต่อ instance — หายเมื่อ restart (ตามที่ตกลงไว้ ถ้าขยายหลาย instance ค่อยย้ายไป Redis)

type Counter = Map<string, number[]>;

const floodHits: Counter = new Map(); // key: user:<id> | ip:<ip>
const authFailHits: Counter = new Map(); // key: ip

const COOLDOWN_MS = 60_000; // raise ซ้ำต้นเหตุเดิมได้ไม่เกินนาทีละครั้ง (กันยิง DB ทุก request)
const lastRaised = new Map<string, number>();

// บันทึก 1 hit แล้วคืนจำนวน hit ในหน้าต่างเวลา
const hit = (store: Counter, key: string, windowMs: number): number => {
  const now = Date.now();
  const recent = (store.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  store.set(key, recent);
  return recent.length;
};

const shouldRaise = (key: string): boolean => {
  const now = Date.now();
  const last = lastRaised.get(key) ?? 0;
  if (now - last < COOLDOWN_MS) return false;
  lastRaised.set(key, now);
  return true;
};

// ล้าง bucket ที่หมดอายุ กัน memory โต (เรียกทุก 5 นาที)
const prune = () => {
  const now = Date.now();
  const maxAge = 10 * 60_000;
  for (const store of [floodHits, authFailHits]) {
    for (const [k, arr] of store) {
      if (!arr.length || now - arr[arr.length - 1] > maxAge) store.delete(k);
    }
  }
  for (const [k, t] of lastRaised) if (now - t > maxAge) lastRaised.delete(k);
};
setInterval(prune, 5 * 60_000).unref();

// แนบอีเมลบัญชีต้นเหตุ ให้ Super Admin ค้นหา/ระงับได้ทันที (ทำเฉพาะตอน raise จริง ไม่ใช่ทุก request)
const userEmail = async (id?: string | null): Promise<string | null> => {
  if (!id) return null;
  const u = await prisma.user.findUnique({ where: { id }, select: { email: true } });
  return u?.email ?? null;
};

const severityFor = (count: number, threshold: number) =>
  count >= threshold * 3 ? "CRITICAL" : "WARN";

export const requestMonitor = (req: Request, res: Response, next: NextFunction) => {
  if (req.method === "OPTIONS") return next();

  // อ่านตอน request เข้ามา — หลัง response จบ socket/route ถูกล้างแล้ว (ip เป็น undefined)
  const ip = req.ip ?? req.socket?.remoteAddress ?? "unknown";
  const path = req.originalUrl.split("?")[0];
  const firstSegment = "/" + (path.split("/")[1] ?? "");

  res.on("finish", () => {
    void (async () => {
      try {
        const cfg = await getAlertConfig();
        if (!cfg.enabled) return;

        // authMiddleware ทำงานใน router หลัง monitor จึงอ่าน user/admin ตอน finish
        const userId = req.user?.id ?? req.admin?.id;
        const endpoint = `${req.method} ${path}`;

        // 1) ยิง API รัว — นับต่อบัญชี (ถ้า login แล้ว) ไม่งั้นต่อ IP
        const floodKey = userId ? `user:${userId}` : `ip:${ip}`;
        const floodCount = hit(floodHits, floodKey, 60_000);
        if (floodCount >= cfg.flood_per_min && shouldRaise(`API_FLOOD:${floodKey}`)) {
          await raiseAlert({
            type: "API_FLOOD",
            severity: severityFor(floodCount, cfg.flood_per_min),
            title: `ยิง API ถี่ผิดปกติ (${floodCount} ครั้ง/นาที)`,
            dedupeKey: `API_FLOOD:${floodKey}`,
            detail: { ip, user_id: req.user?.id ?? null, user_email: await userEmail(req.user?.id), admin_id: req.admin?.id ?? null, endpoint, requests: floodCount, window_sec: 60 },
          });
        }

        // 2) auth ล้มเหลวซ้ำ (login Google ไม่ผ่าน / ถูกปฏิเสธ) ต่อ IP
        const isAuthPath = firstSegment === "/auth" || firstSegment === "/admin-auth";
        if (isAuthPath && (res.statusCode === 401 || res.statusCode === 403)) {
          const fails = hit(authFailHits, ip, 5 * 60_000);
          if (fails >= cfg.auth_fail_per_5min && shouldRaise(`AUTH_FAILURE:${ip}`)) {
            await raiseAlert({
              type: "AUTH_FAILURE",
              severity: severityFor(fails, cfg.auth_fail_per_5min),
              title: `เข้าสู่ระบบล้มเหลวซ้ำ ${fails} ครั้งใน 5 นาที`,
              dedupeKey: `AUTH_FAILURE:${ip}`,
              detail: { ip, endpoint, failures: fails, window_sec: 300 },
            });
          }
        }
      } catch (err) {
        console.error("requestMonitor error:", err);
      }
    })();
  });

  next();
};
