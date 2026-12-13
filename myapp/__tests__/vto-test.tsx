import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Share } from "react-native";

import TryOnScreen from "../app/(tabs)/vto";
import { store } from "../store/store";
import { addLook, startWithLook, startWithProducts } from "../store/tryOnSlice";
import { logout } from "../store/userSlice";
import {
  fail, flush, LOGIN_TITLE, makeLook, makeProduct, ok, on, press, pressAlert, pressLabel, pressNoWait, refocus,
  renderScreen, sent, sequence, setupScreenTests, type, USER,
} from "./helpers";

setupScreenTests();

const model = (id: string, over = {}) => ({
  id, name: `โมเดล ${id}`, gender: "FEMALE", bust: 32, waist: 24, hips: 35, height: 170,
  image_front: `https://m/${id}-f.png`, image_back: `https://m/${id}-b.png`, image_left: null,
  image_right: null, supported_sizes: [], ...over,
});

const TOP = makeProduct("top1", {
  name: "เสื้อขาว",
  colors: [
    { id: "white", name: "ขาว", images: [] },
    { id: "black", name: "ดำ", images: [] },
  ],
});
const BOTTOM = makeProduct("bot1", {
  name: "กางเกงยีนส์", category: "bottom",
  images: [
    { id: "i1", sort_order: 0, image_url: "https://img/b-f.png", view: "FRONT" },
    { id: "i2", sort_order: 1, image_url: "https://img/b-b.png", view: "BACK" },
  ],
});
const DRESS = makeProduct("dress1", { name: "เดรสแดง", category: "dress" });

/** รอให้พ้นรอบ poll จริง (2 วินาที) — act() ของ React ใช้กับตัวจับเวลาจำลองไม่ได้ */
const waitOnePoll = async () => {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 2100)));
  await flush();
};

const done = (id = "t1", over = {}) =>
  ok({ id, status: "SUCCESS", error_code: null, image_url: `https://out/${id}.png`, reportable: true, ...over });

const CREATE = "สร้างภาพสวมใส่ (AI)";
const AI_CAPTION = /ภาพจาก AI/;
const garments = () => store.getState().tryOn.garmentIds;

beforeEach(() => {
  on("GET /products", ok({ products: [TOP, BOTTOM, DRESS] }));
  on("GET /models", ok([model("m1"), model("m2"), model("m3", { gender: "MALE" })]));
  on("GET /tryon/quota", ok({ unlimited: false, limit: 5, used: 2, remaining: 3, resets_at: "" }));
  on("POST /tryon", ok({ id: "t1", status: "SUCCESS" }));
  on("GET /tryon/t1", done());
});

/** เข้าหน้า → เลือกโมเดล → เลือกเสื้อ */
const readyToCreate = async (options?: Parameters<typeof renderScreen>[1]) => {
  await renderScreen(<TryOnScreen />, options);
  await press("เลือกโมเดล");
  await press("เสื้อขาว");
};

describe("เลือกผู้ลองและสินค้า", () => {
  it("ยังเลือกไม่ครบ → กดสร้างภาพไม่ได้", async () => {
    await renderScreen(<TryOnScreen />);
    expect(screen.getByText(/เลือกโมเดลหรือใช้รูปของคุณ/)).toBeTruthy();
    await press("เลือกโมเดล");
    expect(store.getState().tryOn.subject?.key).toBe("model:m1");
    expect(screen.getByText(/เลือกสินค้าอย่างน้อย 1 ชิ้น/)).toBeTruthy();
    await press(CREATE);
    expect(sent("POST /tryon")).toHaveLength(0);
  });

  it("มิกซ์เสื้อ+กางเกงได้ แต่เดรสแทนที่ทั้งคู่ และกลับกัน", async () => {
    await readyToCreate();
    await press("กระโปรง/กางเกง");
    await press("กางเกงยีนส์");
    expect(garments()).toEqual(["top1", "bot1"]);
    await press("เดรส");
    await press("เดรสแดง");
    expect(garments()).toEqual(["dress1"]);
    await press("เสื้อ");
    await press("เสื้อขาว");
    expect(garments()).toEqual(["top1"]);
  });

  it("เปลี่ยนมุม → เอาชิ้นที่ไม่มีรูปมุมนั้นออกพร้อมบอกชื่อ", async () => {
    await readyToCreate();
    await press("กระโปรง/กางเกง");
    await press("กางเกงยีนส์");
    await press("หลัง");
    expect(garments()).toEqual(["bot1"]);
    expect(screen.getByText(/เอาออก 1 ชิ้น.*เสื้อขาว/)).toBeTruthy();
  });

  it("มุมที่โมเดลไม่มีรูป → กดไม่ได้", async () => {
    await readyToCreate();
    await press("ซ้าย");
    expect(store.getState().tryOn.angle).toBe("front");
  });

  it("เปลี่ยนเพศ → เลือกโมเดลเพศนั้นให้", async () => {
    await readyToCreate();
    await press("ชาย");
    expect(store.getState().tryOn.subject?.key).toBe("model:m3");
  });

  it("โหลดสินค้าไม่สำเร็จ → กดลองใหม่ได้", async () => {
    on("GET /products", sequence(fail(500), ok({ products: [TOP] })));
    await renderScreen(<TryOnScreen />);
    expect(screen.getByText("โหลดสินค้าไม่สำเร็จ")).toBeTruthy();
    await press("ลองใหม่");
    expect(screen.getByText("เสื้อขาว")).toBeTruthy();
  });

  it("ค้นหาในตัวเลือกสินค้า", async () => {
    await renderScreen(<TryOnScreen />);
    await type("ค้นหาชื่อสินค้าหรือร้าน", "ไม่มีจริง");
    expect(screen.getByText("ไม่พบสินค้าที่ตรงกับตัวกรอง")).toBeTruthy();
  });

  it("ลุคจาก AI Stylist → เลือกทุกชิ้นไว้ให้", async () => {
    store.dispatch(startWithProducts(["top1", "bot1"]));
    await renderScreen(<TryOnScreen />);
    expect(screen.getByText("ชุดที่เลือก · 2 ชิ้น")).toBeTruthy();
    expect(store.getState().tryOn.pendingProductId).toBeNull();
  });
});

describe("รูปของฉัน", () => {
  const withPhotos = () => {
    on("GET /body/latest", ok({ id: "bd1", height: 165, weight: 50 }));
    on("GET /images/body/bd1", ok({ data: [{ angle: "FRONT", s3: "https://s3/me.png" }] }));
    on("GET /body-type", fail(404));
  };

  it("ยังไม่ล็อกอิน → เด้ง login ไม่เปลี่ยนโหมด", async () => {
    await renderScreen(<TryOnScreen />, { user: null });
    await press("รูปของฉัน");
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
    expect(store.getState().tryOn.mode).toBeNull();
  });

  it("มีรูปแล้ว → สร้างภาพโดยใช้ร่างกายของผู้ใช้", async () => {
    withPhotos();
    await renderScreen(<TryOnScreen />);
    await press("รูปของฉัน");
    await press("เสื้อขาว");
    await press(CREATE);
    expect(sent("POST /tryon")[0].body.source).toEqual({ type: "body" });
  });

  it("ยังไม่มีรูป → พาไปอัปโหลด", async () => {
    on("GET /body/latest", fail(404));
    await renderScreen(<TryOnScreen />);
    await press("รูปของฉัน");
    await press("อัปโหลดรูป");
    expect(router.push).toHaveBeenCalledWith("/screens/profile/imge");
  });

  it("อัปโหลดรูปเสร็จแล้วกลับมา → ต้องเห็นรูปที่เพิ่งอัปโหลด", async () => {
    on("GET /body/latest", fail(404));
    await renderScreen(<TryOnScreen />);
    await press("รูปของฉัน");
    withPhotos();
    await refocus();
    await press("เลือกโมเดล");
    await press("รูปของฉัน");
    expect(store.getState().tryOn.subject?.key).toBe("me");
  });
});

describe("สร้างภาพ", () => {
  it("ส่งทุกชิ้นพร้อมสีในคำขอเดียว แล้วแสดงผล", async () => {
    await readyToCreate();
    await pressLabel("เลือกสีดำ");
    await press("กระโปรง/กางเกง");
    await press("กางเกงยีนส์");
    await press(CREATE);
    expect(sent("POST /tryon").map((r) => r.body)).toEqual([
      {
        view: "front",
        source: { type: "model", model_id: "m1" },
        items: [{ product_id: "top1", color_id: "black" }, { product_id: "bot1" }],
        regenerate: false,
      },
    ]);
    expect(screen.getByText(AI_CAPTION)).toBeTruthy();
  });

  it("กดซ้ำชุดเดิม → ขอภาพใหม่ (regenerate) และดึงโควตาใหม่", async () => {
    await readyToCreate();
    await press(CREATE);
    await press("สร้างภาพใหม่ (AI)");
    expect(sent("POST /tryon").map((r) => r.body.regenerate)).toEqual([false, true]);
    expect(sent("GET /tryon/quota")).toHaveLength(3);
  });

  it("ยังไม่ล็อกอิน → เด้ง login ไม่เรียก AI", async () => {
    await readyToCreate({ user: null });
    await press(CREATE);
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
    expect(sent("POST /tryon")).toHaveLength(0);
  });

  it("งานยังไม่เสร็จ → ล็อกตัวเลือกระหว่างรอ แล้วแสดงผลเมื่อเสร็จ", async () => {
    on("POST /tryon", ok({ id: "t1", status: "PENDING" }));
    await readyToCreate();
    await pressNoWait(CREATE);
    expect(screen.getByText("AI กำลังสร้างภาพ...")).toBeTruthy();
    await press("เสื้อขาว", 1);
    expect(garments()).toEqual(["top1"]);
    await press("กำลังสร้างภาพ...");
    expect(sent("POST /tryon")).toHaveLength(1);
    await waitOnePoll();
    expect(screen.getByText(AI_CAPTION)).toBeTruthy();
  });

  it("ออกจากหน้าระหว่างรอ → หยุด poll", async () => {
    on("POST /tryon", ok({ id: "t1", status: "PENDING" }));
    const view = await renderScreen(<TryOnScreen />);
    await press("เลือกโมเดล");
    await press("เสื้อขาว");
    await pressNoWait(CREATE);
    expect(screen.getByText("AI กำลังสร้างภาพ...")).toBeTruthy();
    await view.unmount();
    await waitOnePoll();
    expect(sent("GET /tryon/t1")).toHaveLength(0);
  });

  it("AI ไม่ผ่าน → บอกสาเหตุ และไม่แสดงผลลัพธ์", async () => {
    on("GET /tryon/t1", ok({ id: "t1", status: "FAILED", error_code: "BFL_MODERATED", image_url: null }));
    await readyToCreate();
    await press(CREATE);
    expect(screen.getByText(/ตรวจสอบรูปไม่ผ่าน/)).toBeTruthy();
    expect(screen.queryByText(AI_CAPTION)).toBeNull();
  });

  it("โควตาหมด → แสดงข้อความจาก backend และกดใหม่ได้", async () => {
    on("POST /tryon", fail(429, { message: "ใช้ครบโควตาวันนี้แล้ว" }));
    on("GET /tryon/quota", ok({ unlimited: false, limit: 5, used: 5, remaining: 0, resets_at: "" }));
    await readyToCreate();
    expect(screen.getByText(/ใช้ครบโควตาวันนี้แล้ว \(5\/5 รูป\)/)).toBeTruthy();
    await press(CREATE);
    expect(screen.getByText("ใช้ครบโควตาวันนี้แล้ว")).toBeTruthy();
    expect(screen.getByText(CREATE)).toBeTruthy();
  });

  it("บัญชีไม่จำกัดโควตา → ไม่แสดงแถบโควตา", async () => {
    on("GET /tryon/quota", ok({ unlimited: true, limit: null, used: 9, remaining: null, resets_at: "" }));
    await renderScreen(<TryOnScreen />);
    expect(screen.queryByText(/โควตาวันนี้/)).toBeNull();
  });

  it("ออกจากระบบแล้ว → ต้องไม่เห็นภาพของผู้ใช้คนก่อน", async () => {
    await readyToCreate();
    await press(CREATE);
    await act(async () => void store.dispatch(logout()));
    await press("เลือกโมเดล");
    expect(screen.queryByText(AI_CAPTION)).toBeNull();
  });
});

describe("หลังได้ภาพ", () => {
  const withResult = async () => {
    await readyToCreate();
    await press(CREATE);
  };

  it("สลับดูก่อน/หลัง", async () => {
    await withResult();
    await press("ก่อน");
    expect(screen.getByText(/^ก่อน · โมเดล m1/)).toBeTruthy();
    expect(screen.queryByText(AI_CAPTION)).toBeNull();
  });

  it("เปลี่ยนชุดหลังได้ภาพ → เตือนให้สร้างใหม่ และบันทึกลุคไม่ได้", async () => {
    await withResult();
    await pressLabel("เลือกสีดำ");
    expect(screen.getByText(/ตัวเลือกเปลี่ยนแล้ว/)).toBeTruthy();
    expect(screen.queryByText("บันทึกเป็นลุค/ชุด")).toBeNull();
  });

  it("บันทึกลุคพร้อมตั้งชื่อ แล้วบันทึกซ้ำไม่ได้", async () => {
    await withResult();
    await press("บันทึกเป็นลุค/ชุด");
    await type("ตั้งชื่อลุค", "ไปทำงาน");
    await press("บันทึก");
    expect(store.getState().tryOn.looksByUser[USER.id]).toEqual([
      expect.objectContaining({
        name: "ไปทำงาน", mode: "model", subjectKey: "model:m1", resultId: "t1",
        items: [{ product_id: "top1", color_id: "white" }],
      }),
    ]);
    expect(screen.getByText("บันทึกลุคนี้แล้ว")).toBeTruthy();
  });

  it("แชร์ภาพไม่สำเร็จ → บอกผู้ใช้", async () => {
    jest.spyOn(Share, "share").mockRejectedValue(new Error("no"));
    await withResult();
    await press("แชร์ / บันทึกภาพ");
    expect(screen.getByText(/แชร์ไม่สำเร็จ/)).toBeTruthy();
  });

  it("ภาพที่รายงานไม่ได้ → ไม่มีปุ่มรายงาน", async () => {
    on("GET /tryon/t1", done("t1", { reportable: false }));
    await withResult();
    expect(screen.queryByText(/รายงานภาพนี้/)).toBeNull();
  });

  it("รายงานภาพ: ต้องอธิบายอย่างน้อย 10 ตัวอักษร ส่งแล้วรายงานซ้ำไม่ได้", async () => {
    on("POST /tryon", ok({ id: "t-report", status: "SUCCESS" }));
    on("GET /tryon/t-report", done("t-report"));
    on("POST /ai-reports", ok());
    await withResult();
    await press(/รายงานภาพนี้/);
    await type(/เช่น แขนผิดรูป/, "แขนหาย");
    await press("ส่งรายงาน");
    expect(sent("POST /ai-reports")).toHaveLength(0);
    await type(/เช่น แขนผิดรูป/, "แขนซ้ายหายไปทั้งข้าง");
    const append = jest.spyOn(FormData.prototype, "append");
    await press("ส่งรายงาน");
    expect(sent("POST /ai-reports")).toHaveLength(1);
    // backend รับเฉพาะ page_url ที่ขึ้นต้นด้วย "/"
    expect(append).toHaveBeenCalledWith("page_url", "/tryon");
    await press("ปิดหน้าต่าง");
    expect(screen.getByText("ภาพนี้ถูกรายงานแล้ว")).toBeTruthy();
  });

  it("ส่งรายงานไม่สำเร็จ → แสดงเหตุผลจาก backend", async () => {
    on("POST /ai-reports", fail(409, { error: "ภาพนี้เคยถูกรายงานแล้ว" }));
    await withResult();
    await press(/รายงานภาพนี้/);
    await type(/เช่น แขนผิดรูป/, "แขนซ้ายหายไปทั้งข้าง");
    await press("ส่งรายงาน");
    expect(screen.getByText("ภาพนี้เคยถูกรายงานแล้ว")).toBeTruthy();
  });
});

describe("ลุคที่บันทึกไว้", () => {
  const save = (over = {}) => store.dispatch(addLook({ userId: USER.id, look: makeLook("1", over) }));

  beforeEach(() => {
    on("GET /tryon/r1", done("r1"));
  });

  it("เปิดจาก My Outfit → คืนโมเดล มุม สินค้า สี และภาพเดิม", async () => {
    save({ subjectKey: "model:m3", items: [{ product_id: "top1", color_id: "black" }] });
    store.dispatch(startWithLook("1"));
    // ลุคอยู่ในเครื่องด้วย — ไม่งั้น LooksPersistence จะโหลดค่าว่างมาทับ
    await AsyncStorage.setItem(
      `tryon.looks.${USER.id}`, JSON.stringify(store.getState().tryOn.looksByUser[USER.id]),
    );
    await renderScreen(<TryOnScreen />);
    expect(store.getState().tryOn).toMatchObject({
      mode: "model", garmentIds: ["top1"], colorSelection: { top1: "black" }, pendingLookId: null,
    });
    expect(store.getState().tryOn.subject?.key).toBe("model:m3");
    expect(screen.getByText(AI_CAPTION)).toBeTruthy();
    expect(sent("POST /tryon")).toHaveLength(0);
  });

  it("สินค้าในลุคถูกลบ/ภาพหมดอายุ → บอกผู้ใช้", async () => {
    on("GET /tryon/r1", fail(404));
    await renderScreen(<TryOnScreen />);
    await act(async () => void save({ items: [{ product_id: "gone", color_id: null }] }));
    await press("ลุค 1");
    expect(garments()).toEqual([]);
    expect(screen.getByText(/ไม่พบภาพของลุคนี้/)).toBeTruthy();
  });

  it("กดค้างเพื่อลบ → ต้องยืนยันก่อน", async () => {
    await renderScreen(<TryOnScreen />);
    await act(async () => void save());
    await fireEvent(screen.getByText("ลุค 1"), "longPress");
    expect(store.getState().tryOn.looksByUser[USER.id]).toHaveLength(1);
    await pressAlert("ลบ");
    expect(store.getState().tryOn.looksByUser[USER.id]).toHaveLength(0);
  });
});
