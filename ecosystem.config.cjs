module.exports = {
  apps: [
    {
      name: "ai-hackday-demo",
      script: "dist/index.js",
      instances: 1,
      exec_mode: "fork",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      max_memory_restart: "300M",
      time: true,
    },
  ],
};
