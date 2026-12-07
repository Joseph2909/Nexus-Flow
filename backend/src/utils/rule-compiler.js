const compileRule = (workflow) => {
    const nodesById = new Map(
        workflow.nodes.map((node) => [node.id, node])
    );
    const outgoing = new Map();
    const incoming = new Map();

    for (const node of workflow.nodes) {
        outgoing.set(node.id, []);
        incoming.set(node.id, []);
    }

    for (const edge of workflow.edges) {
        outgoing.get(edge.source)?.push(edge.target);
        incoming.get(edge.target)?.push(edge.source);
    }

    const visited = new Set();
    const entryNodes = workflow.nodes
        .filter((node) => node.type === "start")
        .map((node) => node.id);
    const traversal = [];
    const queue = [...entryNodes];

    while (queue.length > 0) {
        const nodeId = queue.shift();
        if (visited.has(nodeId)) {
            continue;
        }

        visited.add(nodeId);
        const node = nodesById.get(nodeId);
        if (node) {
            traversal.push({
                id: node.id,
                type: node.type,
                config: node.data?.config || {}
            });
            for (const targetId of outgoing.get(nodeId) || []) {
                queue.push(targetId);
            }
        }
    }

    for (const node of workflow.nodes) {
        if (!visited.has(node.id)) {
            traversal.push({
                id: node.id,
                type: node.type,
                config: node.data?.config || {}
            });
        }
    }

    const devices = [...new Set(
        workflow.nodes
            .filter((node) => node.type === "device")
            .map((node) => node.data?.config?.deviceId)
            .filter(Boolean)
    )];

    const sensors = [...new Set(
        workflow.nodes
            .filter((node) => node.type === "sensor")
            .map((node) => node.data?.config?.field)
            .filter(Boolean)
    )];

    const findUpstreamSensorField = (nodeId) => {
        const visitedNodes = new Set([nodeId]);
        let frontier = [...(incoming.get(nodeId) || [])];

        while (frontier.length > 0) {
            const sensorsAtLevel = frontier
                .map((id) => nodesById.get(id))
                .filter((node) => node?.type === "sensor")
                .map((node) => node.data?.config?.field)
                .filter(Boolean);

            if (sensorsAtLevel.length > 0) {
                return sensorsAtLevel[0];
            }

            const nextFrontier = [];
            for (const id of frontier) {
                if (visitedNodes.has(id)) {
                    continue;
                }
                visitedNodes.add(id);
                nextFrontier.push(...(incoming.get(id) || []));
            }
            frontier = nextFrontier;
        }

        return "temperature";
    };

    const conditions = workflow.nodes
        .filter((node) => node.type === "condition")
        .map((node) => ({
            nodeId: node.id,
            field: node.data?.config?.field || findUpstreamSensorField(node.id),
            operator: node.data?.config?.operator,
            value: node.data?.config?.value
        }));

    const logic = workflow.nodes
        .filter((node) => node.type === "logic")
        .map((node) => ({
            nodeId: node.id,
            operator: node.data?.config?.operator || "AND",
            conditionIds: (() => {
                const conditionIds = new Set();
                const visitedNodes = new Set();
                const queue = [...(incoming.get(node.id) || [])];

                while (queue.length > 0) {
                    const currentId = queue.shift();
                    if (visitedNodes.has(currentId)) {
                        continue;
                    }
                    visitedNodes.add(currentId);
                    const currentNode = nodesById.get(currentId);
                    if (currentNode?.type === "condition") {
                        conditionIds.add(currentId);
                    } else {
                        queue.push(...(incoming.get(currentId) || []));
                    }
                }

                return [...conditionIds];
            })()
        }));

    const actions = workflow.nodes
        .filter((node) => node.type === "action")
        .map((node) => ({
            nodeId: node.id,
            actionType: node.data?.config?.actionType,
            config: node.data?.config || {}
        }));

    return {
        version: 1,
        entryNodes,
        devices,
        sensors,
        conditions,
        logic,
        actions,
        nodes: traversal,
        edges: workflow.edges.map((edge) => ({
            source: edge.source,
            target: edge.target
        }))
    };
};

module.exports = { compileRule };
