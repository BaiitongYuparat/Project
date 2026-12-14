/** ชนิดรูปที่รับอัปโหลด (JPG / PNG / WebP) */
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** ภาพสดจากกล้องใช้ได้เฉพาะ https / localhost และเบราว์เซอร์ที่มี getUserMedia
 * (เปิดผ่านไอพีในวงแลนแบบ http จะถูกบล็อก → ใช้ไม่ได้) */
export const canUseLiveCamera = () =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  typeof navigator !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia;

/** มือถือ/แท็บเล็ต (จอสัมผัส) — มีแอปกล้องของระบบให้ใช้ผ่าน <input capture> */
export const isTouchDevice = () =>
  typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;
