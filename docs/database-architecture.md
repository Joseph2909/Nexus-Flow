
# NexusFlow – Database Architecture

## 1. Project Overview

NexusFlow is an IoT telemetry monitoring and automation platform.

The database stores device metadata and time-series sensor measurements.

## 2. Database Technology

- Database: MongoDB Community Server
- Database Name: nexusflow
- Backend: Node.js and Express.js
- Database Integration: Mongoose
- Time-Series Storage: MongoDB Time-Series Collection

## 3. Database Structure

Database: nexusflow

### Collection 1: devices

Stores IoT device metadata.

Fields:

| Field | Type | Description |
|---|---|---|
| _id | ObjectId | Unique document ID |
| deviceId | String | Unique device identifier |
| deviceName | String | Device name |
| deviceType | String | Device category |
| location | Object | Building and section |
| sensors | Array | Supported sensor names |
| status | String | Device status |
| createdAt | Date | Creation timestamp |
| updatedAt | Date | Last update timestamp |

### Collection 2: telemetry

MongoDB Time-Series collection storing sensor measurements.

Configuration:

- timeField: timestamp
- metaField: metadata
- granularity: seconds
- bucketMaxSpanSeconds: 3600

Measurement fields:

| Field | Type | Description |
|---|---|---|
| timestamp | Date | Measurement time |
| metadata.deviceId | String | Associated device |
| temperature | Number | Temperature reading |
| vibration | Number | Vibration reading |
| pressure | Number | Pressure reading |

## 4. Sample Device Document

{
  "deviceId": "TURBINE-001",
  "deviceName": "Industrial Turbine 001",
  "deviceType": "Turbine",
  "location": {
    "building": "Factory-A",
    "section": "Production"
  },
  "sensors": [
    "temperature",
    "vibration",
    "pressure"
  ],
  "status": "active"
}

## 5. Sample Telemetry Document

{
  "timestamp": "2026-11-23T15:05:48.917Z",
  "metadata": {
    "deviceId": "TURBINE-001"
  },
  "temperature": 86.5,
  "vibration": 3.1,
  "pressure": 2.0
}

## 6. Backend Integration

Telemetry API:

GET /api/telemetry?deviceId=TURBINE-001&limit=50

- `deviceId` is optional.
- `limit` is optional, defaults to 50, and accepts integers from 1 to 100.
- Results are sorted newest-first and include the device ID, measurements, and timestamp.

POST /api/telemetry

Request fields:

- deviceId
- temperature
- vibration
- pressure

The Express backend receives telemetry data and stores it in the MongoDB Time-Series collection.
The Analytics page reads telemetry through the GET endpoint and displays the returned measurements.

## 7. Week 2 Rule Contract — Day 2 Design

This section defines the Week 2 Day 2 contract for the frontend, backend, and
database work. Rule persistence, validation, and compilation are not implemented yet.

### Workflow payload

The frontend submits a graph as part of a rule:

```json
{
  "name": "High temperature alert",
  "description": "Notify when turbine temperature is high",
  "enabled": false,
  "workflow": {
    "nodes": [
      {
        "id": "node-1",
        "type": "condition",
        "position": { "x": 100, "y": 100 },
        "data": {
          "label": "Temperature threshold",
          "description": "Compare a sensor value",
          "config": { "operator": ">", "value": 80 }
        }
      }
    ],
    "edges": [
      {
        "id": "edge-1",
        "source": "node-1",
        "target": "node-2"
      }
    ]
  }
}
```

Supported node types are `start`, `device`, `sensor`, `condition`, `logic`,
`action`, and `end`. `start` and `end` are editor flow markers. Node `type` and
`data.config` carry machine-readable behavior. Labels and positions are for the
editor and must not determine execution. `data.config` remains JSON so node
configuration can evolve; the backend validator will validate it by node type.
The backend generates any compiled output; clients must not submit trusted
executable code.

### Rule storage requirements

The `rules` collection document shape is:

| Field | Type | Requirement |
|---|---|---|
| `_id` | ObjectId | MongoDB identifier |
| `name` | String | Required, trimmed, non-empty |
| `description` | String | Optional; defaults to empty string |
| `enabled` | Boolean | Defaults to `false` |
| `schemaVersion` | Number | Required; starts at `1` |
| `workflow.nodes` | Array of node objects | Required; each has `id`, `type`, `position`, and `data` |
| `workflow.edges` | Array of edge objects | Required; each has `id`, `source`, and `target` |
| `compiledDefinition` | Object | Optional, server-generated only |
| `createdAt`, `updatedAt` | Date | Managed by Mongoose timestamps |

Node and edge IDs are unique within their respective workflow arrays. Edge
endpoints must refer to existing node IDs; full graph and node configuration
validation is handled by the backend validator. Compiled output can be
recreated from the workflow. Execution history is outside this collection and
will be designed separately.

### Backend boundaries and API proposal

- `backend/src/routes/rule.routes.js` maps rule HTTP endpoints.
- `backend/src/controllers/rule.controller.js` handles request/response concerns.
- `backend/src/services/rule.service.js` owns persistence and coordinates validation/compiler modules.
- Validation and compilation remain separate modules so they can be tested independently.
- `POST /api/rules` accepts `name`, optional `description`, optional `enabled`,
  and `workflow`; it returns HTTP 201 with `{ "success": true, "data": rule }`.
- `GET /api/rules` returns HTTP 200 with `{ "success": true, "count": n, "data": [] }`.
- `GET /api/rules/:id` returns HTTP 200 with `{ "success": true, "data": rule }`.
- `PUT /api/rules/:id` accepts the create fields and replaces the editable rule
  fields; it returns HTTP 200 with `{ "success": true, "data": rule }`.
- `DELETE /api/rules/:id` returns HTTP 200 with `{ "success": true, "message": "Rule deleted" }`.
- Invalid input returns HTTP 400; a validly formatted but unknown ID returns
  HTTP 404. Server/database failures return HTTP 500 with a failure response.

The frontend palette in `frontend/src/components/workflow/WorkflowSidebar.jsx`
now uses these node type identifiers and includes initial `data.config`
defaults. Member 1 will preserve this workflow shape when API persistence is
implemented. The Rule model and basic create/list persistence endpoints are implemented
using this contract. The backend validation module validates the name and
workflow graph before Mongoose writes the document. The frontend custom nodes
render distinct types and expose their initial configuration.

### Week 2 — Day 4 Implementation

The frontend rejects self-connections, incoming connections to `start` nodes,
outgoing connections from `end` nodes, and duplicate edges. Invalid connection
attempts are shown inside the workflow canvas.

The backend compiler in `backend/src/utils/rule-compiler.js` converts a
validated workflow into a server-generated `compiledDefinition`. It includes:

- entry node IDs
- referenced device IDs
- referenced sensor fields
- conditions and operators
- logic operators
- action types
- graph traversal node/edge data

Compiled definitions are stored with the Rule document and are never accepted
from the client request.

The `rule_executions` collection stores future rule execution history using the
`RuleExecution` Mongoose model. A document includes the rule reference and name,
optional telemetry/device identifiers, status, result, error, start time, and
completion time. Execution and live evaluation endpoints remain a Week 3 scope.

### Week 2 — Day 5 and Day 6 Verification

Week 2 CRUD API endpoints are implemented:

- `POST /api/rules`
- `GET /api/rules`
- `GET /api/rules/:id`
- `PUT /api/rules/:id`
- `DELETE /api/rules/:id`

The frontend Rule Builder now serializes rule metadata and workflow nodes/edges,
allows enabled-state editing, submits create/update requests, and provides a
node configuration JSON panel. Server-side validation remains the source of
truth, and the compiler stores a generated `compiledDefinition`.

Verification completed:

1. Frontend ESLint passed.
2. Frontend production build passed.
3. Backend JavaScript syntax checks passed.
4. Rule creation persisted a document with a generated compiled definition.
5. Rule update persisted changed metadata.
6. Rule retrieval returned the updated MongoDB document.
7. Rule deletion returned success and a subsequent retrieval returned HTTP 404.
8. Invalid workflow edges return HTTP 400.

No Week 2 smoke-test document remains in MongoDB. The large frontend bundle
warning is non-blocking and does not affect Week 2 API/Rule Builder verification.

## 11. Week 3 Live Processing — Days 1 and 2

Telemetry ingestion now evaluates enabled rules after the reading is stored.
The evaluation:

1. Filters rules by `enabled: true`.
2. Applies configured device IDs where present.
3. Reads sensor fields from the compiled definition.
4. Evaluates compiled condition operators.
5. Creates a `rule_executions` document for each matched or unmatched rule.
6. Emits `telemetry:new` and `rule:execution` Socket.IO events.

The backend exposes `GET /api/executions?limit=50` for retrieving recent
execution-history records. Optional `ruleId` and `deviceId` filters are also
supported. The Analytics page subscribes to live telemetry
events and refreshes on a ten-second fallback interval. The Dashboard subscribes
to telemetry and rule-execution events and refreshes backend/rule/device status.

The backend uses `MONGO_URI` when configured and falls back to
`mongodb://127.0.0.1:27017/nexusflow` for local development.

### Week 3 — Day 3

The Analytics page requests the latest seven readings and uses Recharts to
display temperature, vibration, and pressure with matching reading counts.
Rule compilation binds a condition to its nearest upstream sensor field, or
temperature when no sensor node is connected. Condition comparisons require
finite numeric readings and use strict equality.

A logic node combines all upstream condition nodes with its configured `AND`
or `OR` operator. Logic groups and any ungrouped conditions are combined using
`AND`. Each execution record stores the per-condition and per-logic outcomes,
and `ruleId` and `telemetryId` are ObjectId references to their persisted
documents. Execution history can be filtered by rule and device.

Day 3 tests cover sensor binding, AND/OR evaluation, invalid sensor fields,
execution schema references, frontend lint/build, and a live MongoDB ingestion
test confirming the execution references the exact telemetry record.

### Week 3 — Days 4 and 5

Telemetry-triggered dynamic execution now persists a record for each enabled
rule evaluation, including device-mismatch skips. The record contains the
condition outcomes, logic-group results, and action readiness; external SMS or
webhook delivery is not performed here and remains Week 4 work.

After persistence, the backend emits a `rule:execution` Socket.IO event for
each execution and a `telemetry:new` event for each reading. The workspace
includes an Execution History page that fetches the latest records, shows
condition/action details, and refreshes on execution events with a polling
fallback. Execution history supports filtering by rule and device.

Execution records use ObjectId references for rules and telemetry. The
`rule_executions` indexes support latest-history queries globally, by rule, and
by device.

Verification: backend unit tests cover workflow evaluation and execution
relationships. A live test confirmed a passing OR rule generated a stored
execution and Socket.IO event, the event ID matched the fetched execution, and
the execution telemetry reference matched the exact stored telemetry record.
Temporary verification rule, execution, and telemetry documents were removed.

### Week 3 — Day 6

The execution-history workspace now exposes rule and device filters in
addition to the backend query support. Filters are included in live refresh
requests and polling fallback requests, and can be cleared without changing
the Socket.IO subscription.

Week 3 integration QA covers rule compilation/evaluation, execution ObjectId
relationships and indexes, invalid execution-history query parameters,
frontend lint/build, live telemetry ingestion, execution persistence, Socket.IO
delivery, and responsive Dashboard/Analytics/Execution History layouts.

## 12. Week 4 Action Delivery — Day 1

The rule engine now dispatches matched action nodes after evaluation. Webhook
actions support HTTP/HTTPS URLs with POST, PUT, or PATCH delivery and a five-
second timeout. Notification actions emit a `rule:notification` Socket.IO event;
the Dashboard adds each event to its notification list.

SMS actions require `phoneNumber` in the action configuration and use an
optional `SMS_WEBHOOK_URL` HTTP bridge. When the bridge is not configured, the
execution explicitly records `not_configured` instead of falsely reporting
delivery. Webhook and SMS failures are persisted in action results for
execution-history visibility.

## 13. Week 4 Action Reliability — Day 2

Webhook and SMS action delivery now supports bounded retries. A rule action can
configure `retryCount` from 0 to 3 and `retryDelayMs` from 0 to 5000.
Transient network failures and HTTP 5xx responses are retried with an
incremental delay; HTTP 4xx responses fail immediately. Delivery results
include the final HTTP status, error, and attempt count.

The backend exposes `POST /api/actions/test` for testing a notification,
webhook, or SMS action without creating telemetry or execution documents.
The Rule Builder action configuration panel provides the same test action
surface and displays delivered, failed, or not-configured results.

## 14. Week 4 Delivery Control — Day 3

Action deliveries now support a `cooldownSeconds` setting from 0 to 86400.
Repeated matches for the same rule, device, action node, and action type are
recorded as `suppressed` while the cooldown window is active, preventing
duplicate notifications, webhooks, and SMS deliveries. Cooldowns begin only
after a successful delivery, so failed actions remain eligible on the next
matching telemetry. Cooldown state is in-memory and resets when the backend
restarts.

Delivery outcomes remain persisted in rule execution results so the UI can
distinguish matched, delivered, failed, not-configured, not-matched, and
suppressed actions. The Rule Builder now provides typed action settings for
destination, message, retry policy, and cooldown, while Execution History
renders each action's delivery result, HTTP status, retry count, and failure
reason without requiring users to inspect raw JSON. In-process cooldown
reservations prevent duplicate concurrent deliveries and are released when
delivery fails. The explicit test-action endpoint bypasses cooldown state.

### Week 4 — Days 4–6 Integration and QA

- **Frontend:** Configure notification, webhook, and SMS actions with typed
  controls for destination, message, retry policy, and cooldown. Execution
  History displays action delivery status, attempts, HTTP response, and errors.
- **Backend:** Apply bounded retry handling and success-only cooldowns.
  Cooldown reservations serialize matching deliveries within one process,
  release on failure, and are bypassed by action-test requests.
- **Database and integration:** Persist each evaluation and its per-action
  outcomes in `rule_executions`; verify action testing does not create
  telemetry/execution records and verify live telemetry writes the final
  delivery result.

Final QA: backend tests cover retry recovery, cooldown suppression, failed
delivery recovery, concurrent matching events, and test-action cooldown
bypass. Frontend lint/build and browser checks cover action configuration,
action test feedback, and execution delivery details.

## 15. Account and Device Management

The `users` collection stores a normalized unique email, display name, and
scrypt password salt/hash; password hashes are excluded from default queries.
Successful registration and login issue random bearer tokens whose SHA-256
hashes are stored in `user_sessions`. Sessions expire after seven days and are
removed by MongoDB's TTL index. Logout revokes the active session.

`POST /api/auth/register`, `POST /api/auth/login`, and authenticated
`POST /api/auth/logout` provide account access. Telemetry, rules, executions,
actions, and device APIs require a valid session; `GET /api/health` remains
public. Socket.IO connections are also session-authenticated. The frontend
stores the issued token and attaches it to API requests and Socket.IO handshakes.

Device metadata uses the existing documented `devices` collection with a
unique `deviceId`, name/type, building/section, supported sensors, and
active/inactive/maintenance status. Authenticated `GET`/`POST /api/devices`
and `PUT`/`DELETE /api/devices/:id` support the responsive Devices workspace.
Device changes are broadcast as `device:changed`; the Dashboard uses persisted
device/rule/execution totals instead of hardcoded summary values.

Final integration verification includes credential validation and password
hashing tests, device metadata/schema tests, authenticated CRUD smoke tests,
frontend lint/build, and route/browser checks. Authentication is a simple
single-workspace session layer; production deployments should use HTTPS and
configure rate limiting, account recovery, and a deployment-specific
authorization/tenant policy before exposing the service publicly.

## 16. Real-Time Ingestion, Math Nodes, and Throughput Checks

Authenticated Socket.IO clients can submit readings with the
`telemetry:ingest` event and payload `{ deviceId, temperature, vibration,
pressure }`. The acknowledgement returns `{ success, message, data }`.
Socket.IO and `POST /api/telemetry` share validation, time-series persistence,
rule evaluation, execution history, and the `telemetry:new` broadcast.
Connections must provide a valid session token in the Socket.IO auth handshake.

The visual workflow palette includes a Math Operation node. It transforms the
nearest upstream sensor value by adding, subtracting, multiplying, or dividing
by its configured finite numeric value before the downstream condition is
evaluated. Division by zero produces a non-finite value and therefore cannot
pass a condition.

`backend/scripts/benchmark-telemetry.js` measures successful writes through
the authenticated HTTP ingestion endpoint. Run it from `backend` with
`NEXUSFLOW_TOKEN` set to a valid session token:

```powershell
$env:NEXUSFLOW_TOKEN = "<session-token>"
node scripts/benchmark-telemetry.js 5000 100
```

The optional arguments are total writes and concurrency (default 5000 and
100). `TELEMETRY_API_URL` can override the endpoint. The script creates
time-series records using a distinct benchmark device ID, so use a non-
production database. It reports achieved writes per second and whether the
5,000 writes/second target was met; the target still requires running this
benchmark on the intended deployment hardware and MongoDB configuration.

## 8. Database Testing

The following tests were performed:

1. MongoDB connection verification.
2. Time-Series collection configuration verification.
3. Device metadata insertion and retrieval.
4. Telemetry API ingestion testing.
5. Device-based telemetry retrieval.
6. Timestamp-based telemetry retrieval.
7. Newest-first sorting.
8. Telemetry record counting.
9. Invalid device ID query testing.

## 9. Test Results

The database and API checks above were previously reported successful. During Week 1 frontend integration verification, the backend health endpoint returned success, telemetry retrieval for `TURBINE-001` returned three records, and an invalid limit returned HTTP 400. The Analytics page rendered those retrieved readings in the browser.

## 10. Conclusion

The NexusFlow database environment, device metadata storage,
Time-Series telemetry storage, and backend telemetry ingestion
workflow have been implemented and tested successfully.
