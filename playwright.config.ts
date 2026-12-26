import { defineConfig,devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
const chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export default defineConfig({
  testDir:"./tests/e2e",timeout:90000,fullyParallel:false,workers:1,
  use:{baseURL:"http://127.0.0.1:3100",...devices["Desktop Chrome"],launchOptions:existsSync(chrome)?{executablePath:chrome}:undefined,trace:"retain-on-failure",screenshot:"only-on-failure"},
  webServer:{command:"npm run dev -- --hostname 127.0.0.1 --port 3100",url:"http://127.0.0.1:3100/login",reuseExistingServer:false,timeout:120000,env:{RECONFLOW_DEMO_MODE:"true",RECONFLOW_DEMO_DIR:path.join(tmpdir(),"reconflow-e2e-"+randomUUID()),RECONFLOW_NEXT_DIST_DIR:".next-e2e"}}
});
