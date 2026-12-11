import { fireEvent, render, screen } from "@testing-library/react-native";

import { CustomButton } from "../components/common/Button";
import StateView from "../components/common/StateView";

describe("CustomButton", () => {
  it("กดแล้วเรียก onPress", async () => {
    const onPress = jest.fn();
    await render(<CustomButton title="บันทึก" onPress={onPress} />);
    fireEvent.press(screen.getByText("บันทึก"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("disabled → กดไม่ได้", async () => {
    const onPress = jest.fn();
    await render(<CustomButton title="บันทึก" onPress={onPress} disabled />);
    fireEvent.press(screen.getByText("บันทึก"));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("StateView", () => {
  it("แสดงหัวข้อ/ข้อความ และปุ่ม action เมื่อส่งมาครบ", async () => {
    const onAction = jest.fn();
    await render(<StateView title="ยังไม่มีสินค้า" message="ลองใหม่ภายหลัง" actionLabel="รีเฟรช" onAction={onAction} />);
    expect(screen.getByText("ยังไม่มีสินค้า")).toBeTruthy();
    expect(screen.getByText("ลองใหม่ภายหลัง")).toBeTruthy();
    fireEvent.press(screen.getByText("รีเฟรช"));
    expect(onAction).toHaveBeenCalled();
  });

  it("ไม่มี onAction → ไม่แสดงปุ่ม", async () => {
    await render(<StateView title="ว่าง" actionLabel="รีเฟรช" />);
    expect(screen.queryByText("รีเฟรช")).toBeNull();
  });
});
