export default () => ({
  app: {
    version: process.env.APP_VERSION,
  },

  nodeEnv: process.env.NODE_ENV ?? 'development',

  port: Number(process.env.PORT ?? 8080),

  database: {
    url: process.env.DATABASE_URL,
  },

  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: Number(process.env.REDIS_PORT ?? 6379),
  },

  health: {
    checkTimeoutMs: Number(process.env.HEALTH_CHECK_TIMEOUT_MS ?? 2000),
  },
});
