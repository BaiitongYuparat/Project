// emailService ของจริง (ไฟล์อื่น mock ไว้ใน setup) — mock แค่ nodemailer
import { describe, it, expect, vi, beforeAll } from "vitest";

vi.unmock("../../src/services/emailService");

const sendMail = vi.fn();
vi.mock("nodemailer", () => ({ default: { createTransport: vi.fn(() => ({ sendMail })) } }));

let email: typeof import("../../src/services/emailService");

beforeAll(async () => {
  process.env.SMTP_HOST = "smtp.test";
  process.env.SMTP_USER = "bot@test.com";
  process.env.SMTP_PASS = "x";
  email = await import("../../src/services/emailService");
});

describe("emailService", () => {
  it("แจ้งผลอนุมัติคำร้อง", async () => {
    sendMail.mockResolvedValue({});
    await email.sendAppealDecisionEmail({ to: "u@x.com", name: "U", decision: "APPROVED", adminNote: null });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "u@x.com" }));
  });

  it("escape HTML ในเหตุผลที่ admin พิมพ์ (กัน HTML injection ในอีเมล)", async () => {
    sendMail.mockResolvedValue({});
    await email.sendAppealDecisionEmail({ to: "u@x.com", name: "U", decision: "REJECTED", adminNote: "<script>x</script>" });
    const html = sendMail.mock.calls[0][0].html as string;
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("แจ้งร้านเมื่ออนุมัติ พร้อมลิงก์ login", async () => {
    sendMail.mockResolvedValue({});
    await email.sendBrandApprovedEmail({ to: "o@shop.com", brandName: "Shop", ownerName: "O", loginUrl: "http://admin/login" });
    expect(sendMail.mock.calls[0][0].html).toContain("http://admin/login");
  });

  it("ส่งไม่สำเร็จ → ไม่ throw (best-effort)", async () => {
    sendMail.mockRejectedValue(new Error("smtp down"));
    await expect(
      email.sendBrandApprovedEmail({ to: "o@shop.com", brandName: "Shop", ownerName: null as any, loginUrl: "x" })
    ).resolves.toBeUndefined();
  });
});
