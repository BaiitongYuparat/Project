// AsyncStorage ไม่มี native module ใน Jest → ใช้ mock ที่ไลบรารีเตรียมไว้ให้
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
