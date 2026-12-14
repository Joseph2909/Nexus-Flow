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

    const updateSelectedNodeConfig = (key, value, isNumber = false) => {
        const config = { ...selectedNode.node.data.config };
        if (key === 'actionType') {
            const sharedConfig = Object.fromEntries(
                ['message', 'retryCount', 'retryDelayMs', 'cooldownSeconds']
                    .filter((sharedKey) => config[sharedKey] !== undefined)
                    .map((sharedKey) => [sharedKey, config[sharedKey]])
            );
            Object.assign(config, sharedConfig);
            delete config.url;
            delete config.method;
            delete config.phoneNumber;
        }

        if (isNumber) {
            if (value === '') {
                delete config[key];
            } else {
                config[key] = Number(value);
            }
        } else {
            config[key] = value;
        }

        selectedNode.updateConfig(config);
        setSelectedNode((current) => current
            ? {
                ...current,
                node: {
                    ...current.node,
                    data: { ...current.node.data, config },
                },
            }
            : current);
        setActionTestMessage('');
    };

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
                        {selectedNode.node.type === 'action' && (
                            <>
                                <label>
                                    Action type
                                    <select
                                        value={selectedNode.node.data.config?.actionType || 'notification'}
                                        onChange={(event) =>
                                            updateSelectedNodeConfig('actionType', event.target.value)
                                        }
                                    >
                                        <option value="notification">Notification</option>
                                        <option value="webhook">Webhook</option>
                                        <option value="sms">SMS</option>
                                    </select>
                                </label>
                                {selectedNode.node.data.config?.actionType === 'webhook' && (
                                    <>
                                        <label>
                                            Webhook URL
                                            <input
                                                type="url"
                                                value={selectedNode.node.data.config?.url || ''}
                                                onChange={(event) => updateSelectedNodeConfig('url', event.target.value)}
                                                placeholder="https://example.com/webhook"
                                            />
                                        </label>
                                        <label>
                                            HTTP method
                                            <select
                                                value={selectedNode.node.data.config?.method || 'POST'}
                                                onChange={(event) => updateSelectedNodeConfig('method', event.target.value)}
                                            >
                                                <option value="POST">POST</option>
                                                <option value="PUT">PUT</option>
                                                <option value="PATCH">PATCH</option>
                                            </select>
                                        </label>
                                    </>
                                )}
                                {selectedNode.node.data.config?.actionType === 'sms' && (
                                    <label>
                                        Recipient phone number
                                        <input
                                            type="tel"
                                            value={selectedNode.node.data.config?.phoneNumber || ''}
                                            onChange={(event) => updateSelectedNodeConfig('phoneNumber', event.target.value)}
                                            placeholder="+15551234567"
                                        />
                                    </label>
                                )}
                                <label>
                                    Message
                                    <textarea
                                        value={selectedNode.node.data.config?.message || ''}
                                        onChange={(event) => updateSelectedNodeConfig('message', event.target.value)}
                                        placeholder="Describe the notification"
                                    />
                                </label>
                                <label>
                                    Retry count (0–3)
                                    <input
                                        type="number"
                                        min="0"
                                        max="3"
                                        step="1"
                                        value={selectedNode.node.data.config?.retryCount ?? 0}
                                        onChange={(event) => updateSelectedNodeConfig('retryCount', event.target.value, true)}
                                    />
                                </label>
                                <label>
                                    Retry delay (ms)
                                    <input
                                        type="number"
                                        min="0"
                                        max="5000"
                                        step="1"
                                        value={selectedNode.node.data.config?.retryDelayMs ?? 250}
                                        onChange={(event) => updateSelectedNodeConfig('retryDelayMs', event.target.value, true)}
                                    />
                                </label>
                                <label>
                                    Cooldown (seconds)
                                    <input
                                        type="number"
                                        min="0"
                                        max="86400"
                                        step="1"
                                        value={selectedNode.node.data.config?.cooldownSeconds ?? 0}
                                        onChange={(event) => updateSelectedNodeConfig('cooldownSeconds', event.target.value, true)}
                                    />
                                </label>
                                <div className="node-action-test">
                                    <button type="button" onClick={handleTestAction}>
                                        Test action
                                    </button>
                                    {actionTestMessage && (
                                        <p role="status">{actionTestMessage}</p>
                                    )}
                                </div>
                            </>
                        )}
                        {selectedNode.node.type === 'math' && (
                            <>
                                <label>
                                    Operation
                                    <select
                                        value={selectedNode.node.data.config?.operator || 'multiply'}
                                        onChange={(event) =>
                                            updateSelectedNodeConfig('operator', event.target.value)
                                        }
                                    >
                                        <option value="add">Add</option>
                                        <option value="subtract">Subtract</option>
                                        <option value="multiply">Multiply</option>
                                        <option value="divide">Divide</option>
                                    </select>
                                </label>
                                <label>
                                    Value
                                    <input
                                        type="number"
                                        step="any"
                                        value={selectedNode.node.data.config?.value ?? 1}
                                        onChange={(event) =>
                                            updateSelectedNodeConfig('value', event.target.value, true)
                                        }
                                    />
                                </label>
                            </>
                        )}
                        {selectedNode.node.type !== 'action' &&
                            selectedNode.node.type !== 'math' && (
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