import { ObjectId, type Collection, type Db, type Document } from "mongodb";
import { Router, type NextFunction, type Request, type Response } from "express";
import type { ApiEventWorkshop, Event, EventWorkshop } from "./common/types.js";

type EventDocument = Omit<Event, "id"> & {
  _id: ObjectId;
  sourceId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

type WorkshopDocument = EventWorkshop & {
  _id: ObjectId;
  sourceId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

export function createApiRouter(database: Db, workshopsDatabase: Db, apiWriteKey?: string) {
  const router = Router();
  const events: Collection<EventDocument> = database.collection("events");

  const writeAccess = (req: Request, res: Response, next: NextFunction) => {
    if (apiWriteKey && req.header("x-api-key") !== apiWriteKey) {
      return res.status(401).json({ error: "A valid x-api-key header is required for write operations." });
    }
    next();
  };

  const asyncHandler =
    (handler: (req: Request, res: Response) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) => {
      void handler(req, res).catch(next);
    };

  router.get(
    "/api/health",
    asyncHandler(async (_req, res) => {
      await database.command({ ping: 1 });
      await workshopsDatabase.command({ ping: 1 });
      res.json({ status: "ok" });
    }),
  );

  router.get(
    "/api/events",
    asyncHandler(async (_req, res) => {
      const results = await events.find().sort({ "dates.from": 1 }).toArray();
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
      const body = asDocument(req.body);
      const { id: _ignoredId, _id: _ignoredMongoId, sourceId: _ignoredSourceId, ...event } = body;
      const name = typeof event.name === "string" ? event.name.trim() : "";
      if (!name) return res.status(400).json({ error: "Event name is required." });

      const now = new Date();
      const result = await events.findOneAndUpdate(
        { name },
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

  router.put(
    "/api/events/:eventId",
    writeAccess,
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });
      const { id: _ignoredId, _id: _ignoredMongoId, sourceId: _ignoredSourceId, ...updates } = asDocument(req.body);
      const result = await events.findOneAndUpdate(
        { _id: eventId },
        { $set: { ...updates, updatedAt: new Date() } },
        { returnDocument: "after" },
      );
      if (!result) return res.status(404).json({ error: "Event not found." });
      res.json(serializeEvent(result));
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
      const collectionExists = await workshopsDatabase.listCollections({ name: event.name }, { nameOnly: true }).hasNext();
      if (collectionExists) await workshopsDatabase.collection(event.name).drop();
      res.status(204).end();
    }),
  );

  router.get(
    "/api/events/:eventId/workshops",
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });
      const event = await events.findOne({ _id: eventId });
      if (!event) return res.status(404).json({ error: "Event not found." });
      const { date, prop, instructor, cancelled } = req.query;
      const filter: Document = {};
      if (typeof date === "string") filter.date = date;
      if (typeof prop === "string") filter.prop = new RegExp(escapeRegex(prop), "i");
      if (typeof instructor === "string") filter.instructor = new RegExp(escapeRegex(instructor), "i");
      if (cancelled === "true" || cancelled === "false") filter.cancelled = cancelled === "true";
      const workshops = workshopsDatabase.collection<WorkshopDocument>(event.name);
      const results = await workshops.find(filter).sort({ date: 1, startTime: 1, name: 1 }).toArray();
      res.json(results.map((workshop) => serializeWorkshop(workshop, eventId.toString())));
    }),
  );

  router.post(
    "/api/events/:eventId/workshops",
    writeAccess,
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });
      const event = await events.findOne({ _id: eventId });
      if (!event) return res.status(404).json({ error: "Event not found." });
      const { _id: _ignoredId, id: _ignoredPublicId, eventId: _ignoredEventId, sourceId: _ignoredSourceId, ...body } = asDocument(req.body);
      const workshop = {
        ...body,
        _id: new ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as WorkshopDocument;
      const workshops = workshopsDatabase.collection<WorkshopDocument>(event.name);
      await workshops.insertOne(workshop);
      res.status(201).json(serializeWorkshop(workshop, eventId.toString()));
    }),
  );

  router.put(
    "/api/events/:eventId/workshops/:workshopId",
    writeAccess,
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });
      const event = await events.findOne({ _id: eventId });
      if (!event) return res.status(404).json({ error: "Event not found." });
      const workshopId = parseObjectId(param(req.params.workshopId));
      if (!workshopId) return res.status(400).json({ error: "Invalid workshop id." });
      const { _id: _ignoredId, eventId: _ignoredEventId, id: _ignoredPublicId, sourceId: _ignoredSourceId, ...updates } = asDocument(req.body);
      const workshops = workshopsDatabase.collection<WorkshopDocument>(event.name);
      const workshop = await workshops.findOneAndUpdate(
        { _id: workshopId },
        { $set: { ...updates, updatedAt: new Date() } },
        { returnDocument: "after" },
      );
      if (!workshop) return res.status(404).json({ error: "Workshop not found." });
      res.json(serializeWorkshop(workshop, eventId.toString()));
    }),
  );

  router.delete(
    "/api/events/:eventId/workshops/:workshopId",
    writeAccess,
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });
      const event = await events.findOne({ _id: eventId }, { projection: { name: 1 } });
      if (!event) return res.status(404).json({ error: "Event not found." });
      const workshopId = parseObjectId(param(req.params.workshopId));
      if (!workshopId) return res.status(400).json({ error: "Invalid workshop id." });
      const workshops = workshopsDatabase.collection<WorkshopDocument>(event.name);
      const result = await workshops.deleteOne({ _id: workshopId });
      if (!result.deletedCount) return res.status(404).json({ error: "Workshop not found." });
      res.status(204).end();
    }),
  );

  return router;
}

function serializeEvent(event: EventDocument): Event {
  const { _id, sourceId: _sourceId, createdAt: _createdAt, updatedAt: _updatedAt, ...details } = event;
  return { id: String(_id), ...details };
}

function serializeWorkshop(workshop: WorkshopDocument, eventId: string): ApiEventWorkshop {
  const { _id, sourceId: _sourceId, createdAt: _createdAt, updatedAt: _updatedAt, ...details } = workshop;
  return { id: String(_id), eventId, ...details };
}

function asDocument(value: unknown): Document {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Document : {};
}

function parseObjectId(value: string) {
  return ObjectId.isValid(value) ? new ObjectId(value) : undefined;
}

function param(value: string | string[]) {
  return Array.isArray(value) ? value[0] ?? "" : value;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
