# NexusFlow

A lightweight frontend-only visual workflow builder built with React, Vite, React Router, and React Flow.

## Run locally

```sh
npm install
npm run dev
```

## Using the app

- Visit `/` for the workspace overview and `/canvas` to edit a flow.
- The canvas starts with a sample Browser Input -> Client Logic -> UI Notification workflow.
- Drag an Input, Logic, or Interface Trigger from the node library onto the canvas, or click a node to add it in the center.
- Move nodes by dragging them. Connect compatible steps by dragging from a node's output handle to another node's input handle.
- Use the canvas controls to zoom and pan, and Reset to restore the starter flow.

Run `npm run build` to create a production build.

Use **Compile** on the canvas to validate the graph and preview its deterministic execution order. Use **Run** to preview a small sequential live execution: active and completed nodes are highlighted for each step. Run `npm test` to verify compiler behavior. WebSocket telemetry is not implemented yet.