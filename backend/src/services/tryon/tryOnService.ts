import { createHash } from "node:crypto";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { ImageView, Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { s3 } from "../../middlewares/upload";
import { deleteImage, getImageUrl, toS3Key } from "../../utils/s3Utils";
import { getProviderOrder, getTryOnConfig, type TryOnConfig } from "./config";
import { countUsedToday, getDayWindow, resolveLimit } from "./quota";
import {
  ProviderName,
  runProvider,
  TryOnProviderError,
  TryOnRunResult,
} from "./providers";

const BUCKET = process.env.AWS_S3_BUCKET_NAME!;
const BUSY_MESSAGE = "มีงานที่กำลังประมวลผลอยู่ กรุณารอสักครู่";
const MAX_ITEMS = 4; // canvas 2x2
const CANVAS_PX = 1024; // ≤1MP ตามที่ BFL/fal แนะนำสำหรับ garment
const PERSON_MAX_PX = 1024;

export class TryOnInputError extends Error {
  constructor(message: string, public readonly status: number = 400) {
    super(message);
  }
}

export type TryOnItem = { product_id: string; color_id?: string | null };
export type TryOnSource = { type: "body" } | { type: "model"; model_id: string };

const VIEWS: Record<string, ImageView> = {
  front: "FRONT",
  back: "BACK",
  left: "LEFT",
  right: "RIGHT",
};

export const parseView = (v: unknown): ImageView | null =>
  typeof v === "string" ? VIEWS[v.toLowerCase()] ?? null : null;

// ---------- S3 helpers ----------
const getObjectBuffer = async (key: string): Promise<Buffer> => {
  const obj = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: toS3Key(key) }));
  return Buffer.from(await obj.Body!.transformToByteArray());
};

const putJpeg = async (key: string, body: Buffer) => {
  await s3.send(
    new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: "image/jpeg" })
  );
};

// ---------- resolve inputs ----------
const personKey = async (userId: string, source: TryOnSource, view: ImageView): Promise<string> => {
  if (source.type === "model") {
    const model = await prisma.model.findFirst({
      where: { id: source.model_id, is_active: true, is_selectable: true },
    });
    if (!model) throw new TryOnInputError("ไม่พบโมเดลที่เลือก", 404);
    const key = {
      FRONT: model.image_front,
      BACK: model.image_back,
      LEFT: model.image_left,
      RIGHT: model.image_right,
    }[view];
    if (!key) throw new TryOnInputError(`โมเดลนี้ไม่มีรูปด้าน ${view.toLowerCase()}`, 422);
    return key;
  }

  const body = await prisma.body.findFirst({
    where: { user_id: userId },
    orderBy: { recorded_at: "desc" },
    include: { images: { where: { angle: view.toLowerCase() } } },
  });
  const image = body?.images[0];
  if (!image) throw new TryOnInputError(`ยังไม่มีรูปร่างของคุณด้าน ${view.toLowerCase()}`, 422);
  return image.s3;
};

type ResolvedGarment = { keys: string[]; description: string; brandId: string; productId: string };

const resolveGarment = async (item: TryOnItem, view: ImageView): Promise<ResolvedGarment> => {
  const product = await prisma.product.findFirst({
    where: { id: item.product_id, is_active: true },
    include: {
      colors: true,
      images: {
        where: {
          view,
          quality_status: { not: "FAILED" },
          ...(item.color_id ? { color_id: item.color_id } : {}),
        },
        orderBy: { sort_order: "asc" },
      },
    },
  });
  if (!product) throw new TryOnInputError("ไม่พบสินค้าที่เลือก", 404);
  if (product.images.length === 0) {
    throw new TryOnInputError(`สินค้า "${product.name}" ไม่มีรูปด้าน ${view.toLowerCase()}`, 422);
  }

  // รูปทั้งชุด (SET/ไม่ระบุ) ใช้ได้เลย; ถ้ามีแต่ TOP/BOTTOM แยกท่อน ให้ใช้ทั้งสองท่อน
  const whole = product.images.find((i) => !i.piece || i.piece === "SET");
  const picked = whole
    ? [whole]
    : [
        product.images.find((i) => i.piece === "TOP"),
        product.images.find((i) => i.piece === "BOTTOM"),
      ].filter((i): i is NonNullable<typeof i> => Boolean(i));

  const colorId = item.color_id ?? picked[0].color_id;
  const color = product.colors.find((c) => c.id === colorId);
  return {
    keys: picked.map((i) => i.s3_key),
    description: [color?.name, product.name].filter(Boolean).join(" "),
    brandId: product.brand_id,
    productId: product.id,
  };
};

// ---------- canvas ----------
// API รับ garment ได้ช่องเดียว → รวมหลายชิ้นเป็น grid บนพื้นขาวตามที่ BFL docs แนะนำ
export const composeGarmentCanvas = async (keys: string[]): Promise<Buffer> => {
  const buffers = await Promise.all(keys.map(getObjectBuffer));
  if (buffers.length === 1) {
    return sharp(buffers[0])
      .rotate()
      .resize(CANVAS_PX, CANVAS_PX, { fit: "inside", withoutEnlargement: false })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 92 })
      .toBuffer();
  }
  const cols = Math.ceil(Math.sqrt(buffers.length));
  const rows = Math.ceil(buffers.length / cols);
  const cellW = Math.floor(CANVAS_PX / cols);
  const cellH = Math.floor(CANVAS_PX / rows);
  const cells = await Promise.all(
    buffers.map(async (buf, i) => ({
      input: await sharp(buf)
        .rotate()
        .resize(cellW, cellH, { fit: "contain", background: "#ffffff" })
        .flatten({ background: "#ffffff" })
        .toBuffer(),
      left: (i % cols) * cellW,
      top: Math.floor(i / cols) * cellH,
    }))
  );
  return sharp({
    create: { width: cellW * cols, height: cellH * rows, channels: 3, background: "#ffffff" },
  })
    .composite(cells)
    .jpeg({ quality: 92 })
    .toBuffer();
};

const preparePerson = (key: string) =>
  getObjectBuffer(key).then((buf) =>
    sharp(buf)
      .rotate()
      .resize(PERSON_MAX_PX, PERSON_MAX_PX, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 92 })
      .toBuffer()
  );

// ---------- prompt + cache key ----------
const buildPrompt = (config: TryOnConfig, garments: ResolvedGarment[]) =>
  config.prompt_template.replace("{garments}", garments.map((g) => g.description).join(", "));

// input ชุดเดียวกัน (รูปคน + รูปเสื้อผ้าตามลำดับ + prompt + มุม) → key เดียวกัน
// - ใช้ S3 key ของรูปจริง ไม่ใช่ id → ถ้าร้านเปลี่ยนรูปสินค้า หรือผู้ใช้อัปโหลดรูปตัวเองใหม่ จะ miss เอง
// - โมเดลของระบบ (รูปเดียวกันทุกคน) จึงแชร์ผลข้ามผู้ใช้ได้ ส่วนรูปของผู้ใช้เองเป็น key เฉพาะคน
const buildCacheKey = (
  personS3Key: string,
  garments: ResolvedGarment[],
  prompt: string,
  view: ImageView
) =>
  createHash("sha256")
    .update(JSON.stringify([personS3Key, garments.map((g) => g.keys), prompt, view]))
    .digest("hex");

// ---------- create job ----------
export type CreateTryOnParams = {
  userId: string;
  source: TryOnSource;
  view: ImageView;
  items: TryOnItem[];
  /** true = ข้าม cache แล้วสร้างใหม่ (ผู้ใช้กด "สร้างภาพใหม่") */
  regenerate?: boolean;
};

// คุมค่าใช้จ่าย: จำกัดงานค้างและโควตาต่อวันต่อผู้ใช้ (ไม่นับ cache / งานที่ล้มเหลว / ภาพที่คืนโควตาแล้ว)
// บัญชี unlimited ข้ามเฉพาะโควตารายวัน — ยังจำกัดงานพร้อมกันเพื่อกันกดรัว
//
// นับ + สร้าง log ต้องอยู่ใต้ lock ต่อผู้ใช้ ไม่งั้นคำขอที่มาพร้อมกันจะนับได้เลขเดียวกันแล้วผ่านทุกตัว
// ใช้ try lock (ได้ไม่ได้ตอบทันที) แทนการรอ เพื่อไม่ให้คนกดรัวยึด DB connection ไว้จนคนอื่นใช้ไม่ได้
const reserveTryOn = async (
  userId: string,
  config: TryOnConfig,
  data: Omit<Prisma.TryOnLogUncheckedCreateInput, "status">
) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { tryon_unlimited: true, daily_limit_override: true },
  });
  const { limit } = resolveLimit(config, user ?? { tryon_unlimited: false, daily_limit_override: null });

  return prisma.$transaction(
    async (tx) => {
      // lock ปล่อยเองเมื่อ transaction จบ
      const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(hashtextextended(${`tryon:${userId}`}, 0)) AS locked`;
      if (!lock?.locked) throw new TryOnInputError(BUSY_MESSAGE, 429);

      const pending = await tx.tryOnLog.count({ where: { user_id: userId, status: "PENDING" } });
      if (pending >= config.max_pending) throw new TryOnInputError(BUSY_MESSAGE, 429);

      if (limit !== null) {
        const used = await countUsedToday(userId, getDayWindow().start, tx);
        if (used >= limit) {
          throw new TryOnInputError(
            `ใช้ครบโควตาสร้างภาพวันนี้แล้ว (${used}/${limit} รูป) โควตาจะรีเซ็ตเที่ยงคืน`,
            429,
          );
        }
      }

      return tx.tryOnLog.create({ data: { ...data, status: "PENDING" } });
    },
    { maxWait: 10_000, timeout: 15_000 } // DB อยู่ต่าง region — ค่าเริ่มต้น 2/5 วินาทีสั้นไป
  );
};

export const createTryOn = async (params: CreateTryOnParams) => {
  const { userId, source, view, items, regenerate = false } = params;
  if (items.length < 1 || items.length > MAX_ITEMS) {
    throw new TryOnInputError(`เลือกสินค้าได้ 1–${MAX_ITEMS} ชิ้นต่อครั้ง`);
  }
  const config = await getTryOnConfig();

  const [pKey, garments] = await Promise.all([
    personKey(userId, source, view),
    Promise.all(items.map((i) => resolveGarment(i, view))),
  ]);

  const prompt = buildPrompt(config, garments);
  const cacheKey = buildCacheKey(pKey, garments, prompt, view);
  const baseData = {
    user_id: userId,
    brand_id: garments[0].brandId,
    product_id: garments[0].productId,
    model_id: source.type === "model" ? source.model_id : null,
    view,
    items: items as unknown as Prisma.InputJsonValue,
    prompt,
    cache_key: cacheKey,
  };

  // cache hit → ไม่เรียก provider ไม่เสียเงิน และไม่นับโควตา (เก็บเป็น log ของผู้ขอเพื่อให้มีประวัติ)
  if (!regenerate) {
    const hit = await prisma.tryOnLog.findFirst({
      where: { cache_key: cacheKey, status: "SUCCESS", result_s3_key: { not: null } },
      orderBy: { created_at: "desc" },
    });
    if (hit) {
      return prisma.tryOnLog.create({
        data: {
          ...baseData,
          status: "SUCCESS",
          provider: "cache",
          model: hit.model,
          result_s3_key: hit.result_s3_key,
          cost: 0,
          duration_ms: 0,
        },
      });
    }
  }

  if (getProviderOrder(config).length === 0) {
    throw new TryOnInputError("ฟีเจอร์ลองเสื้อยังไม่เปิดใช้งาน", 503);
  }

  const log = await reserveTryOn(userId, config, baseData);

  // รันเบื้องหลัง (pattern เดียวกับ productImageQuality) — client poll GET /tryon/:id
  void runTryOn(log.id, userId, pKey, garments).catch((err) =>
    console.error("[tryon] unexpected failure", log.id, err)
  );
  return log;
};

// ---------- run job ----------
const runTryOn = async (
  logId: string,
  userId: string,
  personS3Key: string,
  garments: ResolvedGarment[]
) => {
  const started = Date.now();
  const tempKeys: string[] = [];
  try {
    const config = await getTryOnConfig();
    const prompt = buildPrompt(config, garments);

    const [person, canvas] = await Promise.all([
      preparePerson(personS3Key),
      composeGarmentCanvas(garments.flatMap((g) => g.keys)),
    ]);
    const stamp = `${Date.now()}_${Math.round(Math.random() * 1e9)}`;
    const personTmp = `tryon-tmp/${userId}/${stamp}_person.jpg`;
    const garmentTmp = `tryon-tmp/${userId}/${stamp}_garment.jpg`;
    tempKeys.push(personTmp, garmentTmp);
    await Promise.all([putJpeg(personTmp, person), putJpeg(garmentTmp, canvas)]);
    const [personUrl, garmentUrl] = await Promise.all([
      getImageUrl(personTmp, 3600),
      getImageUrl(garmentTmp, 3600),
    ]);

    // ลอง provider หลัก ถ้าล้มด้วยสาเหตุที่ provider อื่นช่วยได้ (credit หมด/ล่ม/timeout) → ใช้ตัวสำรอง
    const order = getProviderOrder(config);

    let result: TryOnRunResult | null = null;
    let used: ProviderName = order[0];
    let lastError: TryOnProviderError | null = null;
    for (const provider of order) {
      try {
        result = await runProvider(provider, { personUrl, garmentUrl, prompt });
        used = provider;
        break;
      } catch (err) {
        lastError =
          err instanceof TryOnProviderError
            ? err
            : new TryOnProviderError(String(err), "PROVIDER_ERROR", true);
        console.error(`[tryon] ${provider} failed (${lastError.code}): ${lastError.message}`);
        if (!lastError.retryable) break;
      }
    }
    if (!result) throw lastError ?? new TryOnProviderError("no provider", "NO_PROVIDER", false);

    // URL ของ provider ไม่ถาวร → ดาวน์โหลดเก็บลง S3 ของเรา
    const res = await fetch(result.imageUrl);
    if (!res.ok) throw new TryOnProviderError(`download failed (${res.status})`, "DOWNLOAD_FAILED", false);
    const resultKey = `tryon/${userId}/${stamp}.jpg`;
    await putJpeg(resultKey, Buffer.from(await res.arrayBuffer()));

    await prisma.tryOnLog.update({
      where: { id: logId },
      data: {
        status: "SUCCESS",
        provider: used,
        model: result.model,
        request_id: result.requestId,
        prompt,
        cost: result.cost,
        result_s3_key: resultKey,
        duration_ms: Date.now() - started,
      },
    });
  } catch (err) {
    const code = err instanceof TryOnProviderError ? err.code : "INTERNAL_ERROR";
    console.error("[tryon] failed", logId, err);
    await prisma.tryOnLog
      .update({
        where: { id: logId },
        data: { status: "FAILED", error_code: code, duration_ms: Date.now() - started },
      })
      .catch(() => undefined);
  } finally {
    await Promise.all(tempKeys.map((k) => deleteImage(k).catch(() => undefined)));
  }
};

// ---------- read ----------
export const serializeTryOn = async (log: {
  id: string;
  status: string;
  error_code: string | null;
  view: ImageView | null;
  result_s3_key: string | null;
  created_at: Date;
  provider?: string | null;
  refunded_at?: Date | null;
  _count?: { aiReports: number };
}) => {
  const reported = (log._count?.aiReports ?? 0) > 0;
  return {
    id: log.id,
    status: log.status,
    error_code: log.error_code,
    view: log.view?.toLowerCase() ?? null,
    image_url: log.result_s3_key ? await getImageUrl(log.result_s3_key) : null,
    created_at: log.created_at,
    // เคยถูกรายงานแล้ว (สถานะใดก็ได้) → frontend แสดง "ถูกรายงานแล้ว" แทนปุ่มรายงาน
    reported,
    // รายงานเพื่อขอคืนโควตาได้: gen สำเร็จจริง (ไม่ใช่ cache), วันนี้, ยังไม่คืนโควตา, ยังไม่เคยถูกรายงาน — เงื่อนไขเดียวกับ GET /tryon/reportable
    reportable:
      !reported &&
      log.status === "SUCCESS" &&
      log.provider !== "cache" &&
      !log.refunded_at &&
      log.created_at >= getDayWindow().start,
  };
};
