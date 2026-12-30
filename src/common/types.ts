/** Shared event data shape, matching client/src/lib/types.ts. */
export type EventVendor = {
  id?: string;
  number?: number;
  name: string;
  description?: string;
  offerings?: string[];
  availableOnSite: boolean;
};

export type Event = {
  id: string;
  name: string;
  description: string;
  dates: {
    from: string;
    to: string;
  };
  vendors?: EventVendor[];
};

/** Workshop shape used by the app's event timetable data. */
export type EventWorkshop = {
  day?: string;
  name: string;
  prop: string;
  instructor: string;
  date: string;
  startTime: string;
  endTime: string;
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
