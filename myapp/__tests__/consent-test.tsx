import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Alert, Text } from "react-native";

import BodyEdit from "../app/screens/profile/bodyedit";
import BodyImages from "../app/screens/profile/imge";
import PrivacyScreen from "../app/screens/profile/privacy";
import { CONSENT_ITEMS } from "../components/common/userConsent";
import { startTryOn } from "../service/tryonService";
import { fail, flush, ok, on, press, pressAlert, renderScreen, sent, sequence, setupScreenTests } from "./helpers";

setupScreenTests();

const BODY = {
  id: "bd1", height: 165, weight: 50, chest: 32, waist: 25, hips: 36, user_id: "u1",
  recorded_at: "2026-02-01T00:00:00Z",
};
const INPUT = { view: "front" as const, source: { type: "body" as const }, items: [{ product_id: "a" }] };
const REQUIRED = fail(403, {
  code: "CONSENT_REQUIRED", consent_type: "photo_analysis", message: "กรุณายินยอมก่อน",
});
const TITLE = "ต้องได้รับความยินยอมก่อน";

const start = async () => {
  let job!: Promise<unknown>;
  await act(async () => {
    job = startTryOn(INPUT).catch((err) => err.response.data.message);
  });
  await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
  return { job }; // ห่อไว้ — คืน promise ตรงๆ จะถูก await ตามไปด้วย
};

it("ข้อความขอความยินยอมบอกผู้รับข้อมูลครบ", () => {
  const desc = (type: string) => CONSENT_ITEMS.find((item) => item.type === type)?.desc;
  for (const name of ["Google Gemini", "Black Forest Labs", "fal.ai"]) expect(desc("photo_analysis")).toContain(name);
  expect(desc("body_data")).toContain("Google Gemini");
});

it("ยินยอม → บันทึกแล้วส่งคำขอเดิมต่อ", async () => {
  on("POST /userconsent", ok([]));
  on("POST /tryon", sequence(REQUIRED, ok({ id: "t1", status: "PENDING" })));
  await renderScreen(<Text>หน้า</Text>);
  const { job } = await start();
  await press("ยินยอมและทำต่อ");
  expect(await job).toEqual({ id: "t1", status: "PENDING" });
  expect(sent("POST /userconsent")[0].body).toEqual({ consents: [{ type: "photo_analysis", granted: true }] });
  expect(sent("POST /tryon").map((r) => r.body)).toEqual([INPUT, INPUT]);
});

it("ไม่ยินยอม → ไม่ส่งซ้ำ และได้ข้อความเดิม", async () => {
  on("POST /tryon", REQUIRED);
  await renderScreen(<Text>หน้า</Text>);
  const { job } = await start();
  await press("ไม่ยินยอม");
  expect(await job).toBe("กรุณายินยอมก่อน");
  expect(sent("POST /tryon")).toHaveLength(1);
  expect(sent("POST /userconsent")).toHaveLength(0);
});

it("เพิ่มรูปร่างกาย → ต้องยินยอมก่อนจึงเลือกรูปได้", async () => {
  on("GET /userconsent", ok([]));
  on("POST /userconsent", ok([]));
  on("GET /body/latest", ok(BODY));
  on("GET /images/body/bd1", ok({ data: [] }));
  await renderScreen(<BodyImages />);
  // handler ของปุ่มรอคำตอบจาก popup อยู่ — ไม่ await
  const pressed = press("อัพโหลดรูป");
  await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
  expect(Alert.alert).not.toHaveBeenCalled();
  await press("ยินยอมและทำต่อ");
  await pressed;
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("รูปด้านหน้า", expect.any(String), expect.any(Array)));
});

it("หน้าแก้ข้อมูลร่างกาย: ถอนไว้แล้วกดบันทึก → popup ถามก่อนส่งข้อมูล", async () => {
  on("GET /userconsent", ok([{ type: "body_data", granted: false }]));
  on("POST /userconsent", ok([]));
  on("PUT /user", ok({}));
  on("PUT /body", ok(BODY));
  on("GET /body", ok([BODY]));
  await renderScreen(<BodyEdit />);
  const pressed = press("บันทึก");
  await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
  expect(sent("PUT /body")).toHaveLength(0);
  await press("ยินยอมและทำต่อ");
  await pressed;
  await waitFor(() => expect(sent("PUT /body")).toHaveLength(1));
});

it("หน้าความเป็นส่วนตัว: ถอนต้องยืนยันก่อน แล้วเปิดใหม่ได้ทันที", async () => {
  on("GET /userconsent", ok([{ type: "photo_analysis", granted: true, granted_at: "2026-12-12T05:00:00Z" }]));
  on("POST /userconsent", ok([]));
  await renderScreen(<PrivacyScreen />);
  const photo = () => screen.getByLabelText(/ใช้รูปภาพ/);
  const flip = async (value: boolean) => {
    await fireEvent(photo(), "valueChange", value);
    await flush();
  };
  expect(screen.getByText(/^ยินยอมเมื่อ/)).toBeTruthy();

  await flip(false);
  expect(sent("POST /userconsent")).toHaveLength(0);
  await pressAlert("ถอนความยินยอม");
  expect(photo().props.value).toBe(false);
  await flip(true);
  expect(photo().props.value).toBe(true);
  expect(sent("POST /userconsent").map((r) => r.body.consents[0].granted)).toEqual([false, true]);
});
