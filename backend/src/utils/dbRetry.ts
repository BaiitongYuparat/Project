// connection ไป RDS ขาดกลางทางเป็นครั้งคราว (ETIMEDOUT) ทำให้ request ล้มทั้งที่
// query เองไม่มีปัญหา — helper นี้ใช้ retry เฉพาะ error ระดับ connection เท่านั้น
const TRANSIENT_DB_CODES = new Set([
  "P1001", // Can't reach database server
  "P1002", // Database server timed out
  "P1008", // Operation timed out
  "P1017", // Server has closed the connection
  "P2024", // Timed out fetching a connection from the pool
  "P2037", // Too many database connections
]);

type DbErrorLike = {
  code?: string;
  name?: string;
  meta?: Record<string, unknown>;
  cause?: { kind?: string };
};

export const isTransientDbError = (error: unknown): boolean => {
  const err = typeof error === "object" && error !== null ? (error as DbErrorLike) : undefined;
  if (!err) return false;

  if (err.code && TRANSIENT_DB_CODES.has(err.code)) return true;

  // Prisma 6.19 + @prisma/adapter-pg map ETIMEDOUT เป็น kind "SocketTimeout"
  // แต่ query engine เวอร์ชันนี้ deserialize kind นี้ไม่ได้ จึงออกมาเป็น P2010/InvalidArg
  if (err.code === "P2010") {
    const meta = (err.meta ?? {}) as {
      code?: string;
      message?: string;
      driverAdapterError?: { cause?: { kind?: string } };
    };

    if (meta.driverAdapterError?.cause?.kind === "SocketTimeout") return true;
    if (
      meta.code === "InvalidArg" &&
      typeof meta.message === "string" &&
      /SocketTimeout|timed out/i.test(meta.message)
    ) {
      return true;
    }
  }

  return err.name === "DriverAdapterError" && err.cause?.kind === "SocketTimeout";
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// ใช้กับงานอ่าน (idempotent) เท่านั้น เช่น findMany — ไม่ควรครอบ write
export const withDbRetry = async <T>(
  operation: () => Promise<T>,
  { attempts = 2, delayMs = 250 }: { attempts?: number; delayMs?: number } = {}
): Promise<T> => {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !isTransientDbError(error)) throw error;
      await sleep(delayMs);
    }
  }

  throw lastError;
};
