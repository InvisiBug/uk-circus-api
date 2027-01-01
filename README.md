# UK Circus API

Small TypeScript/Express API for the circus web app. It stores events and their workshop schedules in MongoDB and provides JSON endpoints for the client. It uses the official MongoDB Node.js driver directly, with no ODM schemas; the document shapes follow `client/src/lib/types.ts` and `client/src/data` while remaining flexible as fields evolve. Events are in `MONGODB_DB.events`; workshops are in the separate `MONGODB_WORKSHOPS_DB` database, with one collection per event named by the event's MongoDB `_id`.

## Run locally

Requires Node.js 20+ and MongoDB. The default connection matches the local MongoDB service in `client/docker-compose.yaml` (`mongodb://127.0.0.1:27017/uk_circus`).

```sh
cp .env.example .env
npm install
npm run dev
```

For production, run `npm run build` then `npm start`. Set `MONGODB_URI` and optionally `MONGODB_DB` for a remote database. `CORS_ORIGIN` is a comma-separated list of allowed client origins; it defaults to permissive CORS for local development. Set `API_WRITE_KEY` to require `x-api-key` on all POST, PUT, and DELETE requests.

The database starts empty; import the existing static event/workshop data or create documents via the write endpoints. Shared API shapes are in `src/common/types.ts` and align with the client's event and workshop types.

## API

- `GET /api/health` — API and MongoDB readiness.
- `GET /api/events` — events sorted by start date.
- `GET /api/events/:eventId` — one event, including its vendor list.
- `POST /api/events` — upsert an event by `name` (`name`, `description`, `dates`, optional `vendors`); returns 201 when created and 200 when the matching name is updated.
- `PUT /api/events/:eventId` — update an event.
- `DELETE /api/events/:eventId` — delete an event and its workshops.
- `GET /api/events/:eventId/workshops` — list workshops; optional `date`, `prop`, `instructor`, and `cancelled` query filters.
- `POST /api/events/:eventId/workshops` — create a workshop for an event.
- `PUT /api/events/:eventId/workshops/:workshopId` — update a workshop in that event's collection.
- `DELETE /api/events/:eventId/workshops/:workshopId` — delete a workshop from that event's collection.

Workshop dates and times are stored as strings to match the web app and preserve overnight sessions such as `22:30`–`00:30`. MongoDB generates event and workshop ids; event API ids are ObjectId strings, while each imported event's original static id is kept privately as a source key for idempotent loading.
