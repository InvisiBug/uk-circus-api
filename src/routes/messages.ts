import { ObjectId, type Db } from "mongodb";
import type { Router } from "express";
import { eventCollection, param, parseObjectId, serializeAdminMessage } from "../helpers.ts";
import type { MessageRouteDependencies, AdminMessageDocument } from "../types.ts";

export const registerMessageRoutes = (router: Router, { eventDatabase, messagesDatabase, writeAccess, asyncHandler }: MessageRouteDependencies) => {
  const events = eventCollection(eventDatabase);

  router.post(
    "/api/events/:eventId/messages",
    writeAccess,
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });

      const event = await events.findOne({ _id: eventId }, { projection: { _id: 1 } });
      if (!event) return res.status(404).json({ error: "Event not found." });

      const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
      if (!message) return res.status(400).json({ error: "Message is required." });
      if (message.length > 5000) return res.status(400).json({ error: "Message must be 5000 characters or fewer." });

      const document: AdminMessageDocument = {
        _id: new ObjectId(),
        eventId: eventId.toHexString(),
        message,
        createdAt: new Date(),
      };

      await messagesDatabase.collection<AdminMessageDocument>(eventId.toHexString()).insertOne(document);
      res.status(201).json(serializeAdminMessage(document));
    }),
  );

  router.get(
    "/api/events/:eventId/messages",
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });

      const event = await events.findOne({ _id: eventId }, { projection: { _id: 1 } });
      if (!event) return res.status(404).json({ error: "Event not found." });

      const messages = await messagesDatabase.collection<AdminMessageDocument>(eventId.toHexString()).find().sort({ createdAt: -1 }).toArray();

      res.json(messages.map(serializeAdminMessage));
    }),
  );

  router.delete(
    "/api/events/:eventId/messages/:messageId",
    writeAccess,
    asyncHandler(async (req, res) => {
      const eventId = parseObjectId(param(req.params.eventId));
      const messageId = parseObjectId(param(req.params.messageId));
      if (!eventId) return res.status(400).json({ error: "Invalid event id." });
      if (!messageId) return res.status(400).json({ error: "Invalid message id." });

      const event = await events.findOne({ _id: eventId }, { projection: { _id: 1 } });
      if (!event) return res.status(404).json({ error: "Event not found." });

      const result = await messagesDatabase.collection<AdminMessageDocument>(eventId.toHexString()).deleteOne({ _id: messageId });
      if (result.deletedCount === 0) return res.status(404).json({ error: "Message not found." });

      res.status(204).end();
    }),
  );
};
