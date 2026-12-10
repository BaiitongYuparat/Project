import userReducer, { login, logout } from "../store/userSlice";
import favoriteReducer, { setFavorites, addFavoriteLocal, removeFavoriteLocal } from "../store/favoriteSlice";
import tryOnReducer, { startWithProduct, addGarment, removeGarment, clearGarments, setAngle } from "../store/tryOnSlice";
import uiReducer, { openSuspended, closeSuspended } from "../store/uiSlice";

const user = { id: "u1", email: "u@test.com", name: "U" } as never;

describe("userSlice", () => {
  it("login / logout", () => {
    const state = userReducer(undefined, login(user));
    expect(state.user).toEqual(user);
    expect(userReducer(state, logout()).user).toBeNull();
  });
});

describe("favoriteSlice", () => {
  it("โหลดรายการแล้ว ready = true", () => {
    expect(favoriteReducer(undefined, setFavorites(["a"]))).toEqual({ ids: ["a"], ready: true });
  });

  it("เพิ่มไว้บนสุด ไม่ซ้ำ และลบได้", () => {
    let state = favoriteReducer(undefined, setFavorites(["a"]));
    state = favoriteReducer(state, addFavoriteLocal("b"));
    state = favoriteReducer(state, addFavoriteLocal("b"));
    expect(state.ids).toEqual(["b", "a"]);
    expect(favoriteReducer(state, removeFavoriteLocal("a")).ids).toEqual(["b"]);
  });

  it("logout → ล้างรายการโปรด", () => {
    const state = favoriteReducer(undefined, setFavorites(["a"]));
    expect(favoriteReducer(state, logout())).toEqual({ ids: [], ready: false });
  });
});

describe("tryOnSlice", () => {
  it("เริ่มจากหน้าสินค้า → เลือกสินค้านั้นไว้ให้", () => {
    const state = tryOnReducer(undefined, startWithProduct("p1"));
    expect(state.garmentIds).toEqual(["p1"]);
    expect(state.pendingProductId).toBe("p1");
  });

  it("เพิ่ม/ลบเสื้อผ้า ไม่ซ้ำ", () => {
    let state = tryOnReducer(undefined, addGarment("a"));
    state = tryOnReducer(state, addGarment("a"));
    state = tryOnReducer(state, addGarment("b"));
    expect(state.garmentIds).toEqual(["a", "b"]);
    expect(tryOnReducer(state, removeGarment("a")).garmentIds).toEqual(["b"]);
    expect(tryOnReducer(state, clearGarments())).toMatchObject({ garmentIds: [], pendingProductId: null });
  });

  it("logout → ล้างทั้งหมดกลับค่าเริ่มต้น", () => {
    let state = tryOnReducer(undefined, setAngle("back"));
    state = tryOnReducer(state, addGarment("a"));
    expect(tryOnReducer(state, logout())).toMatchObject({ angle: "front", garmentIds: [], subject: null });
  });
});

describe("uiSlice — บัญชีถูกระงับ", () => {
  it("โดนระงับตอน login → เก็บ appealToken ไว้ยื่นคำร้อง", () => {
    const state = uiReducer(undefined, openSuspended({ appealToken: "tok", appeal: null }));
    expect(state).toMatchObject({ isSuspendedOpen: true, appealToken: "tok" });
    expect(uiReducer(state, closeSuspended())).toMatchObject({ isSuspendedOpen: false, appealToken: null });
  });

  it("โดนระงับระหว่างใช้งาน → ไม่มี token (แจ้งเตือนอย่างเดียว)", () => {
    expect(uiReducer(undefined, openSuspended(undefined)).appealToken).toBeNull();
  });
});
