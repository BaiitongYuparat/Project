import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";

import HomeScreen from "../app/(tabs)/home";
import MyOutfitScreen from "../app/(tabs)/myoutfit";
import StylistScreen from "../app/(tabs)/stylist";
import ProductDetailScreen from "../app/product/[id]";
import { store } from "../store/store";
import { addLook } from "../store/tryOnSlice";
import {
  fail, LOGIN_TITLE, makeLook, makeProduct, ok, on, press, pressLabel, refocus,
  renderScreen, sent, sequence, setupScreenTests, type, USER,
} from "./helpers";

setupScreenTests();

const SHOPS = [
  { id: "b1", brand_name: "ร้านเอ", slug: "a" },
  { id: "b2", brand_name: "ร้านบี", slug: "b" },
];
const VTO = "/(tabs)/vto";
const HEART = "เพิ่มหรือลบรายการโปรด";
const garments = () => store.getState().tryOn.garmentIds;

beforeEach(() => {
  on("GET /shops", ok(SHOPS));
  on("GET /favorites/ids", ok({ ids: [] }));
});

describe("หน้าร้าน (home)", () => {
  beforeEach(() => {
    on("GET /products", ok({
      products: [
        makeProduct("p1", { name: "เสื้อเชิ้ต" }),
        makeProduct("p2", { name: "ยีนส์", category: "bottom", gender: "MALE", brand_id: "b2" }),
        makeProduct("p3", { name: "ต่างหู", category: "Accessory", gender: "UNISEX" }),
      ],
    }));
  });

  it("กรองตามคำค้น หมวด เพศ ร้าน และล้างตัวกรองได้", async () => {
    await renderScreen(<HomeScreen />);
    expect(screen.getByText("พบสินค้า 3 รายการ")).toBeTruthy();

    await type(/ค้นหาชื่อสินค้า/, "เชิ้ต");
    expect(screen.getByText("พบสินค้า 1 รายการ")).toBeTruthy();
    await press("ล้างตัวกรอง");

    await press("เครื่องประดับ");
    expect(screen.getByText("ต่างหู")).toBeTruthy();
    expect(screen.queryByText("ยีนส์")).toBeNull();
    await press("ชาย");
    expect(screen.getByText("ไม่พบสินค้าที่ตรงกับตัวกรอง")).toBeTruthy();
    await press("ล้างตัวกรองทั้งหมด");

    await pressLabel("เลือกร้านค้า");
    await press("ร้านบี");
    expect(screen.getByText("พบสินค้า 1 รายการ")).toBeTruthy();
    expect(screen.getByText("ยีนส์")).toBeTruthy();
  });

  it("กดลองใส่ → เลือกชิ้นนั้นแล้วไปหน้าลองชุด", async () => {
    await renderScreen(<HomeScreen />);
    await press("ลองใส่");
    expect(garments()).toEqual(["p1"]);
    expect(router.navigate).toHaveBeenCalledWith(VTO);
  });

  it("ยังไม่ล็อกอิน → ดูสินค้าได้ แต่ลองใส่/กดหัวใจต้อง login", async () => {
    await renderScreen(<HomeScreen />, { user: null });
    expect(screen.getByText("เสื้อเชิ้ต")).toBeTruthy();
    await press("ลองใส่");
    expect(router.navigate).not.toHaveBeenCalled();
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
    await pressLabel(HEART);
    expect(sent("POST /favorites")).toHaveLength(0);
  });

  it("กดหัวใจ → บันทึก กดซ้ำ → เอาออก", async () => {
    on("POST /favorites", ok());
    on("DELETE /favorites/p1", ok());
    await renderScreen(<HomeScreen />);
    await pressLabel(HEART);
    expect(screen.getByText("รายการโปรด (1)")).toBeTruthy();
    await pressLabel(HEART);
    expect(screen.getByText("รายการโปรด (0)")).toBeTruthy();
    expect(sent("DELETE /favorites/p1")).toHaveLength(1);
  });

  it("บันทึกหัวใจไม่สำเร็จ → ย้อนกลับและแจ้งเตือน", async () => {
    on("POST /favorites", fail(500));
    await renderScreen(<HomeScreen />);
    await pressLabel(HEART);
    expect(screen.getByText("รายการโปรด (0)")).toBeTruthy();
    expect(Alert.alert).toHaveBeenCalledWith("ไม่สำเร็จ", expect.any(String));
  });

  it("โหลดไม่สำเร็จ → กดลองใหม่แล้วได้สินค้า", async () => {
    on("GET /products", sequence(fail(500), ok({ products: [makeProduct("p1")] })));
    await renderScreen(<HomeScreen />);
    expect(screen.getByText("โหลดข้อมูลไม่สำเร็จ")).toBeTruthy();
    await press("ลองใหม่");
    expect(screen.getByText("สินค้า p1")).toBeTruthy();
  });
});

describe("รายละเอียดสินค้า", () => {
  const image = (id: string, color_id: string, view: string) => ({
    id, color_id, view, sort_order: 0, image_url: `https://img/${id}.png`,
  });
  const detail = (over = {}) => ({
    ...makeProduct("p1", { name: "เดรสแดง", category: "dress", price: "1290" }),
    fabric: "ลินิน", seasons: ["ร้อน", "ฝน"], occasions: [], sku: null,
    images: [image("rf", "red", "FRONT"), image("rb", "red", "BACK"), image("bf", "blue", "FRONT")],
    colors: [{ id: "red", name: "แดง", images: [] }, { id: "blue", name: "ฟ้า", images: [] }],
    size_charts: [
      { id: "s", size: "S", chest: "32", waist: null, hips: null, length: null },
      { id: "m", size: "M", chest: null, waist: null, hips: null, length: null },
    ],
    ...over,
  });

  beforeEach(() => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: "p1" });
    on("GET /products/p1", ok({ product: detail() }));
  });

  it("แสดงข้อมูล และซ่อนแถว/คอลัมน์ที่ไม่มีค่า", async () => {
    await renderScreen(<ProductDetailScreen />);
    expect(screen.getAllByText("฿1,290")).toHaveLength(2);
    expect(screen.getByText("ร้อน / ฝน")).toBeTruthy();
    expect(screen.queryByText("รหัสสินค้า")).toBeNull();
    expect(screen.getByText("รอบอก")).toBeTruthy();
    expect(screen.queryByText("รอบเอว")).toBeNull();
  });

  it("ไม่ได้ตั้งราคา → ต้องขึ้น 'ราคาไม่ระบุ' ไม่ใช่ ฿0", async () => {
    on("GET /products/p1", ok({ product: detail({ price: null }) }));
    await renderScreen(<ProductDetailScreen />);
    expect(screen.getAllByText("ราคาไม่ระบุ")).toHaveLength(2);
  });

  it("เริ่มที่ด้านหน้าของทุกสี เลือกสี → เห็นทุกด้านของสีนั้น", async () => {
    await renderScreen(<ProductDetailScreen />);
    expect(screen.getAllByLabelText("ดูรูปด้านหน้า")).toHaveLength(2);
    expect(screen.queryByLabelText("ดูรูปด้านหลัง")).toBeNull();
    await pressLabel("เลือกสีแดง");
    expect(screen.getAllByLabelText("ดูรูปด้านหน้า")).toHaveLength(1);
    expect(screen.getAllByLabelText("ดูรูปด้านหลัง")).toHaveLength(1);
  });

  it("ลองใส่ชุดนี้ → ไปหน้าลองชุดพร้อมสินค้า", async () => {
    await renderScreen(<ProductDetailScreen />);
    await press("ลองใส่ชุดนี้");
    expect(garments()).toEqual(["p1"]);
    expect(router.navigate).toHaveBeenCalledWith(VTO);
  });

  it("ยังไม่ล็อกอิน → เด้ง login", async () => {
    await renderScreen(<ProductDetailScreen />, { user: null });
    await press("ลองใส่ชุดนี้");
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("โหลดไม่สำเร็จ → ลองใหม่ได้", async () => {
    on("GET /products/p1", sequence(fail(500), ok({ product: detail() })));
    await renderScreen(<ProductDetailScreen />);
    await press("ลองใหม่อีกครั้ง");
    expect(screen.getAllByText("เดรสแดง").length).toBeGreaterThan(0);
  });

  it("เปิดจากลิงก์ตรง (ไม่มีหน้าก่อนหน้า) → ย้อนกลับไปหน้าหลัก", async () => {
    jest.mocked(router.canGoBack).mockReturnValue(false);
    await renderScreen(<ProductDetailScreen />);
    await press("ย้อนกลับ");
    expect(router.replace).toHaveBeenCalledWith("/(tabs)/home");
  });
});

describe("AI Stylist", () => {
  const BODY = { id: "bd1", height: 165, weight: 50, chest: 32, waist: 25, hips: 36 };
  const look = (n: number) => ({
    name: `ลุคที่ ${n}`, reason: "", source: "ai",
    items: [
      { id: `t${n}`, name: "เสื้อ", category: "top", price: 500, image_url: null, brand_name: "เอ", brand_slug: "a" },
      { id: `b${n}`, name: "กางเกง", category: "bottom", price: 700, image_url: null, brand_name: "เอ", brand_slug: "a" },
    ],
  });
  const looksReply = (count: number, notice: string | null = null) =>
    ok({ data: { occasion: "ทำงาน", body_type: "pear", notice, looks: Array.from({ length: count }, (_, i) => look(i + 1)) } });
  /** ลุคเริ่มโหลดหลัง setTimeout(0) */
  const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
  const open = async (options?: Parameters<typeof renderScreen>[1]) => {
    await renderScreen(<StylistScreen />, options);
    await settle();
  };

  beforeEach(() => {
    on("GET /body/latest", ok(BODY));
    on("GET /body-type", ok({ data: { id: "x", body_type: "pear", description: "สะโพกกว้าง" } }));
    on("POST /stylist/looks", looksReply(8));
  });

  it("มีผลวิเคราะห์แล้ว → โหลดลุคตามโอกาส แสดงทีละ 6", async () => {
    await open();
    expect(screen.getByText("ทรงลูกแพร · Pear")).toBeTruthy();
    expect(sent("POST /stylist/looks").map((r) => r.body)).toEqual([
      { occasion: "ทำงาน", refresh: false, brand_id: null },
    ]);
    expect(screen.queryByText("ลุคที่ 7")).toBeNull();
    await press("ดูเพิ่ม (2 ลุค)");
    expect(screen.getByText("ลุคที่ 8")).toBeTruthy();
    expect(screen.getAllByText("฿1,200")).toHaveLength(8);
  });

  it("เปลี่ยนโอกาส/ร้าน/จัดใหม่ → ส่งเงื่อนไขที่เลือก", async () => {
    await open();
    await press("เดท");
    await settle();
    await pressLabel("เลือกร้านค้า");
    await press("ร้านบี");
    await settle();
    await press("จัดใหม่");
    expect(sent("POST /stylist/looks").slice(1).map((r) => r.body)).toEqual([
      { occasion: "เดท", refresh: false, brand_id: null },
      { occasion: "เดท", refresh: false, brand_id: "b2" },
      { occasion: "เดท", refresh: true, brand_id: "b2" },
    ]);
  });

  it("ลองใส่ทั้งลุค → ส่งทุกชิ้นไปหน้าลองชุด", async () => {
    await open();
    await press("ลองใส่ชุดนี้");
    expect(garments()).toEqual(["t1", "b1"]);
    expect(router.navigate).toHaveBeenCalledWith(VTO);
  });

  it("โหลดลุคไม่สำเร็จ → แสดงข้อความ backend และลองใหม่ได้", async () => {
    on("POST /stylist/looks", sequence(fail(503, { message: "AI ไม่ว่าง" }), looksReply(1)));
    await open();
    expect(screen.getByText("AI ไม่ว่าง")).toBeTruthy();
    await press("ลองใหม่");
    expect(screen.getByText("ลุคที่ 1")).toBeTruthy();
  });

  it("จับคู่ไม่ได้ → บอกให้เปลี่ยนเงื่อนไข", async () => {
    on("POST /stylist/looks", looksReply(0, "ร้านนี้มีสินค้าน้อย"));
    await open();
    expect(screen.getByText("ยังจับคู่ลุคไม่ได้")).toBeTruthy();
    expect(screen.getByText("ร้านนี้มีสินค้าน้อย")).toBeTruthy();
  });

  it("ยังไม่เคยวิเคราะห์ → กดวิเคราะห์แล้วได้ลุค", async () => {
    on("GET /body-type", fail(404));
    on("POST /body-type/analyze", ok({ data: { body_type: "hourglass", description: null } }));
    await open();
    expect(sent("POST /stylist/looks")).toHaveLength(0);
    await press("วิเคราะห์");
    await settle();
    expect(screen.getByText("ลุคที่ 1")).toBeTruthy();
  });

  it("ไม่มีข้อมูลร่างกาย → บอกสาเหตุและพาไปกรอก", async () => {
    on("GET /body/latest", fail(404));
    on("GET /body-type", fail(404));
    on("POST /body-type/analyze", fail(404));
    await open();
    await press("วิเคราะห์");
    await press("กรอกข้อมูลร่างกาย");
    expect(router.push).toHaveBeenCalledWith({ pathname: "/screens/profile/bodyedit", params: { mode: "edit" } });
  });

  it("ยังไม่ล็อกอิน → กดวิเคราะห์แล้วเด้ง login", async () => {
    await open({ user: null });
    await press("วิเคราะห์");
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
    expect(sent("POST /body-type/analyze")).toHaveLength(0);
  });

  it("โหลดข้อมูลร่างกายไม่สำเร็จ (ไม่ใช่ 404) → หน้า error ลองใหม่ได้", async () => {
    on("GET /body/latest", sequence(fail(500), ok(BODY)));
    await open();
    expect(screen.getByText("โหลดข้อมูลไม่สำเร็จ")).toBeTruthy();
    await press("ลองใหม่");
    expect(screen.getByText("ผลการวิเคราะห์รูปร่างของคุณ")).toBeTruthy();
  });
});

describe("My Outfit", () => {
  beforeEach(() => {
    on("GET /favorites", ok({ products: [makeProduct("p1", { name: "เสื้อเชิ้ต" })] }));
    on("GET /products", ok({ products: [makeProduct("top1")] }));
  });

  it("ยังไม่ล็อกอิน → ชวนเข้าสู่ระบบ ไม่เรียก backend", async () => {
    await renderScreen(<MyOutfitScreen />, { user: null });
    expect(sent("GET /favorites")).toHaveLength(0);
    await press("เข้าสู่ระบบ");
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
  });

  it("เอาหัวใจออก → หายจากรายการทันที", async () => {
    on("DELETE /favorites/p1", ok());
    await renderScreen(<MyOutfitScreen />);
    await pressLabel(HEART);
    expect(screen.queryByText("เสื้อเชิ้ต")).toBeNull();
    expect(screen.getByText("ยังไม่มีชุดที่บันทึกไว้")).toBeTruthy();
  });

  it("เอาหัวใจออกไม่สำเร็จ → กลับมาในรายการ", async () => {
    on("DELETE /favorites/p1", fail(500));
    await renderScreen(<MyOutfitScreen />);
    await pressLabel(HEART);
    expect(screen.getByText("เสื้อเชิ้ต")).toBeTruthy();
    expect(Alert.alert).toHaveBeenCalled();
  });

  it("กลับเข้าแท็บ → โหลดรายการโปรดใหม่", async () => {
    await renderScreen(<MyOutfitScreen />);
    on("GET /favorites", ok({ products: [makeProduct("p9", { name: "หมวก" })] }));
    await refocus();
    expect(screen.getByText("หมวก")).toBeTruthy();
  });

  it("โหลดไม่สำเร็จ → ลองใหม่ได้", async () => {
    on("GET /favorites", sequence(fail(500), ok({ products: [makeProduct("p1", { name: "เสื้อเชิ้ต" })] })));
    await renderScreen(<MyOutfitScreen />);
    await press("ลองใหม่");
    expect(screen.getByText("เสื้อเชิ้ต")).toBeTruthy();
  });

  it("ลุคที่บันทึก → แตะเพื่อเปิดในหน้าลองชุด และลุคใหม่ขึ้นทันที", async () => {
    await AsyncStorage.setItem(`tryon.looks.${USER.id}`, JSON.stringify([makeLook("1")]));
    await renderScreen(<MyOutfitScreen />);
    await press("ลุค");
    await press("ลุค 1");
    expect(store.getState().tryOn.pendingLookId).toBe("1");
    expect(router.navigate).toHaveBeenCalledWith(VTO);
    await act(async () => void store.dispatch(addLook({ userId: USER.id, look: makeLook("2") })));
    expect(screen.getByText("ลุค 2")).toBeTruthy();
  });

  it("ประวัติการลอง: ซ่อนงานที่ไม่มีภาพ แตะเพื่อดูใหญ่", async () => {
    on("GET /tryon", ok([
      { id: "h1", status: "SUCCESS", view: "front", image_url: "https://out/h1.png", created_at: "2026-01-02T00:00:00Z", reportable: false },
      { id: "h2", status: "SUCCESS", view: "back", image_url: null, created_at: "2026-01-01T00:00:00Z" },
    ]));
    await renderScreen(<MyOutfitScreen />);
    await press("ประวัติการลอง");
    expect(screen.queryByText("มุมหลัง")).toBeNull();
    await press("มุมหน้า");
    expect(screen.getByText("แชร์ / บันทึกภาพ")).toBeTruthy();
    await press("ปิด");
    expect(screen.queryByText("แชร์ / บันทึกภาพ")).toBeNull();
  });

  it.each([
    [ok([]), "ยังไม่มีประวัติการลอง"],
    [fail(500), "โหลดประวัติไม่สำเร็จ"],
  ])("ประวัติว่าง/โหลดไม่ได้ แยกข้อความกัน", async (reply, title) => {
    on("GET /tryon", reply);
    await renderScreen(<MyOutfitScreen />);
    await press("ประวัติการลอง");
    expect(screen.getByText(title)).toBeTruthy();
  });
});
