export function readMockDataEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const enabled = env.ENABLE_MOCK_DATA === "true";
  const isProduction = env.NODE_ENV === "production";

  if (enabled && isProduction) {
    throw new Error("ENABLE_MOCK_DATA=true is forbidden when NODE_ENV=production");
  }

  return enabled;
}
