// AsyncStorage ไม่มี native module ใน Jest → ใช้ mock ที่ไลบรารีเตรียมไว้ให้
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// นำทางด้วย router ปลอมตัวเดียว → เทสเช็คได้ว่าหน้าจอสั่งไปไหน (ดู __tests__/helpers.tsx)
jest.mock("expo-router", () => {
  const { useEffect, useReducer } = require("react");
  const focusListeners = new Set<() => void>();
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  };
  return {
    __esModule: true,
    router,
    useRouter: () => router,
    useLocalSearchParams: jest.fn(() => ({})),
    // หน้าจอ focus อยู่ตลอด — เรียก refocus() = ออกไปหน้าอื่นแล้วกลับมา (แท็บไม่ถูกถอด)
    refocus: () => focusListeners.forEach((listener) => listener()),
    useFocusEffect: (effect: () => void | (() => void)) => {
      const [visit, revisit] = useReducer((n: number) => n + 1, 0);
      useEffect(() => {
        focusListeners.add(revisit);
        return () => void focusListeners.delete(revisit);
      }, []);
      useEffect(effect, [effect, visit]);
    },
    Stack: { Screen: () => null },
  };
});

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signOut: jest.fn(async () => null),
    signIn: jest.fn(),
  },
  isSuccessResponse: (response: { type: string }) => response.type === "success",
}));
