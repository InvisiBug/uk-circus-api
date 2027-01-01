import { Router } from "express";
import type { Db } from "mongodb";
import { registerEventRoutes } from "./events.ts";
import { registerMessageRoutes } from "./messages.ts";
import { registerUserRoutes } from "./users.ts";
import { registerWorkshopRoutes } from "./workshops.ts";
import { createAsyncHandler, createWriteAccess } from "../helpers.ts";

export function createApiRouter(eventDatabase: Db, workshopsDatabase: Db, messagesDatabase: Db, apiWriteKey?: string) {
  const router = Router();
  const writeAccess = createWriteAccess(apiWriteKey);
  const asyncHandler = createAsyncHandler();

  router.get(
    "/api/health",
    asyncHandler(async (_req, res) => {
      await eventDatabase.command({ ping: 1 });
      await workshopsDatabase.command({ ping: 1 });
      await messagesDatabase.command({ ping: 1 });

      res.json({ status: "ok" });
    }),
  );

  registerEventRoutes(router, { eventDatabase, workshopsDatabase, writeAccess, asyncHandler });
  registerWorkshopRoutes(router, { eventDatabase, workshopsDatabase, writeAccess, asyncHandler });
  registerUserRoutes(router, { eventDatabase, writeAccess, asyncHandler });
  registerMessageRoutes(router, { eventDatabase, messagesDatabase, writeAccess, asyncHandler });

  return router;
}
