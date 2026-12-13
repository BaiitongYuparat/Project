const BODY_TYPE_LABELS: Record<string, string> = {
  hourglass: "หุ่นนาฬิกาทราย · Hourglass",
  pear: "ทรงลูกแพร · Pear",
  apple: "ทรงแอปเปิ้ล · Apple",
  rectangle: "ทรงสี่เหลี่ยม · Rectangle",
  inverted_triangle: "ทรงสามเหลี่ยมกลับหัว · Inverted Triangle",
  // รูปร่างผู้ชาย (ผลจาก prompt BODY_TYPE_ANALYSIS)
  oval: "ทรงวงรี · Oval",
  trapezoid: "ทรงคางหมู · Trapezoid",
};

export const bodyTypeLabel = (bodyType: string) => BODY_TYPE_LABELS[bodyType] ?? bodyType;
