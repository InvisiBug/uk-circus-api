import "dotenv/config";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { MongoClient } from "mongodb";
import { createApiRouter } from "./lib/routes/index";

const app = express();
const port = Number(process.env.PORT ?? 3000);
const mongoUri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/uk_circus";
const databaseName = process.env.MONGODB_DB;
const workshopsDatabaseName = process.env.MONGODB_WORKSHOPS_DB ?? "workshops";
const messagesDatabaseName = process.env.MONGODB_MESSAGES_DB ?? "admin_messages";
const mongoClient = new MongoClient(mongoUri);
const database = mongoClient.db(databaseName);
const workshopsDatabase = mongoClient.db(workshopsDatabaseName);
const messagesDatabase = mongoClient.db(messagesDatabaseName);

app.use(cors({ origin: process.env.CORS_ORIGIN?.split(",").map((origin) => origin.trim()) ?? true }));
app.use(express.json({ limit: "1mb" }));
app.use(createApiRouter(database, workshopsDatabase, messagesDatabase, process.env.API_WRITE_KEY));

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if ((error as { code?: number }).code === 11000) {
    return res.status(400).json({ error: "Invalid or duplicate identifier." });
  }
  console.error(error);
  res.status(500).json({ error: "Internal server error." });
});

const start = async () => {
  await mongoClient.connect();
  await database.collection("events").createIndex({ sourceId: 1 }, { unique: true, sparse: true });
  await database.collection("users").createIndex({ username: 1 }, { unique: true });

  app.listen(port, () => console.log(`UK Circus API listening on port ${port}`));

  async function shutdown() {
    await mongoClient.close();
    process.exit(0);
  }

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
};

void start();
