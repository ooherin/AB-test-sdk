import { createApp } from './app.js';
import { env } from './env.js';
import { prisma } from './prisma.js';

const app = createApp({
  corsOrigins: env.corsOrigins,
  checkDatabase: () => prisma.$queryRaw`SELECT 1`,
});

app.listen(env.port, (error) => {
  if (error) throw error;

  console.log(`API 서버: http://localhost:${env.port}`);
});
