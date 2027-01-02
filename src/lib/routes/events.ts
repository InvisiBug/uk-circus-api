import type { Router } from "express";
import { ObjectId } from "mongodb";
import { asDocument, eventCollection, normalizeEventDates, param, parseObjectId, serializeEvent } from "@/lib/helpers";
import type { EventRouteDependencies } from "@/lib/types";

export const registerEventRoutes = (router: Router, { eventDatabase, workshopsDatabase, writeAccess, asyncHandler }: EventRouteDependencies) => {
  const events = eventCollection(eventDatabase);

  router.get(
    "/api/events",
    asyncHandler(async (_req, res) => {
      const results = await events.find().sort({ "dates.start": 1 }).toArray();

      res.json(results.map(serializeEvent));
    }),
  );

  router.get(
    "/api/events/:eventId",
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });
      const event = await events.findOne({ _id: eventId });
      if (!event) return res.status(404).json({ error: "Event not found." });
      res.json(serializeEvent(event));
    }),
  );

  router.post(
    "/api/events",
    writeAccess,
    asyncHandler(async (req, res) => {
      console.log("Creating / updating event");
      const { id: _ignoredId, _id: requestedId, sourceId: _ignoredSourceId, ...event } = asDocument(req.body);

      const eventId = typeof requestedId === "string" ? parseObjectId(requestedId) : undefined;
      if (requestedId && !eventId) return res.status(400).json({ error: "Invalid event id." });

      const name = typeof event.name === "string" ? event.name.trim() : "";
      if (!name) return res.status(400).json({ error: "Event name is required." });

      event.dates = normalizeEventDates(event.dates);

      const now = new Date();
      const result = await events.findOneAndUpdate(
        { _id: eventId ?? new ObjectId() },
        {
          $set: { ...event, name, updatedAt: now },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true, returnDocument: "after", includeResultMetadata: true },
      );

      if (!result.value) return res.status(500).json({ error: "Event could not be saved." });

      const status = result.lastErrorObject?.upserted ? 201 : 200;
      res.status(status).json(serializeEvent(result.value));
    }),
  );

  router.delete(
    "/api/events/:eventId",
    writeAccess,
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });

      const event = await events.findOneAndDelete({ _id: eventId });
      if (!event) return res.status(404).json({ error: "Event not found." });

      const eventCollectionName = event._id.toHexString();
      const collectionExists = await workshopsDatabase.listCollections({ name: eventCollectionName }, { nameOnly: true }).hasNext();
      if (collectionExists) await workshopsDatabase.collection(eventCollectionName).drop();

      res.status(204).end();
    }),
  );
};
