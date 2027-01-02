import { ObjectId, type Db, type Document } from "mongodb";
import type { Router } from "express";
import { asDocument, escapeRegex, eventCollection, param, parseDate, parseObjectId, serializeWorkshop } from "@/lib/helpers";
import type { WorkshopDocument, WorkshopRouteDependencies } from "@/lib/types";

export const registerWorkshopRoutes = (router: Router, { eventDatabase, workshopsDatabase, writeAccess, asyncHandler }: WorkshopRouteDependencies) => {
  const events = eventCollection(eventDatabase);

  router.get(
    "/api/events/:eventId/workshops",
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });

      const event = await events.findOne({ _id: eventId });
      if (!event) return res.status(404).json({ error: "Event not found." });

      const { date, prop, instructor, cancelled } = req.query;
      const filter: Document = {};

      if (typeof date === "string") {
        const workshopDate = parseDate(date);

        if (workshopDate) {
          const nextDate = new Date(workshopDate);
          nextDate.setUTCDate(nextDate.getUTCDate() + 1);
          filter.$or = [{ date: { $gte: workshopDate, $lt: nextDate } }, { date: workshopDate.toISOString().slice(0, 10) }];
        }
      }

      if (typeof prop === "string") filter.prop = new RegExp(escapeRegex(prop), "i");
      if (typeof instructor === "string") filter.instructor = new RegExp(escapeRegex(instructor), "i");
      if (cancelled === "true" || cancelled === "false") filter.cancelled = cancelled === "true";

      const workshops = workshopsDatabase.collection<WorkshopDocument>(eventId.toHexString());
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
      const workshopDate = parseDate(body.date);
      const startTime = parseDate(body.startTime);
      const endTime = parseDate(body.endTime);
      if (!workshopDate || !startTime || !endTime) return res.status(400).json({ error: "A valid workshop date, start time, and end time are required." });
      const workshop = {
        ...body,
        date: workshopDate,
        startTime,
        endTime,
        _id: new ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as WorkshopDocument;
      const workshops = workshopsDatabase.collection<WorkshopDocument>(eventId.toHexString());
      await workshops.insertOne(workshop);
      res.status(201).json(serializeWorkshop(workshop, eventId.toString()));
    }),
  );

  router.post(
    "/api/events/:eventId/workshop-submissions",
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });

      const event = await events.findOne({ _id: eventId }, { projection: { _id: 1 } });
      if (!event) return res.status(404).json({ error: "Event not found." });

      const body = asDocument(req.body);
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const prop = typeof body.prop === "string" ? body.prop.trim() : "";
      const date = parseDate(body.date);
      const startTime = parseDate(body.startTime);
      const endTime = parseDate(body.endTime);
      if (!name) return res.status(400).json({ error: "Workshop name is required." });
      if (!prop) return res.status(400).json({ error: "Workshop category is required." });
      if (!date || !startTime || !endTime) return res.status(400).json({ error: "A valid workshop date, start time, and end time are required." });

      const workshop = {
        day: typeof body.day === "string" ? body.day.trim() : "",
        name,
        prop,
        instructor: typeof body.instructor === "string" ? body.instructor.trim() : "",
        date,
        startTime,
        endTime,
        level: typeof body.level === "string" ? body.level.trim() : "",
        location: typeof body.location === "string" ? body.location.trim() : "",
        description: typeof body.description === "string" ? body.description.trim() : "",
        cancelled: false,
        _id: new ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as WorkshopDocument;

      if (endTime <= startTime) return res.status(400).json({ error: "Workshop end time must be after its start time." });

      await workshopsDatabase.collection<WorkshopDocument>(eventId.toHexString()).insertOne(workshop);
      res.status(201).json(serializeWorkshop(workshop, eventId.toHexString()));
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
      if (updates.date !== undefined) {
        const workshopDate = parseDate(updates.date);
        if (!workshopDate) return res.status(400).json({ error: "A valid workshop date is required." });
        updates.date = workshopDate;
      }
      for (const timeField of ["startTime", "endTime"] as const) {
        if (updates[timeField] !== undefined) {
          const time = parseDate(updates[timeField]);
          if (!time) return res.status(400).json({ error: `A valid workshop ${timeField} is required.` });
          updates[timeField] = time;
        }
      }
      const workshops = workshopsDatabase.collection<WorkshopDocument>(eventId.toHexString());
      const workshop = await workshops.findOneAndUpdate({ _id: workshopId }, { $set: { ...updates, updatedAt: new Date() } }, { returnDocument: "after" });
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

      const event = await events.findOne({ _id: eventId }, { projection: { _id: 1 } });
      if (!event) return res.status(404).json({ error: "Event not found." });

      const workshopId = parseObjectId(param(req.params.workshopId));
      if (!workshopId) return res.status(400).json({ error: "Invalid workshop id." });

      const workshops = workshopsDatabase.collection<WorkshopDocument>(eventId.toHexString());
      const result = await workshops.deleteOne({ _id: workshopId });
      if (!result.deletedCount) return res.status(404).json({ error: "Workshop not found." });

      res.status(204).end();
    }),
  );
};
