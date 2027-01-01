import { ObjectId, type Collection, type Document } from "mongodb";
import type { Request, RequestHandler, Response } from "express";
import type { ApiEventWorkshop, Event, EventWorkshop, User, AsyncHandler, EventDocument, UserDocument, AdminMessageDocument, WorkshopDocument } from "./types.ts";

export const createWriteAccess = (apiWriteKey?: string): RequestHandler => {
  return (req, res, next) => {
    if (apiWriteKey && req.header("x-api-key") !== apiWriteKey) {
      return res.status(401).json({ error: "A valid x-api-key header is required for write operations." });
    }
    next();
  };
};

export const createAsyncHandler = (): AsyncHandler => {
  return (handler) => (req, res, next) => {
    void handler(req, res).catch(next);
  };
};

export const serializeEvent = (event: EventDocument): Event => {
  const { _id, sourceId: _sourceId, createdAt: _createdAt, updatedAt: _updatedAt, ...details } = event;

  // Stored legacy records can contain identity fields of their own. Put the
  // Mongo `_id` last so the API always exposes the database identity.
  return { ...details, _id: String(_id), dates: normalizeEventDates(details.dates) as Event["dates"] };
};

export const serializeUser = (user: UserDocument): User => {
  return {
    _id: user._id.toHexString(),
    username: user.username,
    isAdmin: user.isAdmin,
    favouriteWorkshopIds: user.favouriteWorkshopIds ?? [],
  };
};

export const serializeAdminMessage = (message: AdminMessageDocument) => {
  return {
    id: message._id.toHexString(),
    eventId: message.eventId,
    message: message.message,
    createdAt: message.createdAt.toISOString(),
  };
};

export const serializeWorkshop = (workshop: WorkshopDocument, eventId: string): ApiEventWorkshop => {
  const { _id, sourceId: _sourceId, createdAt: _createdAt, updatedAt: _updatedAt, ...details } = workshop;

  return {
    id: String(_id),
    eventId,
    ...details,
    date: parseDate(details.date) ?? new Date(NaN),
    startTime: parseDate(details.startTime) ?? new Date(NaN),
    endTime: parseDate(details.endTime) ?? new Date(NaN),
  };
};

export const normalizeEventDates = (value: unknown) => {
  const dates = asDocument(value);

  return { start: parseDate(dates.start), finish: parseDate(dates.finish) };
};

export const parseDate = (value: unknown): Date | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  if (typeof value !== "string" || !value.trim()) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

export const asDocument = (value: unknown): Document => {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Document) : {};
};

export const parseObjectId = (value: string) => {
  return ObjectId.isValid(value) ? new ObjectId(value) : undefined;
};

export const param = (value: string | string[] | undefined) => {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
};

export const escapeRegex = (value: string) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

export const eventCollection = (eventDatabase: import("mongodb").Db): Collection<EventDocument> => {
  return eventDatabase.collection<EventDocument>("events");
};

export const userCollection = (eventDatabase: import("mongodb").Db): Collection<UserDocument> => {
  return eventDatabase.collection<UserDocument>("users");
};
