import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";

import api from "../service/api";
import { store } from "../store/store";
import { login, logout } from "../store/userSlice";
import { closeLogin, closeSuspended } from "../store/uiSlice";

// แทนที่การยิง network ด้วย adapter ที่คืนสถานะตามที่กำหนด
let lastConfig: InternalAxiosRequestConfig | null = null;
const respond = (status: number, data: unknown = {}): AxiosAdapter => async (config) => {
  lastConfig = config;
  const response = { status, data, statusText: "", headers: {}, config };
  if (status >= 400) {
    throw Object.assign(new Error(`HTTP ${status}`), { config, response, isAxiosError: true });
  }
  return response;
};

const user = { id: "u1", email: "u@test.com", name: "U" } as never;

beforeEach(async () => {
  await AsyncStorage.clear();
  store.dispatch(logout());
  store.dispatch(closeLogin());
  store.dispatch(closeSuspended());
  lastConfig = null;
});

describe("api (แอปมือถือ — ใช้ Bearer token จาก AsyncStorage)", () => {
  it("แนบ token ใน header ถ้ามี", async () => {
    await AsyncStorage.setItem("token", "abc");
    await api.get("/favorites/ids", { adapter: respond(200) });
    expect(lastConfig?.headers.Authorization).toBe("Bearer abc");
  });

  it("ไม่มี token → ไม่แนบ header", async () => {
    await api.get("/products", { adapter: respond(200) });
    expect(lastConfig?.headers.Authorization).toBeUndefined();
  });

  it("401 ระหว่างใช้งาน → ลบ token, logout, เปิดหน้า login", async () => {
    await AsyncStorage.setItem("token", "abc");
    store.dispatch(login(user));
    await expect(api.get("/favorites/ids", { adapter: respond(401) })).rejects.toBeDefined();
    expect(await AsyncStorage.getItem("token")).toBeNull();
    expect(store.getState().user.user).toBeNull();
    expect(store.getState().ui.isLoginOpen).toBe(true);
  });

  it("401 จาก /auth/* → ไม่ logout", async () => {
    store.dispatch(login(user));
    await expect(api.get("/auth/me", { adapter: respond(401) })).rejects.toBeDefined();
    expect(store.getState().user.user).toEqual(user);
  });

  it("403 'Account is not active' ระหว่างใช้งาน → logout และเปิด popup ถูกระงับ", async () => {
    await AsyncStorage.setItem("token", "abc");
    store.dispatch(login(user));
    await expect(
      api.get("/favorites/ids", { adapter: respond(403, { message: "Account is not active" }) }),
    ).rejects.toBeDefined();
    expect(store.getState().user.user).toBeNull();
    expect(store.getState().ui.isSuspendedOpen).toBe(true);
    expect(await AsyncStorage.getItem("token")).toBeNull();
  });

  it("403 อื่น ๆ (เช่นไม่มีสิทธิ์) → ไม่ logout", async () => {
    await AsyncStorage.setItem("token", "abc");
    store.dispatch(login(user));
    await expect(api.get("/x", { adapter: respond(403, { message: "Forbidden" }) })).rejects.toBeDefined();
    expect(store.getState().user.user).toEqual(user);
  });
});
