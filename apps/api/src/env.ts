const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`환경변수 ${name}이(가) 필요합니다.`);

  return value;
};

export const env = {
  port: Number(requireEnv('PORT')),
  databaseUrl: requireEnv('DATABASE_URL'),
  corsOrigins: requireEnv('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim()),
};
