# Virtual Try-On Open Platform — Project Guide

> Reference doc for coding agents and developers: product spec, roles, flows, data model, and feature status.
> **Status legend:** ✅ implemented · 🚧 partial · 📝 planned (requirement only, not in code yet).
> Requirements marked **[REQ]** come from the product owner. Statuses verified against the codebase on 2026-11-09.

## 1. What the product is

An **open virtual try-on (VTO) platform**:

- **Brands/shops register through the web app.** After approval, they get a shop-admin back office.
- **Shoppers** use the **web** or the **mobile app** to browse products and try them on.
- Try-on is **AI-generated in a single step with Flux**: the shopper picks **multiple garments across categories — top, bottom, dress, accessories —** and gets one composed VTO image.
- **AI features:** body-type analysis & clothing recommendation, image quality checks (both shopper body photos and brand product photos), occasion-based recommendation, and mix & match.
- **Two admin layers:** a platform **super admin** (store approval/suspension, AI prompt editing, reports, AI rate limits) and per-brand **shop admins** (dashboard, product management, sub-admin management).

## 2. Repository layout

| Path | What it is | Stack | Dev command |
| --- | --- | --- | --- |
| `backend/` | REST API | Node + Express + Prisma (PostgreSQL) + JWT/Google OAuth + AWS S3 + Gemini | `npm run dev` (in `backend/`) |
| `frontend/` | Web app — shopper + shop admin + super admin | React 19 + Vite + Ionic React + react-router v7 + Redux Toolkit + Tailwind + zod + react-hook-form | `npm run dev` (in `frontend/`) |
| `myapp/` | Mobile app — shopper | Expo / React Native + Expo Router + nativewind + Redux | `npx expo start` (in `myapp/`) — **read `myapp/AGENTS.md` first** |

API collections live in `postman/` and `.postman/`.

## 3. Actors & roles

Roles are two-dimensional (`UserRole` and `BrandMemberRole` in the Prisma schema):

- `User.role`: `SUPER_ADMIN` | `USER`
- `BrandMember.role` (scoped to one brand): `OWNER` | `ADMIN`
- `Brand.status`: `PENDING` → `APPROVED` | `REJECTED` · [REQ] add a **suspended** state for rule-breaking stores

### Capability matrix

| Capability | Shopper | Brand OWNER | Brand ADMIN | Super admin |
| --- | :-: | :-: | :-: | :-: |
| Browse products, try-on, body profile | ✅ | — | — | — |
| Brand dashboard / demand analytics | — | ✅ | ✅ | — |
| Product management (images, details, sizes) | — | ✅ | ✅ | — |
| View member list | — | ✅ | ✅ (read-only) | — |
| Edit store profile (logo, description, address, phone, socials) | — | ✅ | ✅ | — |
| Change the store name | — | ✅ | ❌ **OWNER only** [REQ] | — |
| Change the store website (`store_url`) | — | ✅ (logged as a `BRAND_STORE_URL_CHANGED` system alert for the super admin) | ❌ **OWNER only** [REQ] | — |
| Add `ADMIN` members to own brand | — | ✅ | ❌ **OWNER only** [REQ] | — |
| Remove members | — | ✅ (never an `OWNER`) | ❌ **OWNER only** [REQ] | — |
| Change a member's role (demote `OWNER`→`ADMIN` etc.) | — | ✅ | ❌ **OWNER only** [REQ] | — |
| Promote a member to `OWNER` / change role to `OWNER` | — | ❌ **never — any role** [REQ] | ❌ **never** [REQ] | — (goes through the transfer request) |
| Request an ownership transfer (pick a new owner email) | — | ✅ [REQ] | ❌ | — |
| Approve / reject ownership-transfer requests | — | — | — | ✅ [REQ] |
| Approve / reject / suspend brands | — | — | — | ✅ [REQ] |
| Edit AI prompts | — | — | — | ✅ [REQ] |
| Reports + AI rate-limit management | — | — | — | ✅ [REQ] |

**Rule to enforce in the service layer** (`backend/src/services/brandAccessService.ts`), not just the UI: member management (add / remove / change role) is **OWNER-only** via `assertCanManageMember`; brand `ADMIN`s get read-only access to the member list (the UI hides the add/remove controls, the API returns 403). Nobody can delete or promote-to an `OWNER` from the shop side (see the ownership transfer rule). Social links are domain-checked (Facebook → facebook.com/fb.com, Instagram → instagram.com; LINE ID is a restricted charset). Platform-level data — brand `status`, `slug`, e-business registration document, ownership transfer — is never editable by shop admins; only a super admin can change it.

**Ownership transfer rule [REQ]:** changing a member's role to `OWNER` is impossible from the shop-admin side (no role, not even the current `OWNER`; blocked in the UI and in `updateBrandMemberRole`). To change ownership, the current `OWNER` submits a request (`OwnerTransferRequest`) specifying the new owner's email (any email — the account is upserted on approval). A **super admin** then approves/rejects it in the admin-frontend ("Owner Transfer Requests", `backend/src/routes/adminRoutes.ts` → `/admin/owner-transfer-requests`). On approval the new email becomes `OWNER` and the requesting owner is demoted to `ADMIN` automatically in one transaction. A brand can have only one `PENDING` request at a time.

## 4. Core flows

### 4.1 Shopper onboarding (✅ mostly implemented)
1. Sign up / sign in — email + **Google OAuth**; session via JWT cookies.
2. Accept terms (`UserConsent`): `body_data` (measurements → AI body-type / stylist) and `photo_analysis` (own photos → AI).
   - Enforced by the backend (`middlewares/requireConsent.ts`): without consent these return `403 { code: "CONSENT_REQUIRED", consent_type, message }`.
     - `body_data`: `POST/PUT /body`, `POST /body-type/analyze`, `POST /stylist/looks`
     - `photo_analysis`: `POST /images/verify/:angle`, `POST /images/body`, `POST /tryon` with `source.type = "body"` (platform models need no consent)
   - Web and app show a consent popup on that response, save the consent, then retry the original request. After sign-up, consent is viewed/withdrawn on the Privacy page (web: `/pages/profile/Privacy`; app: Settings → ความเป็นส่วนตัว); reading and deleting existing data never needs consent.
3. Fill body profile (`Body`: measurements, `Gender`).
4. Upload body photos (stored in S3) → **AI Image Quality Check** (Gemini) validates: real person, full body visible, correct angle (front / back / left / right), clear and well lit → `APPROVED` / `REJECTED` with reason.
5. **AI Body-type** analysis (`BodyType`) → body-shape classification + suitable clothing recommendations.

### 4.2 Try-on generation (📝 core next step)
1. Shopper browses products and selects **one or more garments** across categories (top / bottom / dress / accessories).
2. The selection is sent for **single-step Flux VTO generation** producing one composed image.
3. Progress tracked in `TryOnLog`: `PENDING` → `SUCCESS` | `FAILED`.

### 4.3 Brand onboarding (🚧)
1. Brand registers via the web → `Brand` created with status `PENDING`.
2. Super admin reviews and approves (`APPROVED`) or rejects (`REJECTED`); violators get **suspended** [REQ].
3. Owner invites staff (`BrandInvite` + `InviteStatus`) who become `BrandMember`s.

### 4.4 Product management — brand side (🚧)
- CRUD products: images, details, and **size charts** (`ProductSizeChart`).
- Product image upload → **AI Image Quality Check (product side)** → `ProductImageQualityStatus`: `PENDING` / `PASSED` / `FAILED`.
- Engagement analytics: `ProductClick` and `TryOnLog` feed the shop dashboard [REQ].

## 5. AI features & status

| Feature | Side | Engine | Status |
| --- | --- | --- | --- |
| Image Quality Check — body photos | Shopper | Gemini (`@google/genai`, structured JSON schema) | ✅ `bodyImageValidationService.checkBodyImage` (prompt โหลดจาก DB) |
| Image Quality Check — product photos | Brand | Gemini | ✅ `productImageQuality` |
| AI Body-type (shape analysis + recommendations) | Shopper | Gemini (`bodyTypeService`) | ✅ |
| **VTO generation — single-step, multi-garment** | Shopper | **Flux** | 📝 build next |
| AI Recommendation (by occasion) | Shopper | TBD | 📝 planned |
| System Alerts | Super admin | — | ✅ แจ้งเตือนเมื่อระบบตรวจพบความผิดปกติ: `API_FLOOD` (ยิง API ถี่ต่อบัญชี/IP), `AUTH_FAILURE` (login ล้มเหลวซ้ำต่อ IP), `AI_ERROR_SPIKE` / `AI_COST_SPIKE` (ตรวจเป็นรอบทุก 5 นาที). **แจ้งเตือนอย่างเดียว ไม่บล็อกอัตโนมัติ** — Super Admin ระงับบัญชีเองที่ User Management. ตัวนับ request เป็น in-memory ต่อ instance (`middlewares/requestMonitor.ts`), alert เก็บที่ตาราง `system_alerts` (dedupe ต้นเหตุเดียวกันภายใน 15 นาที → เพิ่ม `count`), เกณฑ์เก็บใน `ai_configs.alerts` ปรับที่หน้า **System**. หน้า `pages/SuperAdmin/alerts` + badge ที่ sidebar (poll 60 วิ). API: `/admin/alerts` (`GET`, `/summary`, `/config`, `PATCH /:id`) |
| AI Mix & Match (ลุคตามโอกาสจากสินค้าในร้าน ไม่จำกัดจำนวน, ชิ้นซ้ำข้ามลุคได้ — หน้า AI Stylist แสดงหน้าละ 6 + page bar) | Shopper | Gemini (`mixAndMatchService`, `POST /stylist/looks`) | ✅ |
| Admin-editable AI prompts | Super admin | — | 🚧 UI + API + versioning/test playground (prompt 3 ตัวแรกย้ายมาอยู่ DB แล้ว) |
| AI rate limiting | Platform | — | ✅ โควตา gen รูปต่อบัญชีต่อวัน (ค่ากลางเริ่มต้น **3 รูป/วัน**, รีเซ็ตเที่ยงคืนเวลาไทย) — super admin ตั้งค่ากลาง/งานพร้อมกัน/เปิด-ปิดที่หน้า **System** (`ai_configs.tryon`: `daily_limit`, `max_pending`, `limit_enabled`) และตั้ง **override รายบัญชี / Unlimited** (บัญชีทดลอง) ที่หน้า **User Management** (`PATCH /admin/users/:id/tryon-quota`). นับเฉพาะ `SUCCESS`/`PENDING` ที่ไม่ใช่ cache และไม่ถูกคืน; `FAILED` ไม่นับ. Shopper ดูโควตาที่ `GET /tryon/quota` |
| Reports management | Super admin | — | ✅ shopper แจ้ง **ภาพที่ AI สร้างผิดพลาด** จากเมนูโปรไฟล์ (`POST /ai-reports`) + หน้า Super Admin "AI Reports" (`pages/SuperAdmin/reports`, อนุมัติ/ปฏิเสธผ่าน `/admin/ai-reports`; อนุมัติ = **คืนโควตา gen 1 รูป** ของภาพที่รายงาน: ปุ่ม "รายงานภาพนี้" ส่ง `try_on_log_id` → ตอนอนุมัติตั้ง `try_on_logs.refunded_at` ซึ่งไม่นับเข้าโควตารายวัน; ถอนอนุมัติ = ตัดกลับ) |

**Conventions for AI work:**
- Prompts must be **editable from the super-admin panel** [REQ] — keep prompts in DB/config, never hardcoded in service files.
- Follow the existing pattern in `backend/src/services/bodyImageValidationService.ts` / `productImageQuality.ts`: force `responseMimeType: "application/json"` with a `responseSchema`, and give structured approve/reject results with reasons.
- Generation endpoints must create a `TryOnLog` row and update its status on success/failure.

### 5.1 AI prompt registry (`AIPrompt` / `AIPromptVersion`)

Prompt ทุกตัวของระบบอยู่ในตาราง `ai_prompts` (ฉบับร่างปัจจุบัน) + `ai_prompt_versions` (snapshot ที่เผยแพร่แล้ว) และแก้ได้จากหน้า Super Admin **AI Prompt Management** (`admin-frontend/src/pages/SuperAdmin/ai_promptmanagement`).

- **Runtime อ่านเฉพาะเวอร์ชันที่เผยแพร่** — `aiPromptRuntime.getPublishedPrompt(key)` โหลด snapshot ของ `published_version` (cache 60 วินาที, fallback ไปค่าใน `aiPromptDefaults.ts` ถ้า DB ว่าง/ยังไม่ migrate)
- **บันทึกฉบับร่าง (`PUT /admin/ai-prompts/:id/draft`) ไม่กระทบ AI จริง** — ตั้ง `has_unpublished_changes = true` จนกว่าจะเผยแพร่
- **เผยแพร่ (`POST /admin/ai-prompts/:id/publish`)** — สร้าง `AIPromptVersion` ถัดไปแบบ atomic, อัปเดต `published_version`, ล้าง cache
- **ย้อนกลับ (`POST /admin/ai-prompts/:id/versions/:versionId/restore`)** — โหลด snapshot ลงฉบับร่าง (ยังไม่ publish)
- **ทดสอบ (`POST /admin/ai-prompts/:id/test`)** — multipart: `payload` = JSON ของ draft + `values`, ไฟล์รูปใช้ชื่อ field ตรงกับชื่อตัวแปร; เรียก Gemini จริง จำกัด 5 ครั้ง/นาที/admin, ไม่บันทึกผลลง DB
- Keys ที่ผูกกับ service แล้ว: `BODY_IMAGE_QUALITY`, `PRODUCT_IMAGE_QUALITY`, `BODY_TYPE_ANALYSIS`, `MIX_AND_MATCH` (prompt ที่ไม่มีฟีเจอร์ใช้และยังไม่เคยเผยแพร่ จะถูกลบออกอัตโนมัติ)
- Seed: `npx tsx prisma/seed.ts` (idempotent — `upsert by key` ไม่ทับค่าที่แอดมินแก้ไว้)
- การแก้ prompt / เลือกเวอร์ชันที่ใช้จริง / ย้อนกลับเวอร์ชันแรก ทำที่หน้า Super Admin เท่านั้น — `aiPromptDefaults.ts` เป็นแค่ค่าตั้งต้นตอน seed และ fallback

## 6. Backend (`backend/`)

Layered structure: `routes/` → `controllers/` → `services/`; cross-cutting concerns in `middlewares/` (`auth`, `requireSuperAdmin`, `brandAccess`, `upload` → S3), helpers in `utils/`, shared clients in `lib/`.

Mounted routes (`src/index.ts`): `/auth`, `/user`, `/body`, `/images`, `/clothings`, `/userconsent`, `/body-type`, `/ai-reports`, `/brands`, `/admin`, plus `/` public routes. Port: `PORT` env or **3000**. CORS allows `http://localhost:5173` with credentials (JWT cookies).

Prisma models: `User`, `Body`, `BodyType`, `Image`, `UserConsent`, `Clothing`, `Brand`, `BrandMember`, `BrandInvite`, `BrandCustomer`, `Product`, `ProductSizeChart`, `ProductImage`, `TryOnLog`, `ProductClick`, `Model`, `AIPrompt`, `AIPromptVersion`.

### Environment variables (`backend/.env` — never commit)

`DATABASE_URL`, `PORT`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CLIENT_ID_APP`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET_NAME`, `GEMINI_API_KEY`, `GEMINI_MODEL`.

`TRUST_PROXY_HOPS` (ไม่บังคับ, ค่าเริ่มต้น `0`) — จำนวน proxy ที่อยู่หน้า backend ใช้หา IP จริงของ client ให้ System Alerts (`API_FLOOD`/`AUTH_FAILURE`) นับถูกต้อง. รันตรง/local dev = ไม่ต้องตั้ง; หลัง ALB หรือ Nginx 1 ตัว = `1`; CloudFront + ALB = `2`. ต้องเป็นจำนวนเต็ม ≥ 0 (ค่าไม่ถูกต้องจะ warn แล้วไม่ตั้งค่า) และ **ไม่เคยตั้งเป็น `true`** — ตั้งตามโครงสร้างจริงเท่านั้น ถ้าตั้งมากกว่าจริง client ปลอม `X-Forwarded-For` ได้ ถ้าน้อยกว่าจริงจะเห็นแต่ IP ของ proxy.

Try-on (§4.2): primary = Black Forest Labs `vto-v2` (`BFL_API_KEY`); fallbacks via fal.ai (`FAL_KEY`) = `fal-ai/flux-pro/v1/vto` (`fal`) then `fal-ai/flux-2/edit` (`fal-edit`). Providers without a key are skipped automatically. Optional env: `TRYON_PROVIDER` (`bfl`|`fal`|`fal-edit`, default `bfl`), `BFL_TRYON_MODEL`, `FAL_TRYON_MODEL`, `FAL_EDIT_MODEL`, `BFL_API_BASE`, `TRYON_DAILY_LIMIT` (ใช้เป็นค่า fallback ของ `daily_limit` เมื่อยังไม่เคยตั้งใน DB; ถ้าไม่มีทั้งคู่ = 3/user/day). Provider order and prompt template live in table `ai_configs` (key `tryon`: `provider`, `fallbacks[]`, `prompt_template`, `limit_enabled`, `daily_limit`, `max_pending`) and are edited by super admin via `GET/PUT /admin/ai-config/tryon`. Fallback runs only for retryable errors (credit exhausted, outage, timeout), not for rejected input. Endpoints: `POST /tryon`, `GET /tryon/:id` (poll), `GET /tryon`.

## 7. Web app (`frontend/`)

Three surfaces behind `routes/ProtectedRoute` + guards:

- **Customer** (`layouts/CustomerLayout`): browse, try-on, favorites (`context/FavoritesContext`).
- **Shop admin** (`layouts/ShopAdminLayout`, `components/ShopAdminGuard`, pages `pages/AdminStore`): dashboard, products, members.
- **Super admin** (`layouts/SuperAdminLayout`, pages `pages/SuperAdmin`): stores, prompts, reports.

State: Redux Toolkit (`store/` — one slice per domain). API layer: axios clients in `services/`.

## 8. Mobile app (`myapp/`)

Expo Router tabs: `home`, `vto`, `stylist`, `myoutfit`, `profile`, plus screens for body setup/edit and settings. Service and Redux layers mirror the web app (`service/`, `store/`).

**Read `myapp/AGENTS.md` before touching this app** — it has version-specific Expo rules (check installed SDK docs, CNG, EAS, and run `npx expo lint` + `npx tsc --noEmit` before finishing any task).

## 9. Working conventions

- **TypeScript everywhere.** Keep domain naming consistent: `Brand` = shop/store, `BrandMember` = staff, `Member` roles are per-brand.
- **Verify before done:** run typecheck/lint for the app you touched (`npx tsc --noEmit` in `backend/`, `frontend/`, and `myapp/`).
- **Doc maintenance:** when a feature from §5 moves from 📝 → ✅/🚧, update this file in the same PR.
