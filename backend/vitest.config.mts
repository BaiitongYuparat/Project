import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // ค่า env สำหรับเทสต์เท่านั้น — ไม่ต่อ DB / S3 / Gemini จริง (mock ทั้งหมดใน tests/setup.ts)
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-secret",
      JWT_EXPIRES_IN: "1h",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      AWS_REGION: "ap-southeast-1",
      AWS_S3_BUCKET_NAME: "test-bucket",
      AWS_ACCESS_KEY_ID: "test",
      AWS_SECRET_ACCESS_KEY: "test",
      GEMINI_API_KEY: "test",
      FAL_KEY: "test",
      BFL_API_KEY: "",
      GOOGLE_CLIENT_ID: "test-client-id",
    },
    mockReset: true,
    coverage: {
      provider: "v8",
      include: ["src/**", "lib/jwt.ts"],
      exclude: ["src/index.ts", "src/tests-*.ts", "src/types/**"],
    },
  },
});
