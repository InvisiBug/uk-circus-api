import "dotenv/config";

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} environment variable is not set.`);
  return value;
};

export const env = {
  port: Number(process.env.PORT ?? 3000),
  mongoUri: required("MONGODB_URI"),
  configDatabaseName: required("CONFIG_DB"),
  workshopsDatabaseName: required("WORKSHOPS_DB"),
  messagesDatabaseName: required("MESSAGES_DB"),
  databaseName: required("MONGODB_DB"),
  corsOrigins: process.env.CORS_ORIGIN?.split(",").map((origin) => origin.trim()),
  apiWriteKey: process.env.API_WRITE_KEY,
};
