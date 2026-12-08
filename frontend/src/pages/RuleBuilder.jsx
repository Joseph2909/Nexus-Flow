import { useCallback, useState } from 'react';
import WorkflowCanvas from '../components/workflow/WorkflowCanvas';
import WorkflowSidebar from '../components/workflow/WorkflowSidebar';
import { createRule, testAction, updateRule } from '../services/api';

import './RuleBuilder.css';

function RuleBuilder() {
    const [workflow, setWorkflow] = useState({ nodes: [], edges: [] });
    const [ruleName, setRuleName] = useState('Untitled rule');
    const [description, setDescription] = useState('');
    const [enabled, setEnabled] = useState(false);
    const [ruleId, setRuleId] = useState('');
    const [saving, setSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState('');
    const [actionTestMessage, setActionTestMessage] = useState('');
    const [selectedNode, setSelectedNode] = useState(null);

    const handleWorkflowChange = useCallback((nextWorkflow) => {
        setWorkflow(nextWorkflow);
    }, []);

    const handleSave = async () => {
        if (!ruleName.trim()) {
            setSaveMessage('Rule name is required.');
            return;
        }

        if (workflow.nodes.length === 0) {
            setSaveMessage('Add at least one workflow node.');
            return;
        }

        setSaving(true);
        setSaveMessage('');

        const payload = {
            name: ruleName.trim(),
            description,
            enabled,
            workflow,
        };

        try {
            const response = ruleId
                ? await updateRule(ruleId, payload)
                : await createRule(payload);

            setRuleId(response.data.data._id);
            localStorage.setItem(
                'nexusflow-workflow',
                JSON.stringify({ ruleId: response.data.data._id, ...payload })
            );
            setSaveMessage(ruleId ? 'Workflow updated.' : 'Workflow saved.');
        } catch (error) {
            setSaveMessage(
                error.response?.data?.message
                || 'Unable to save the workflow.'
            );
        } finally {
            setSaving(false);
        }
    };

    const handleTestAction = async () => {
        if (!selectedNode || selectedNode.node.type !== 'action') {
            return;
        }

        setActionTestMessage('Testing action...');
        try {
            const response = await testAction({
                actionType: selectedNode.node.data.config?.actionType,
                config: selectedNode.node.data.config || {},
                telemetry: {
                    deviceId: 'TEST-DEVICE',
                    temperature: 75,
                    vibration: 3,
                    pressure: 1.8,
                },
            });
            setActionTestMessage(
                `Test result: ${response.data.data.status}${response.data.data.error
                    ? ` — ${response.data.data.error}`
                    : ''}`
            );
        } catch (error) {
            setActionTestMessage(
                error.response?.data?.message || 'Unable to test action.'
            );
        }
    };

    return (
        <div className="rule-builder-page">
            <div className="rule-builder-header">
                <div>
                    <h1>Visual Rule Builder</h1>
                    <p>Create and manage your automation workflows.</p>
                </div>

                <div className="rule-builder-actions">
                    <label className="rule-enabled-toggle">
                        <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(event) => setEnabled(event.target.checked)}
                        />
                        Enabled
                    </label>
                    <button className="save-workflow-btn" onClick={handleSave} disabled={saving}>
                        {saving ? 'Saving...' : 'Save Workflow'}
                    </button>
                </div>
            </div>

            <div className="rule-details">
                <label>
                    Rule name
                    <input
                        type="text"
                        value={ruleName}
                        onChange={(event) => setRuleName(event.target.value)}
                        maxLength={120}
                    />
                </label>
                <label>
                    Description
                    <input
                        type="text"
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        maxLength={500}
                    />
                </label>
            </div>

            <div className="workflow-editor-layout">
                <WorkflowSidebar />

                <div className="workflow-editor-canvas">
                    <WorkflowCanvas
                        onWorkflowChange={handleWorkflowChange}
                        onNodeSelect={setSelectedNode}
                    />
                </div>

                {selectedNode && (
                    <aside className="node-config-panel">
                        <h3>Node Configuration</h3>
                        <label>
                            Label
                            <input
                                type="text"
                                value={selectedNode.node.data.label}
                                readOnly
                            />
                        </label>
                        <p>Type: <strong>{selectedNode.node.type}</strong></p>
                        <label>
                            Configuration JSON
                            <textarea
                                value={JSON.stringify(selectedNode.node.data.config || {}, null, 2)}
                                onChange={(event) => {
                                    try {
                                        const config = JSON.parse(event.target.value);
                                        selectedNode.updateConfig(config);
                                        setSelectedNode((current) => current
                                            ? {
                                                ...current,
                                                node: {
                                                    ...current.node,
                                                    data: {
                                                        ...current.node.data,
                                                        config,
                                                    },
                                                },
                                            }
                                            : current);
                                    } catch {
                                        // Keep the last valid configuration until JSON is complete.
                                    }
                                }}
                            />
                        </label>
                        {selectedNode.node.type === 'action' && (
                            <div className="node-action-test">
                                <button type="button" onClick={handleTestAction}>
                                    Test action
                                </button>
                                {actionTestMessage && (
                                    <p role="status">{actionTestMessage}</p>
                                )}
                            </div>
                        )}
                    </aside>
                )}
            </div>

            {saveMessage && (
                <p className="workflow-save-message" role="status">
                    {saveMessage}
                </p>
            )}
        </div>
    );
}

export default RuleBuilder;