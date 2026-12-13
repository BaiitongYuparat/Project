import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { InternalAxiosRequestConfig } from "axios";
import { router } from "expo-router";
import type { ReactElement } from "react";
import { Alert } from "react-native";
import { Provider } from "react-redux";

import { AuthProvider } from "../components/auth/AuthProvider";
import api from "../service/api";
import type { Product } from "../service/productService";
import type { User } from "../service/userservice";
import { store } from "../store/store";
import { clearUserData, type SavedLook } from "../store/tryOnSlice";
import { closeAiReport, closeLogin, closeSuspended } from "../store/uiSlice";
import { login, logout, setAuthChecked } from "../store/userSlice";

/** ---------- backend ปลอม ---------- */

type Reply = { status: number; data: unknown };
type Handler = Reply | ((config: InternalAxiosRequestConfig) => Reply | Promise<Reply>);

export type SentRequest = { method: string; url: string; body: any; headers: Record<string, unknown> };

const routes = new Map<string, Handler>();
export const requests: SentRequest[] = [];

export const ok = (data: unknown = {}): Reply => ({ status: 200, data });
export const fail = (status: number, data: unknown = {}): Reply => ({ status, data });

/** กำหนดคำตอบของ endpoint เช่น on("GET /products", ok({ products: [] })) — เรียกซ้ำ = แทนของเดิม */
export const on = (route: string, reply: Handler) => {
  routes.set(route, reply);
};

/** ตอบตามลำดับ แล้วค้างที่ตัวสุดท้าย */
export const sequence = (...replies: Reply[]): Handler => {
  let i = 0;
  return () => replies[Math.min(i++, replies.length - 1)];
};

export const sent = (route: string) =>
  requests.filter((r) => `${r.method} ${r.url}` === route);

const parseBody = (data: unknown) => {
  if (typeof data !== "string") return data;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
};

const installApi = () => {
  api.defaults.baseURL = "";
  api.defaults.adapter = async (config) => {
    const method = (config.method ?? "get").toUpperCase();
    const url = config.url ?? "";
    requests.push({ method, url, body: parseBody(config.data), headers: { ...config.headers } });

    const handler = routes.get(`${method} ${url}`);
    const { status, data } = handler
      ? typeof handler === "function"
        ? await handler(config)
        : handler
      : { status: 404, data: { message: `ไม่ได้ mock: ${method} ${url}` } };

    const response = { status, data, statusText: "", headers: {}, config };
    if (status >= 400) {
      throw Object.assign(new Error(`HTTP ${status}`), { config, response, isAxiosError: true });
    }
    return response;
  };
};

/** ---------- เริ่มใหม่ทุกเทส ---------- */

export const USER: User = { id: "u1", email: "pim@example.com", name: "พิม", gender: "FEMALE" };

/** เรียกครั้งเดียวต่อไฟล์ */
export const setupScreenTests = () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    jest.mocked(router.canGoBack).mockReturnValue(true);
    routes.clear();
    requests.length = 0;
    installApi();
    on("GET /userconsent", ok([
      { type: "body_data", granted: true }, { type: "photo_analysis", granted: true },
    ]));
    await AsyncStorage.clear();
    store.dispatch(logout());
    store.dispatch(clearUserData(USER.id));
    store.dispatch(closeLogin());
    store.dispatch(closeSuspended());
    store.dispatch(closeAiReport());
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
};

/** render หน้าจอใน AuthProvider + store จริง — user: null = ยังไม่เข้าสู่ระบบ */
export const renderScreen = async (ui: ReactElement, { user = USER as User | null } = {}) => {
  if (user) {
    await AsyncStorage.setItem("token", "jwt-1");
    on("GET /user/me", ok(user));
    store.dispatch(login(user));
  }
  store.dispatch(setAuthChecked());
  const view = await render(
    <Provider store={store}>
      <AuthProvider>{ui}</AuthProvider>
    </Provider>,
  );
  await flush();
  return view;
};

/** รอ promise ที่ค้างอยู่ให้จบ */
export const flush = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });

/** กดปุ่มตามข้อความ (หลายปุ่มชื่อเดียวกัน → ระบุลำดับ) แล้วรอให้งานที่ตามมาจบ */
export const press = async (text: string | RegExp, index = 0) => {
  await fireEvent.press(screen.getAllByText(text)[index]);
  await flush();
};

/** กดแล้วไม่รอให้งานของปุ่มจบ — ใช้ดูสถานะระหว่างทำงาน (fireEvent รอ promise ของ onPress ด้วย) */
export const pressNoWait = async (text: string | RegExp, index = 0) => {
  let node = screen.getAllByText(text)[index] as ReturnType<typeof screen.getByText> | null;
  while (node && !node.props.onClick) node = node.parent;
  if (!node) throw new Error(`"${text}" กดไม่ได้`);
  const { onClick } = node.props;
  await act(async () => void onClick({ stopPropagation: () => undefined }));
  await flush();
};

export const pressLabel = async (label: string | RegExp, index = 0) => {
  await fireEvent.press(screen.getAllByLabelText(label)[index]);
  await flush();
};

export const type = async (placeholder: string | RegExp, text: string) => {
  await fireEvent.changeText(screen.getByPlaceholderText(placeholder), text);
  await flush();
};

/** ออกไปหน้าอื่นแล้วกลับมาที่แท็บเดิม */
export const refocus = async () => {
  await act(async () => {
    (jest.requireMock("expo-router") as { refocus: () => void }).refocus();
  });
  await flush();
};

/** กดปุ่มใน Alert ล่าสุด */
export const pressAlert = async (label: string) => {
  const buttons = jest.mocked(Alert.alert).mock.lastCall?.[2] ?? [];
  const button = buttons.find((b) => b.text === label);
  if (!button) throw new Error(`ไม่มีปุ่ม "${label}" ใน Alert`);
  await act(async () => {
    await button.onPress?.();
  });
  await flush();
};

export const LOGIN_TITLE = "Welcome to LongDress";

/** ---------- ข้อมูลตัวอย่าง ---------- */

export const makeProduct = (id: string, over: Partial<Product> = {}): Product => ({
  id,
  brand_id: "b1",
  name: `สินค้า ${id}`,
  category: "top",
  price: 590,
  gender: "FEMALE",
  images: [{ id: `${id}-img`, sort_order: 0, image_url: `https://img/${id}.png`, view: "FRONT" }],
  colors: [],
  brand: { brand_name: "ร้านเอ", slug: "a" },
  ...over,
});

export const makeLook = (id: string, over: Partial<SavedLook> = {}): SavedLook => ({
  id,
  name: `ลุค ${id}`,
  created_at: "2026-01-01T00:00:00.000Z",
  mode: "model",
  subjectKey: "model:m1",
  subjectName: "มายด์",
  angle: "front",
  items: [{ product_id: "top1", color_id: null }],
  resultId: "r1",
  ...over,
});
