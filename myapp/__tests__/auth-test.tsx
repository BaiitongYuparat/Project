import AsyncStorage from "@react-native-async-storage/async-storage";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert, Pressable, Text } from "react-native";
import { Provider } from "react-redux";

import { AuthProvider, useAuth } from "../components/auth/AuthProvider";
import api from "../service/api";
import { store } from "../store/store";
import { addLook } from "../store/tryOnSlice";
import { openLogin, openSuspended } from "../store/uiSlice";
import {
  fail, flush, LOGIN_TITLE, makeLook, ok, on, press, renderScreen, sent, setupScreenTests, type, USER,
} from "./helpers";

setupScreenTests();

const action = jest.fn();

function Probe() {
  const { isLoggedIn, requireAuth, logout } = useAuth();
  return (
    <>
      <Text>{isLoggedIn ? "ล็อกอินแล้ว" : "ยังไม่ล็อกอิน"}</Text>
      <Pressable onPress={() => requireAuth(action)}>
        <Text>ทำรายการ</Text>
      </Pressable>
      <Pressable onPress={logout}>
        <Text>ออก</Text>
      </Pressable>
    </>
  );
}

const launchApp = async () => {
  await render(
    <Provider store={store}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </Provider>,
  );
  await flush();
};

const googleReturns = (value: unknown) =>
  jest.mocked(GoogleSignin.signIn).mockResolvedValue(value as never);
const googleOk = () => googleReturns({ type: "success", data: { idToken: "g-token" } });
const GOOGLE_BUTTON = "ดำเนินการต่อด้วย Google";

describe("เปิดแอป", () => {
  it("มี token → ดึงข้อมูลผู้ใช้แล้วเข้าสู่ระบบให้", async () => {
    await AsyncStorage.setItem("token", "jwt-1");
    on("GET /user/me", ok(USER));
    await launchApp();
    expect(screen.getByText("ล็อกอินแล้ว")).toBeTruthy();
    expect(sent("GET /user/me")[0].headers.Authorization).toBe("Bearer jwt-1");
  });

  it("ไม่มี token → ไม่เรียก backend", async () => {
    await launchApp();
    expect(screen.getByText("ยังไม่ล็อกอิน")).toBeTruthy();
    expect(sent("GET /user/me")).toHaveLength(0);
    expect(store.getState().user.authChecked).toBe(true);
  });

  it("token หมดอายุ → ลบทิ้ง", async () => {
    await AsyncStorage.setItem("token", "old");
    on("GET /user/me", fail(401));
    await launchApp();
    expect(screen.getByText("ยังไม่ล็อกอิน")).toBeTruthy();
    expect(await AsyncStorage.getItem("token")).toBeNull();
  });

  it("เปิดแอปตอนเน็ตหลุด → ต้องไม่ลบ token", async () => {
    await AsyncStorage.setItem("token", "jwt-1");
    on("GET /user/me", () => {
      throw new Error("Network Error");
    });
    await launchApp();
    expect(await AsyncStorage.getItem("token")).toBe("jwt-1");
  });
});

describe("requireAuth + login", () => {
  it("ล็อกอินแล้ว → ทำเลย ไม่เด้ง popup", async () => {
    await renderScreen(<Probe />);
    await press("ทำรายการ");
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(LOGIN_TITLE)).toBeNull();
  });

  it("ยังไม่ล็อกอิน → เด้ง popup แล้วทำงานที่ค้างต่อหลังเข้าสู่ระบบ", async () => {
    on("POST /auth/google", ok({ token: "jwt-2", user: USER, isNewUser: false }));
    googleOk();
    await renderScreen(<Probe />, { user: null });
    await press("ทำรายการ");
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();

    await press(GOOGLE_BUTTON);
    expect(sent("POST /auth/google")[0].body).toEqual({ idToken: "g-token", platform: "mobile" });
    expect(await AsyncStorage.getItem("token")).toBe("jwt-2");
    expect(screen.queryByText(LOGIN_TITLE)).toBeNull();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("ปิด popup ไปแล้ว → login ครั้งหลังต้องไม่ทำงานที่ค้างไว้เดิม", async () => {
    on("POST /auth/google", ok({ token: "jwt-2", user: USER, isNewUser: false }));
    googleOk();
    await renderScreen(<Probe />, { user: null });
    await press("ทำรายการ");
    await fireEvent(screen.getByText(LOGIN_TITLE), "requestClose");
    await flush();
    expect(screen.queryByText(LOGIN_TITLE)).toBeNull();
    await act(async () => void store.dispatch(openLogin()));
    await press(GOOGLE_BUTTON);
    expect(screen.getByText("ล็อกอินแล้ว")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });

  it("ผู้ใช้ใหม่ → ไปกรอกข้อมูลร่างกายก่อน", async () => {
    on("POST /auth/google", ok({ token: "jwt-2", user: USER, isNewUser: true }));
    googleOk();
    await renderScreen(<Probe />, { user: null });
    await press("ทำรายการ");
    await press(GOOGLE_BUTTON);
    expect(router.replace).toHaveBeenCalledWith("/screens/profile/bodysetup");
    expect(action).not.toHaveBeenCalled();
  });

  it("กดยกเลิกในหน้าต่าง Google → ไม่ถือเป็น error", async () => {
    googleReturns({ type: "cancelled", data: null });
    await renderScreen(<Probe />, { user: null });
    await press("ทำรายการ");
    await press(GOOGLE_BUTTON);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(sent("POST /auth/google")).toHaveLength(0);
    expect(screen.getByText(GOOGLE_BUTTON)).toBeTruthy();
  });

  it("login ไม่สำเร็จ → แจ้งเตือน และยังไม่เข้าสู่ระบบ", async () => {
    on("POST /auth/google", fail(500));
    googleOk();
    await renderScreen(<Probe />, { user: null });
    await press("ทำรายการ");
    await press(GOOGLE_BUTTON);
    expect(Alert.alert).toHaveBeenCalledWith("เกิดข้อผิดพลาด", "ไม่สามารถเข้าสู่ระบบได้");
    expect(await AsyncStorage.getItem("token")).toBeNull();
  });

  it("ออกจากระบบ → ลบ token", async () => {
    await renderScreen(<Probe />);
    await press("ออก");
    expect(screen.getByText("ยังไม่ล็อกอิน")).toBeTruthy();
    expect(await AsyncStorage.getItem("token")).toBeNull();
  });

  it("session หมดอายุระหว่างใช้งาน → ต้องเด้ง popup เข้าสู่ระบบ", async () => {
    on("GET /tryon", fail(401));
    await renderScreen(<Probe />);
    await act(async () => {
      await api.get("/tryon").catch(() => undefined);
    });
    await flush();
    expect(screen.getByText("ยังไม่ล็อกอิน")).toBeTruthy();
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
  });
});

describe("บัญชีถูกระงับ", () => {
  const suspend = async (appeal: unknown = null) => {
    on("POST /auth/google", fail(403, { code: "USER_SUSPENDED", appealToken: "ap-1", appeal }));
    on("GET /appeals/mine", ok({ appeals: appeal ? [appeal] : [] }));
    googleOk();
    await renderScreen(<Probe />, { user: null });
    await press("ทำรายการ");
    await press(GOOGLE_BUTTON);
  };
  const TITLE = /เช่น ขอปลดระงับบัญชี/;
  const REASON = /อธิบายเหตุผล/;
  const appealOf = (status: string, admin_note: string | null = null) => ({
    id: "a1", status, admin_note, created_at: "2026-01-01T00:00:00.000Z", decided_at: null,
  });

  it("ยื่นคำร้องได้ หลังกรอกครบตามขั้นต่ำ", async () => {
    on("POST /appeals", ok({ appeal: appealOf("PENDING") }));
    await suspend();
    expect(screen.getByText("บัญชีของคุณถูกระงับ")).toBeTruthy();
    expect(screen.queryByText(LOGIN_TITLE)).toBeNull();

    await press("ยื่นคำร้องขอปลดระงับ");
    await type(TITLE, "ขอปลดระงับ");
    await type(REASON, "สั้นไป");
    await press("ส่งคำร้อง");
    expect(sent("POST /appeals")).toHaveLength(0);

    await type(REASON, "  บัญชีถูกระงับโดยเข้าใจผิด ");
    await press("ส่งคำร้อง");
    expect(sent("POST /appeals")[0].body).toEqual({
      title: "ขอปลดระงับ", message: "บัญชีถูกระงับโดยเข้าใจผิด",
    });
    expect(sent("POST /appeals")[0].headers["x-appeal-token"]).toBe("ap-1");
    expect(screen.getByText(/ส่งคำร้องเรียบร้อยแล้ว/)).toBeTruthy();
  });

  it("มีคำร้องรอพิจารณา → ยื่นซ้ำไม่ได้", async () => {
    await suspend(appealOf("PENDING"));
    expect(screen.getByText("รอผู้ดูแลพิจารณา")).toBeTruthy();
    expect(screen.queryByText(/^ยื่นคำร้อง/)).toBeNull();
    await press("รับทราบ");
    expect(screen.queryByText("บัญชีของคุณถูกระงับ")).toBeNull();
  });

  it("เคยถูกปฏิเสธ → เห็นเหตุผล และยื่นใหม่ได้", async () => {
    await suspend(appealOf("REJECTED", "หลักฐานไม่พอ"));
    expect(screen.getByText(/หลักฐานไม่พอ/)).toBeTruthy();
    expect(screen.getByText("ยื่นคำร้องอีกครั้ง")).toBeTruthy();
  });

  it.each([
    [409, { error: "มีคำร้องค้างอยู่" }, "มีคำร้องค้างอยู่"],
    [401, {}, /หมดเวลาการยืนยันตัวตน/],
    [500, {}, /ส่งคำร้องไม่สำเร็จ/],
  ])("ส่งคำร้องแล้วได้ %s → บอกเหตุผล", async (status, data, message) => {
    on("POST /appeals", fail(status, data));
    await suspend();
    await press("ยื่นคำร้องขอปลดระงับ");
    await type(TITLE, "ขอปลดระงับ");
    await type(REASON, "บัญชีถูกระงับโดยเข้าใจผิด");
    await press("ส่งคำร้อง");
    expect(screen.getByText(message)).toBeTruthy();
  });

  it("ถูกระงับระหว่างใช้งาน (ไม่มี token) → ให้เข้าสู่ระบบใหม่เพื่อยื่น", async () => {
    await renderScreen(<Probe />);
    await act(async () => void store.dispatch(openSuspended()));
    await press("เข้าสู่ระบบเพื่อยื่นคำร้อง");
    expect(screen.queryByText("บัญชีของคุณถูกระงับ")).toBeNull();
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
  });
});

describe("ลุคที่บันทึกไว้ในเครื่อง", () => {
  const KEY = `tryon.looks.${USER.id}`;

  it("โหลดของบัญชีนี้ตอนเข้าสู่ระบบ และบันทึกเมื่อมีลุคใหม่", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([makeLook("เก่า")]));
    await renderScreen(<Probe />);
    expect(store.getState().tryOn.looksByUser[USER.id].map((l) => l.id)).toEqual(["เก่า"]);

    await act(async () => void store.dispatch(addLook({ userId: USER.id, look: makeLook("ใหม่") })));
    await flush();
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]");
    expect(saved.map((l: { id: string }) => l.id)).toEqual(["ใหม่", "เก่า"]);
  });
});

it("กดย้อนกลับ (Android) → ปิด popup login", async () => {
  await renderScreen(<Probe />, { user: null });
  await press("ทำรายการ");
  let modal = screen.getByText(LOGIN_TITLE).parent;
  while (modal && modal.type !== "Modal") modal = modal.parent;
  await fireEvent(modal!, "requestClose");
  await flush();
  expect(screen.queryByText(LOGIN_TITLE)).toBeNull();
});
