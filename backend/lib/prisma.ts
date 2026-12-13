import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const connectionString = process.env.DATABASE_URL!.replace(/\?.*$/, "");

const adapter = new PrismaPg({
  connectionString,
  ssl: { rejectUnauthorized: false },
  // RDS อยู่ต่าง region — จำกัดเวลา connect และ recycle connection ที่ว่างนาน
  // เพื่อไม่ให้ request ค้างนานตอนเน็ตสะดุด / connection ตายกลางทาง
  max: 10,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
});

const prisma = new PrismaClient({ adapter });

export { prisma };
