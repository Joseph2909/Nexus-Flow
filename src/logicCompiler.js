export function compileFlow(flow) {
  if (!flow || !Array.isArray(flow.nodes) || !Array.isArray(flow.edges)) {
    throw new TypeError('Flow must contain nodes and edges arrays.');
  }

  const nodeById = new Map();
  const nodeOrder = new Map();
  const dependencies = new Map();
  const dependents = new Map();
  const inDegree = new Map();

  flow.nodes.forEach((node, index) => {
    if (
      !node ||
      typeof node.id !== 'string' ||
      !node.id ||
      typeof node.type !== 'string' ||
      !node.data ||
      typeof node.data !== 'object'
    ) {
      throw new TypeError('Every flow node must have an id, type, and data object.');
    }

    if (nodeById.has(node.id)) {
      throw new Error(`Flow contains duplicate node id "${node.id}".`);
    }

    nodeById.set(node.id, node);
    nodeOrder.set(node.id, index);
    dependencies.set(node.id, []);
    dependents.set(node.id, []);
    inDegree.set(node.id, 0);
  });

  flow.edges.forEach((edge) => {
    if (
      !edge ||
      typeof edge.source !== 'string' ||
      typeof edge.target !== 'string' ||
      !nodeById.has(edge.source) ||
      !nodeById.has(edge.target)
    ) {
      throw new Error('Every flow connection must reference existing nodes.');
    }

    dependencies.get(edge.target).push(edge.source);
    dependents.get(edge.source).push(edge.target);
    inDegree.set(edge.target, inDegree.get(edge.target) + 1);
  });

  const ready = flow.nodes
    .filter((node) => inDegree.get(node.id) === 0)
    .map((node) => node.id);
  const orderedIds = [];

  while (ready.length > 0) {
    const nodeId = ready.shift();
    orderedIds.push(nodeId);

    for (const dependentId of dependents.get(nodeId)) {
      inDegree.set(dependentId, inDegree.get(dependentId) - 1);
      if (inDegree.get(dependentId) === 0) {
        ready.push(dependentId);
        ready.sort((left, right) => nodeOrder.get(left) - nodeOrder.get(right));
      }
    }
  }

  if (orderedIds.length !== flow.nodes.length) {
    throw new Error('Flow contains a cycle and cannot be compiled.');
  }

  return orderedIds.map((id) => {
    const node = nodeById.get(id);
    return {
      id: node.id,
      type: node.type,
      data: node.data,
      dependsOn: dependencies.get(id),
    };
  });
}
