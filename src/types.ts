import type { Db, ObjectId } from "mongodb";
import type { Request, Response, RequestHandler } from "express";

export type EventVendor = {
  id?: string;
  number?: number;
  name: string;
  description?: string;
  offerings?: string[];
  availableOnSite: boolean;
};

export type Event = {
  _id?: string;
  name: string;
  description: string;
  dates: {
    start: Date | null;
    finish: Date | null;
  };
  vendors?: EventVendor[];
};

/** Workshop shape used by the app's event timetable data. */
export type EventWorkshop = {
  day?: string;
  name: string;
  prop: string;
  instructor: string;
  date: Date;
  startTime: Date;
  endTime: Date;
  level: string;
  location: string;
  description: string;
  cancelled?: boolean;
  cancelledNotes?: string;
};

/** Workshop response adds its API identity and owning event. */
export type ApiEventWorkshop = EventWorkshop & {
  id: string;
  eventId: string;
};

/** Public user shape. New accounts begin without admin access or favourites. */
export type User = {
  _id: string;
  username: string;
  isAdmin: boolean;
  favouriteWorkshopIds: string[];
};

export type EventRouteDependencies = RouteDependencies & {
  eventDatabase: Db;
  workshopsDatabase: Db;
};

export type EventDocument = Omit<Event, "_id"> & {
  _id: ObjectId;
  sourceId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

export type WorkshopDocument = EventWorkshop & {
  _id: ObjectId;
  sourceId?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

export type UserDocument = Omit<User, "_id"> & {
  _id: ObjectId;
  createdAt?: Date;
};

export type AdminMessageDocument = {
  _id: ObjectId;
  eventId: string;
  message: string;
  createdAt: Date;
};

export type AsyncHandler = (handler: (req: Request, res: Response) => Promise<unknown>) => RequestHandler;

export type RouteDependencies = {
  writeAccess: RequestHandler;
  asyncHandler: AsyncHandler;
};

export type MessageRouteDependencies = RouteDependencies & {
  eventDatabase: Db;
  messagesDatabase: Db;
};

export type UserRouteDependencies = RouteDependencies & { eventDatabase: Db };

export type WorkshopRouteDependencies = RouteDependencies & {
  eventDatabase: Db;
  workshopsDatabase: Db;
};
