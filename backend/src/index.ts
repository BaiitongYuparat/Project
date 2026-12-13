import "dotenv/config";
import express from "express";
import userRoutes from "./routes/userRoutes";
import authRoutes from "./routes/authRoutes";
import adminAuthRoutes from "./routes/adminAuthRoutes";
import bodyRoutes from "./routes/bodyRoutes";
import cors from "cors";
import cookieParser from "cookie-parser";
import { authMiddleware } from "./middlewares/auth";
import { startAlertDetectors } from "./services/alertDetectors";
import { startStaleTryOnSweeper } from "./services/tryon/staleJobs";
import { configureTrustProxy } from "./utils/trustProxy";
import { requestMonitor } from "./middlewares/requestMonitor";

import imageRoutes from "./routes/imageRoutes";
import clothingRoutes from "./routes/clothingRoutes";
import bodyTypeRoutes from './routes/bodyTypeRoutes'; 

import userconsentRoutes from "./routes/userconsentRoutes";
import brandRoutes from "./routes/brandRoutes";
import publicRoutes from "./routes/publicRoutes";
import adminRoutes from "./routes/adminRoutes";
import appealRoutes from "./routes/appealRoutes";
import aiReportRoutes from "./routes/aiReportRoutes";
import favoriteRoutes from "./routes/favoriteRoutes";
import tryonRoutes from "./routes/tryonRoutes";
import stylistRoutes from "./routes/stylistRoutes";

const app = express();
// จำนวน proxy หน้า backend (TRUST_PROXY_HOPS) — ให้ req.ip เป็น IP จริงของ client เมื่ออยู่หลัง ALB/Nginx
configureTrustProxy(app);
app.use(express.json());
app.use(cookieParser());
// เฝ้า request ผิดปกติ → SystemAlert (แจ้งเตือนอย่างเดียว ไม่บล็อก)
app.use(requestMonitor);
// เว็บร้านค้า (5173) + แอปผู้ดูแลแยก (5174) — ตอน production เพิ่ม domain ของแอปผู้ดูแลที่นี่
app.use(cors({
  origin: ["http://localhost:5173", "http://localhost:5174"],
  credentials: true,
}));

app.use("/user", authMiddleware, userRoutes);
app.use("/auth", authRoutes);
app.use("/admin-auth", adminAuthRoutes);
app.use("/body", authMiddleware, bodyRoutes);
// รายการโปรด (แทน localStorage เดิมของเว็บ — ใช้ร่วมกับแอป)
app.use("/favorites", authMiddleware, favoriteRoutes);
app.use("/images", authMiddleware, imageRoutes);
app.use("/clothings", authMiddleware, clothingRoutes);
app.use("/userconsent", authMiddleware, userconsentRoutes);
app.use("/tryon", authMiddleware, tryonRoutes);


app.use("/", publicRoutes);
app.use("/brands", brandRoutes);
app.use("/body-type", authMiddleware, bodyTypeRoutes);
// AI Mix & Match — ลุคตามโอกาส (ไม่จำกัดจำนวน) จากสินค้าในร้านค้า (หน้า AI Stylist)
app.use("/stylist", authMiddleware, stylistRoutes);
// รายงานปัญหาการใช้ AI จาก shopper
app.use("/ai-reports", authMiddleware, aiReportRoutes);
app.use("/admin", adminRoutes);
// คำร้องขอปลดระงับ — auth ด้วย appeal_token แยกจาก session ปกติ (บัญชีที่ถูกระงับ)
app.use("/appeals", appealRoutes);

startAlertDetectors();
// ปิดงานลองชุดที่ค้างจากการ restart
startStaleTryOnSweeper();

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));