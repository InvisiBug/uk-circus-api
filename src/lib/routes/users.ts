import type { Router } from "express";
import { param, parseObjectId, serializeUser, userCollection } from "@/lib/helpers";
import type { UserRouteDependencies } from "@/lib/types";

export const registerUserRoutes = (router: Router, { eventDatabase, writeAccess, asyncHandler }: UserRouteDependencies) => {
  const users = userCollection(eventDatabase);

  router.get(
    "/api/users",
    asyncHandler(async (_req, res) => {
      const results = await users.find().sort({ username: 1 }).toArray();

      res.json(results.map(serializeUser));
    }),
  );

  router.post(
    "/api/users",
    asyncHandler(async (req, res) => {
      const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
      if (!username) return res.status(400).json({ error: "Username is required." });
      if (username.length > 64) return res.status(400).json({ error: "Username must be 64 characters or fewer." });

      const result = await users.findOneAndUpdate(
        { username },
        {
          $setOnInsert: {
            username,
            isAdmin: false,
            favouriteWorkshopIds: [],
            createdAt: new Date(),
          },
        },
        { upsert: true, returnDocument: "after", includeResultMetadata: true },
      );

      if (!result.value) return res.status(500).json({ error: "User could not be created." });
      res.status(result.lastErrorObject?.upserted ? 201 : 200).json(serializeUser(result.value));
    }),
  );

  router.get(
    "/api/users/by-username/:username",
    asyncHandler(async (req, res) => {
      const username = param(req.params.username ?? "").trim();
      if (!username) return res.status(400).json({ error: "Username is required." });

      const user = await users.findOne({ username });
      if (!user) return res.status(404).json({ error: "User not found." });

      res.json(serializeUser(user));
    }),
  );

  router.patch(
    "/api/users/:_id",
    writeAccess,
    asyncHandler(async (req, res) => {
      const _id = parseObjectId(param(req.params._id ?? ""));
      console.log("🚀 ~ registerUserRoutes ~ req.params:", req.params);
      if (!_id) return res.status(400).json({ error: "Invalid user id." });
      if (typeof req.body?.isAdmin !== "boolean") return res.status(400).json({ error: "Admin status must be true or false." });

      const user = await users.findOneAndUpdate({ _id }, { $set: { isAdmin: req.body.isAdmin } }, { returnDocument: "after" });
      if (!user) return res.status(404).json({ error: "User not found." });

      res.json(serializeUser(user));
    }),
  );

  router.delete(
    "/api/users/:_id",
    writeAccess,
    asyncHandler(async (req, res) => {
      const _id = parseObjectId(param(req.params._id ?? ""));
      if (!_id) return res.status(400).json({ error: "Invalid user id." });

      const result = await users.deleteOne({ _id });
      if (!result.deletedCount) return res.status(404).json({ error: "User not found." });

      res.status(204).end();
    }),
  );
};
