// Jest รัน import() แบบ native ไม่ได้ (ต้องเปิด --experimental-vm-modules)
// → ตอนเทสแปลงเป็น require เหมือนที่ Metro ทำ เพื่อให้ mock โมดูลที่โหลดตอนใช้งานได้
const preset = require("jest-expo/jest-preset");

const [babelJest, options] = preset.transform["\\.[jt]sx?$"];

const dynamicImportToRequire = ({ template }) => {
  const build = template.expression("Promise.resolve().then(() => require(SOURCE))");
  return {
    visitor: {
      CallExpression(path) {
        if (path.node.callee.type === "Import") {
          path.replaceWith(build({ SOURCE: path.node.arguments[0] }));
        }
      },
      ImportExpression(path) {
        path.replaceWith(build({ SOURCE: path.node.source }));
      },
    },
  };
};

module.exports = require(babelJest).default.createTransformer({
  ...options,
  plugins: [dynamicImportToRequire],
});
