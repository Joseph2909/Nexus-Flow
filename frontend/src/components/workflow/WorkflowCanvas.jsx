import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ReactFlow,
    Background,
    Controls,
    MiniMap,
    addEdge,
    ReactFlowProvider,
    useReactFlow,
    useNodesState,
    useEdgesState,
} from '@xyflow/react';

import '@xyflow/react/dist/style.css';
import CustomNode from './CustomNode';
import './WorkflowCanvas.css';

const initialNodes = [
    {
        id: '1',
        position: { x: 100, y: 100 },
        data: { label: 'Start Workflow', description: 'Begin workflow', config: {} },
        type: 'start',
    },
    {
        id: '2',
        position: { x: 350, y: 100 },
        data: {
            label: 'Check Temperature',
            description: 'Evaluate sensor data',
            config: { operator: '>', value: 80 },
        },
        type: 'condition',
    },
    {
        id: '3',
        position: { x: 600, y: 100 },
        data: {
            label: 'Send Alert',
            description: 'Notify the team',
            config: { actionType: 'notification', message: 'A NexusFlow rule matched.' },
        },
        type: 'action',
    },
];

const initialEdges = [
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e2-3', source: '2', target: '3', animated: true },
];

const nodeTypes = {
    start: CustomNode,
    device: CustomNode,
    sensor: CustomNode,
    condition: CustomNode,
    logic: CustomNode,
    action: CustomNode,
    end: CustomNode,
};

function WorkflowCanvasContent({ onWorkflowChange, onNodeSelect, onNodeConfigChange }) {
    const [nodes, setNodes, onNodesChange] =
        useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] =
        useEdgesState(initialEdges);
    const { screenToFlowPosition } = useReactFlow();
    const nextNodeId = useRef(4);
    const [connectionMessage, setConnectionMessage] = useState('');

    useEffect(() => {
        onWorkflowChange?.({ nodes, edges });
    }, [edges, nodes, onWorkflowChange]);

    const onConnect = useCallback(
        (connection) => {
            const sourceNode = nodes.find((node) => node.id === connection.source);
            const targetNode = nodes.find((node) => node.id === connection.target);

            if (!sourceNode || !targetNode || connection.source === connection.target) {
                setConnectionMessage('Invalid connection.');
                return;
            }

            if (sourceNode.type === 'end') {
                setConnectionMessage('An End node cannot have outgoing connections.');
                return;
            }

            if (targetNode.type === 'start') {
                setConnectionMessage('A Start node cannot have incoming connections.');
                return;
            }

            const duplicate = edges.some(
                (edge) =>
                    edge.source === connection.source &&
                    edge.target === connection.target
            );

            if (duplicate) {
                setConnectionMessage('That connection already exists.');
                return;
            }

            setEdges((eds) => addEdge({
                ...connection,
                animated: true,
                style: { stroke: '#4f8df7', strokeWidth: 2 },
            }, eds));
            setConnectionMessage('');
        },
        [edges, nodes, setEdges]
    );

    const onDragOver = useCallback((event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
    }, []);

    const updateNodeConfig = useCallback((nodeId, config) => {
        setNodes((currentNodes) =>
            currentNodes.map((node) =>
                node.id === nodeId
                    ? { ...node, data: { ...node.data, config } }
                    : node
            )
        );
        onNodeConfigChange?.(nodeId, config);
    }, [onNodeConfigChange, setNodes]);

    const onDrop = useCallback((event) => {
        event.preventDefault();

        const componentData = event.dataTransfer.getData('application/reactflow');

        if (!componentData) {
            return;
        }

        const component = JSON.parse(componentData);
        const position = screenToFlowPosition({
            x: event.clientX,
            y: event.clientY,
        });

        setNodes((currentNodes) => [
            ...currentNodes,
            {
                id: String(nextNodeId.current++),
                position,
                type: component.type,
                data: {
                    label: component.label,
                    description: component.description,
                    config: component.config || {},
                },
            },
        ]);
    }, [screenToFlowPosition, setNodes]);

    return (
        <div className="workflow-canvas">
            {connectionMessage && (
                <div className="workflow-connection-message" role="alert">
                    {connectionMessage}
                </div>
            )}
            <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                defaultEdgeOptions={{
                    animated: true,
                    style: { stroke: '#4f8df7', strokeWidth: 2 },
                }}
                onDragOver={onDragOver}
                onDrop={onDrop}
                onNodeClick={(_, node) =>
                    onNodeSelect?.({
                        node,
                        updateConfig: (config) => updateNodeConfig(node.id, config),
                    })
                }
                isValidConnection={(connection) => {
                    if (connection.source === connection.target) {
                        return false;
                    }

                    const sourceNode = nodes.find((node) => node.id === connection.source);
                    const targetNode = nodes.find((node) => node.id === connection.target);

                    return Boolean(
                        sourceNode &&
                        targetNode &&
                        sourceNode.type !== 'end' &&
                        targetNode.type !== 'start'
                    );
                }}
                fitView
            >
                <Background color="#cbd5e1" gap={20} />
                <Controls />
                <MiniMap />
            </ReactFlow>
        </div>
    );
}

function WorkflowCanvas({ onWorkflowChange, onNodeSelect, onNodeConfigChange }) {
    return (
        <ReactFlowProvider>
            <WorkflowCanvasContent
                onWorkflowChange={onWorkflowChange}
                onNodeSelect={onNodeSelect}
                onNodeConfigChange={onNodeConfigChange}
            />
        </ReactFlowProvider>
    );
}

export default WorkflowCanvas;