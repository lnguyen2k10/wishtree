import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'./tests',
  testMatch:'**/*.spec.ts',
  workers:1,
  use:{
    baseURL:'http://127.0.0.1:5173',
    launchOptions:{
      executablePath:process.env.WISHTREE_CHROMIUM || undefined,
      args:process.env.WISHTREE_SCREENSHOTS === '1' ? ['--enable-unsafe-swiftshader'] : []
    }
  },
  webServer:[
    { command:'npm run api', port:8787, env:{WISHTREE_TEST_FIXTURES:'1'} },
    { command:'npm run dev -- --host 127.0.0.1 --strictPort', port:5173 }
  ]
})
