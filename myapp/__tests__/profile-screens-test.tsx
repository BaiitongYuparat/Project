import AsyncStorage from "@react-native-async-storage/async-storage";
import { screen } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { Alert } from "react-native";

import ProfileScreen from "../app/(tabs)/profile";
import BodyEdit from "../app/screens/profile/bodyedit";
import BodySetup from "../app/screens/profile/bodysetup";
import BodyImages from "../app/screens/profile/imge";
import SettingScreen from "../app/screens/profile/setting";
import { store } from "../store/store";
import {
  fail, LOGIN_TITLE, makeLook, ok, on, press, pressAlert, renderScreen, requests, sent,
  setupScreenTests, type, USER,
} from "./helpers";

jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

setupScreenTests();

const BODY = {
  id: "bd1", height: 165, weight: 50, chest: 32, waist: 25, hips: 36, user_id: "u1",
  recorded_at: "2026-02-01T00:00:00Z",
};
const PAYLOAD = { height: 165, weight: 50, chest: 32, waist: 25, hips: 36 };

const fillBody = async () => {
  await type("เช่น 165", "165");
  await type("เช่น 55", "50");
  await type("เช่น 32", "32");
  await type("เช่น 24", "25");
  await type("เช่น 34", "36");
};

describe("โปรไฟล์", () => {
  it("ไปหน้าย่อยได้ครบ", async () => {
    await renderScreen(<ProfileScreen />);
    expect(screen.getByText(USER.email)).toBeTruthy();
    await press("รูปร่างกาย 4 ด้าน");
    await press("ตั้งค่า & ช่วยเหลือ");
    expect(jest.mocked(router.push).mock.calls.map(([to]) => to)).toEqual([
      "/screens/profile/imge", "/screens/profile/setting",
    ]);
  });

  it("ยังไม่ล็อกอิน → แตะการ์ดเพื่อเข้าสู่ระบบ", async () => {
    await renderScreen(<ProfileScreen />, { user: null });
    await press("ยังไม่ได้เข้าสู่ระบบ");
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
  });

  it("สรุปสัดส่วนและรูปร่าง — ช่องที่ไม่มีค่าเป็น –", async () => {
    on("GET /body/latest", ok({ ...BODY, hips: null }));
    on("GET /body-type", ok({ data: { body_type: "pear" } }));
    await renderScreen(<ProfileScreen />);
    expect(screen.getByText("ทรงลูกแพร · Pear")).toBeTruthy();
    expect(screen.getByText("165")).toBeTruthy();
    expect(screen.getByText("–")).toBeTruthy();
  });

  it("ยังไม่มีสัดส่วน → ชวนไปกรอก", async () => {
    on("GET /body/latest", fail(404));
    await renderScreen(<ProfileScreen />);
    await press("เพิ่มข้อมูลร่างกาย");
    expect(router.push).toHaveBeenCalledWith({ pathname: "/screens/profile/bodyedit", params: { mode: "edit" } });
  });

  it("ยังไม่ล็อกอิน → กดเมนูข้อมูลส่วนตัวแล้วเด้ง login, ไม่โหลดข้อมูล", async () => {
    await renderScreen(<ProfileScreen />, { user: null });
    await press("ข้อมูลร่างกาย");
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    expect(requests).toHaveLength(0);
  });

  it("ออกจากระบบ → ต้องยืนยันก่อน", async () => {
    await renderScreen(<ProfileScreen />);
    await press("ออกจากระบบ");
    expect(store.getState().user.user).not.toBeNull();
    await pressAlert("ออกจากระบบ");
    expect(store.getState().user.user).toBeNull();
    expect(await AsyncStorage.getItem("token")).toBeNull();
  });
});

describe("กรอกข้อมูลร่างกายครั้งแรก", () => {
  beforeEach(() => {
    on("POST /userconsent", ok());
    on("PUT /user", ok(USER));
    on("POST /body", ok(BODY));
  });

  it("ต้องเลือกเพศและยินยอมก่อน จึงบันทึกได้", async () => {
    await renderScreen(<BodySetup />);
    await fillBody();
    await press("ถัดไป");
    expect(Alert.alert).toHaveBeenLastCalledWith("กรุณาเลือกเพศ", expect.any(String));
    await press("ผู้หญิง");
    await press("ถัดไป");
    expect(Alert.alert).toHaveBeenLastCalledWith("ต้องได้รับความยินยอม", expect.any(String));
    expect(sent("POST /body")).toHaveLength(0);

    await press("ใช้ข้อมูลสรีระเพื่อวิเคราะห์รูปร่างด้วย AI");
    await press("ถัดไป");
    expect(sent("POST /userconsent")[0].body.consents).toEqual([
      { type: "body_data", granted: true }, { type: "photo_analysis", granted: false },
    ]);
    expect(sent("PUT /user")[0].body).toEqual({ gender: "FEMALE" });
    expect(sent("POST /body")[0].body).toEqual(PAYLOAD);
    expect(store.getState().body.body).toEqual(BODY);
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("บันทึกความยินยอมก่อนส่งข้อมูลสรีระเสมอ", async () => {
    on("POST /userconsent", fail(500));
    await renderScreen(<BodySetup />);
    await fillBody();
    await press("ผู้หญิง");
    await press("ยินยอมทั้งหมด");
    await press("ถัดไป");
    expect(sent("POST /body")).toHaveLength(0);
    expect(Alert.alert).toHaveBeenLastCalledWith("เกิดข้อผิดพลาด", expect.any(String));
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("ค่าว่าง/เกินช่วง → บอกที่ช่องนั้น", async () => {
    await renderScreen(<BodySetup />);
    await fillBody();
    await type("เช่น 165", "999");
    await type("เช่น 55", "");
    await press("ถัดไป");
    expect(screen.getByText("ส่วนสูงไม่ถูกต้อง")).toBeTruthy();
    expect(screen.getByText("กรุณากรอกน้ำหนัก")).toBeTruthy();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
  });
});

describe("แก้ข้อมูลร่างกาย", () => {
  beforeEach(() => {
    on("GET /userconsent", ok([{ type: "body_data", granted: true }]));
    on("GET /body", ok([{ ...BODY, id: "old", height: 150, recorded_at: "2025-01-01T00:00:00Z" }, BODY]));
    on("POST /userconsent", ok());
    on("PUT /user", ok(USER));
    on("PUT /body", ok({ ...BODY, waist: 26.5 }));
  });

  it("เติมค่าล่าสุดให้ แล้วบันทึกทับ (รับจุลภาคเป็นทศนิยม)", async () => {
    await renderScreen(<BodyEdit />);
    expect(screen.getByDisplayValue("165")).toBeTruthy();
    await type("เช่น 24", "26,5");
    await press("บันทึก");
    expect(sent("PUT /body")[0].body).toEqual({ ...PAYLOAD, waist: 26.5 });
    expect(router.back).toHaveBeenCalled();
  });

  it("ยังไม่เคยมีข้อมูล → สร้างใหม่", async () => {
    on("GET /body", fail(404));
    on("POST /body", ok(BODY));
    await renderScreen(<BodyEdit />);
    await fillBody();
    await press("บันทึก");
    expect(sent("POST /body")).toHaveLength(1);
    expect(sent("PUT /body")).toHaveLength(0);
  });

  it("ยังไม่ล็อกอิน → ออกจากหน้าแล้วเด้ง login ไม่โหลดข้อมูล", async () => {
    await renderScreen(<BodyEdit />, { user: null });
    expect(router.back).toHaveBeenCalled();
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
    expect(sent("GET /body")).toHaveLength(0);
  });
});

describe("รูปร่างกาย 4 มุม", () => {
  const saved = (...angles: string[]) =>
    ok({ data: angles.map((angle) => ({ angle, s3: `https://s3/${angle}.png` })) });
  const pickFromLibrary = async (button: string | RegExp, index = 0) => {
    await press(button, index);
    await pressAlert("เลือกจากคลังรูป");
  };

  beforeEach(() => {
    on("GET /body/latest", ok(BODY));
    on("GET /images/body/bd1", saved("front", "back", "left", "right"));
    on("POST /images/verify/front", ok({ tempKey: "tmp/front" }));
    on("POST /images/body", ok());
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValue({ granted: true } as never);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
      canceled: false, assets: [{ uri: "file:///a.jpg", mimeType: "image/jpeg", fileName: "a.jpg" }],
    } as never);
  });

  it("เปลี่ยนรูปหนึ่งมุม → ตรวจผ่านแล้วบันทึกเฉพาะมุมนั้น", async () => {
    await renderScreen(<BodyImages />);
    await press("บันทึกรูปภาพ");
    expect(sent("POST /images/body")).toHaveLength(0);
    await pickFromLibrary("เปลี่ยนรูป");
    expect(screen.getByText("✓ ผ่าน")).toBeTruthy();
    await press("บันทึกรูปภาพ");
    expect(sent("POST /images/body")[0].body).toEqual({ body_id: "bd1", tempKeys: { front: "tmp/front" } });
    expect(screen.getByText(/อัพโหลดรูปสำเร็จแล้ว/)).toBeTruthy();
  });

  it("AI ไม่ผ่าน → แสดงเหตุผล และบันทึกไม่ได้", async () => {
    on("POST /images/verify/front", fail(422, { reason: "เห็นไม่เต็มตัว" }));
    await renderScreen(<BodyImages />);
    await pickFromLibrary("เปลี่ยนรูป");
    expect(screen.getByText("เห็นไม่เต็มตัว")).toBeTruthy();
    await press("บันทึกรูปภาพ");
    expect(sent("POST /images/body")).toHaveLength(0);
  });

  it("รูปยังไม่ครบ 4 มุม → บอกมุมที่ขาด", async () => {
    on("GET /images/body/bd1", saved("back", "left"));
    await renderScreen(<BodyImages />);
    await pickFromLibrary("อัพโหลดรูป");
    await press("บันทึกรูปภาพ");
    expect(screen.getByText("รูปที่ไม่ผ่านการตรวจสอบ (1 มุม)")).toBeTruthy();
    expect(screen.getByText("✗ ขวา:")).toBeTruthy();
    expect(sent("POST /images/body")).toHaveLength(0);
  });

  it("ไม่อนุญาตกล้อง → แจ้งเตือน ไม่เปิดกล้อง", async () => {
    jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValue({ granted: false } as never);
    await renderScreen(<BodyImages />);
    await press("เปลี่ยนรูป");
    await pressAlert("ถ่ายรูป");
    expect(Alert.alert).toHaveBeenLastCalledWith("ไม่ได้รับอนุญาต", expect.stringContaining("กล้อง"));
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it("ยกเลิกการเลือกรูป → ไม่ส่งอะไร", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null } as never);
    await renderScreen(<BodyImages />);
    await pickFromLibrary("เปลี่ยนรูป");
    expect(sent("POST /images/verify/front")).toHaveLength(0);
  });

  it("ยังไม่มีข้อมูลสัดส่วน → พาไปกรอกก่อน", async () => {
    on("GET /body/latest", fail(404));
    await renderScreen(<BodyImages />);
    await press(/ยังไม่มีข้อมูลสัดส่วนร่างกาย/);
    expect(router.push).toHaveBeenCalledWith({ pathname: "/screens/profile/bodyedit", params: { mode: "edit" } });
  });
});

describe("ตั้งค่า", () => {
  it("ลบบัญชี → ต้องพิมพ์คำยืนยัน แล้วล้างข้อมูลในเครื่อง", async () => {
    const KEY = `tryon.looks.${USER.id}`;
    on("DELETE /user", ok());
    await AsyncStorage.setItem(KEY, JSON.stringify([makeLook("1")]));
    await renderScreen(<SettingScreen />);
    await press("ลบบัญชี");
    const confirm = () => press("ลบบัญชี", screen.getAllByText("ลบบัญชี").length - 1);

    await confirm();
    expect(sent("DELETE /user")).toHaveLength(0);
    await type("ลบบัญชี", "ลบบัญชี");
    await confirm();
    expect(sent("DELETE /user")).toHaveLength(1);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    expect(await AsyncStorage.getItem("token")).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/(tabs)/home");
  });

  it("ลบบัญชีไม่สำเร็จ → ยังอยู่ในระบบและเห็นข้อความ", async () => {
    on("DELETE /user", fail(500));
    await renderScreen(<SettingScreen />);
    await press("ลบบัญชี");
    await type("ลบบัญชี", "ลบบัญชี");
    await press("ลบบัญชี", screen.getAllByText("ลบบัญชี").length - 1);
    expect(screen.getByText(/ลบบัญชีไม่สำเร็จ/)).toBeTruthy();
    expect(store.getState().user.user).not.toBeNull();
  });

  it("แจ้งภาพ AI ผิดพลาด → เลือกภาพของวันนี้เองได้ / ไม่มีภาพก็บอก", async () => {
    on("GET /tryon/reportable", ok([]));
    await renderScreen(<SettingScreen />);
    await press("แจ้งภาพที่ AI สร้างผิดพลาด");
    expect(screen.getByText(/ยังไม่มีภาพของวันนี้ที่รายงานได้/)).toBeTruthy();
  });

  it("ยังไม่ล็อกอิน → ไม่มีเมนูบัญชี และแจ้งภาพต้อง login", async () => {
    await renderScreen(<SettingScreen />, { user: null });
    expect(screen.queryByText("ลบบัญชี")).toBeNull();
    await press("แจ้งภาพที่ AI สร้างผิดพลาด");
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
  });
});
