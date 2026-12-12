

import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
    getDevices,
    getHealth,
    getRuleExecutions,
    getRules,
    getTelemetry,
    logoutAccount,
} from '../services/api';

import {
    Bell,
    Settings,
    Search,
    ChevronDown,
    LogOut,
    UserRound,
    CheckCheck,
    FolderKanban,
    Monitor,
    GitBranch,
    Activity,
    ArrowUpRight,
    BarChart3,
    Clock3,
    CheckCircle2,
    AlertTriangle,
    Server,
    Wifi,
    Database,
    X
} from 'lucide-react';

import './Dashboard.css';


function Dashboard() {
    const [liveTelemetry, setLiveTelemetry] = useState(null);
    const [backendHealthy, setBackendHealthy] = useState(false);
    const [activeRuleCount, setActiveRuleCount] = useState(0);
    const [ruleCount, setRuleCount] = useState(0);
    const [deviceCount, setDeviceCount] = useState(0);
    const [recentActivities, setRecentActivities] = useState([]);
    const [weeklyTelemetry, setWeeklyTelemetry] = useState([]);
    const [profileName] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('nexusflow-user') || '{}').name || 'User';
        } catch {
            return 'User';
        }
    });
    const [notifications, setNotifications] = useState([
        {
            id: 1,
            title: 'Welcome to NexusFlow',
            message: 'Your workspace is ready to explore.',
            time: 'Just now',
            unread: true
        },
        {
            id: 2,
            title: 'System Status',
            message: 'All systems are currently operational.',
            time: '5 minutes ago',
            unread: true
        },
        {
            id: 3,
            title: 'Account Update',
            message: 'Your profile is ready to configure.',
            time: '1 hour ago',
            unread: false
        }
    ]);

    useEffect(() => {
        const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
            auth: { token: localStorage.getItem('nexusflow-token') },
        });

        const loadLiveStatus = async () => {
            try {
                const [health, telemetry, rules, devices, executions, recentTelemetry] = await Promise.all([
                    getHealth(),
                    getTelemetry({ deviceId: 'TURBINE-001', limit: 1 }),
                    getRules(),
                    getDevices(),
                    getRuleExecutions({ limit: 4 }),
                    getTelemetry({ limit: 100 }),
                ]);

                setBackendHealthy(health.data.success);
                setLiveTelemetry(telemetry.data.data[0] || null);
                setActiveRuleCount(
                    rules.data.data.filter((rule) => rule.enabled).length
                );
                setRuleCount(rules.data.count);
                setDeviceCount(devices.data.count);
                setRecentActivities(executions.data.data.map((execution) => ({
                    id: execution._id,
                    title: `${execution.ruleName} ${execution.status}`,
                    description: `Device: ${execution.deviceId || 'Not specified'}`,
                    time: new Date(execution.completedAt || execution.createdAt).toLocaleString(),
                    type: execution.status === 'passed' ? 'success' : 'warning',
                })));
                const now = new Date();
                const recentDays = Array.from({ length: 7 }, (_, index) => {
                    const date = new Date(now);
                    date.setDate(now.getDate() - (6 - index));
                    const count = recentTelemetry.data.data.filter((reading) =>
                        new Date(reading.timestamp).toDateString() === date.toDateString()
                    ).length;
                    return {
                        day: date.toLocaleDateString([], { weekday: 'short' }),
                        count,
                    };
                });
                setWeeklyTelemetry(recentDays);
            } catch {
                setBackendHealthy(false);
            }
        };

        loadLiveStatus();
        socket.on('telemetry:new', (reading) => setLiveTelemetry(reading));
        socket.on('rule:execution', loadLiveStatus);
        socket.on('device:changed', loadLiveStatus);
        socket.on('rule:notification', (notification) => {
            setNotifications((current) => [
                {
                    id: `${Date.now()}-${notification.actionNodeId || 'rule'}`,
                    title: notification.ruleName || 'Automation rule executed',
                    message: notification.message || 'A rule matched incoming telemetry.',
                    time: 'Just now',
                    unread: true,
                },
                ...current,
            ].slice(0, 20));
        });
        const refreshTimer = window.setInterval(loadLiveStatus, 15000);

        return () => {
            window.clearInterval(refreshTimer);
            socket.disconnect();
        };
    }, []);

    const summaryCards = [
        {
            title: 'Total Rules',
            value: String(ruleCount),
            description: 'Configured automation rules',
            change: 'Rules',
            icon: FolderKanban,
            color: 'blue',
        },
        {
            title: 'Registered Devices',
            value: String(deviceCount),
            description: 'Devices registered',
            change: '+8%',
            icon: Monitor,
            color: 'purple',
        },
        {
            title: 'Active Rules',
            value: String(activeRuleCount),
            description: 'Automation rules running',
            change: 'Active',
            icon: GitBranch,
            color: 'orange',
        },
        {
            title: 'System Health',
            value: backendHealthy ? 'Online' : 'Offline',
            description: 'API and database status',
            change: backendHealthy ? 'Healthy' : 'Unavailable',
            icon: Activity,
            color: 'green',
        },
    ];
    const maxDailyTelemetry = Math.max(...weeklyTelemetry.map((item) => item.count), 0);
    const recentReadingCount = weeklyTelemetry.reduce((total, item) => total + item.count, 0);

    const systemStatuses = [
        {
            name: 'API Server',
            status: backendHealthy ? 'Operational' : 'Unavailable',
            icon: Server,
        },
        {
            name: 'Database',
            status: backendHealthy ? 'Operational' : 'Unavailable',
            icon: Database,
        },
        {
            name: 'Device Network',
            status: liveTelemetry ? 'Telemetry received' : 'Waiting for data',
            icon: Wifi,
        },
    ];
    const navigate = useNavigate();

    const [searchQuery, setSearchQuery] = useState('');
    const [notificationOpen, setNotificationOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);

    const headerRef = useRef(null);

    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (
                headerRef.current &&
                !headerRef.current.contains(event.target)
            ) {
                setNotificationOpen(false);
                setProfileOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);

        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
        };
    }, []);

    const unreadCount = notifications.filter(
        notification => notification.unread
    ).length;

    const markAllRead = () => {
        setNotifications(prev =>
            prev.map(notification => ({
                ...notification,
                unread: false
            }))
        );
    };

    const handleLogout = () => {
        logoutAccount()
            .catch((error) => console.error('Sign-out failed:', error))
            .finally(() => {
                localStorage.removeItem('nexusflow-token');
                localStorage.removeItem('nexusflow-user');
                navigate('/login', { replace: true });
            });
    };


    return (
        <main className="dashboard-main">

                {/* Header */}

                <header className="dashboard-header" ref={headerRef}>

                    {/* Header Left */}
                    <div className="header-left">

                        <div>
                            <h2>Dashboard</h2>
                            <p>Welcome back to NexusFlow</p>
                        </div>

                    </div>

                    {/* Header Right */}
                    <div className="header-right">

                        {/* Search */}
                        <div className="header-search">
                            <Search size={17} />

                            <input
                                type="search"
                                placeholder="Search anything..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label="Search dashboard"
                            />

                            {searchQuery && (
                                <button
                                    type="button"
                                    className="search-clear"
                                    onClick={() => setSearchQuery('')}
                                    aria-label="Clear search"
                                >
                                    <X size={15} />
                                </button>
                            )}
                        </div>

                        {/* Notifications */}
                        <div className="header-dropdown-wrapper">

                            <button
                                className={`notification-button ${notificationOpen ? 'dropdown-active' : ''
                                    }`}
                                onClick={() => {
                                    setNotificationOpen(!notificationOpen);
                                    setProfileOpen(false);
                                }}
                                aria-label="Notifications"
                                aria-expanded={notificationOpen}
                            >
                                <Bell size={20} />

                                {unreadCount > 0 && (
                                    <span className="notification-count">
                                        {unreadCount}
                                    </span>
                                )}
                            </button>

                            {notificationOpen && (
                                <div className="notification-dropdown">

                                    <div className="dropdown-heading">
                                        <div>
                                            <h3>Notifications</h3>
                                            <p>{unreadCount} unread messages</p>
                                        </div>

                                        <button
                                            onClick={markAllRead}
                                            className="mark-read-button"
                                        >
                                            <CheckCheck size={15} />
                                            Mark all read
                                        </button>
                                    </div>

                                    <div className="notification-list">

                                        {notifications.length > 0 ? (
                                            notifications.map(notification => (
                                                <div
                                                    key={notification.id}
                                                    className={`notification-item ${notification.unread ? 'unread' : ''
                                                        }`}
                                                >
                                                    <div className="notification-icon">
                                                        <Bell size={16} />
                                                    </div>

                                                    <div className="notification-details">
                                                        <h4>{notification.title}</h4>
                                                        <p>{notification.message}</p>
                                                        <span>{notification.time}</span>
                                                    </div>

                                                    {notification.unread && (
                                                        <span className="unread-dot"></span>
                                                    )}
                                                </div>
                                            ))
                                        ) : (
                                            <p className="empty-notifications">
                                                No notifications available.
                                            </p>
                                        )}

                                    </div>

                                </div>
                            )}

                        </div>

                        {/* User Profile */}
                        <div className="header-dropdown-wrapper">

                            <button
                                className="header-profile"
                                onClick={() => {
                                    setProfileOpen(!profileOpen);
                                    setNotificationOpen(false);
                                }}
                                aria-expanded={profileOpen}
                            >

                                <div className="profile-avatar">
                                    {profileName.charAt(0).toUpperCase()}
                                </div>

                                <div className="profile-info">
                                    <h4>{profileName}</h4>
                                    <p>Workspace member</p>
                                </div>

                                <ChevronDown
                                    size={16}
                                    className={profileOpen ? 'chevron-rotate' : ''}
                                />

                            </button>

                            {profileOpen && (
                                <div className="profile-dropdown">

                                    <div className="profile-dropdown-header">
                                        <div className="profile-avatar large">
                                            {profileName.charAt(0).toUpperCase()}
                                        </div>

                                        <div>
                                            <h4>{profileName}</h4>
                                            <p>Workspace member</p>
                                        </div>
                                    </div>

                                    <div className="profile-dropdown-divider"></div>

                                    <button
                                        className="profile-dropdown-item"
                                        onClick={() => setProfileOpen(false)}
                                    >
                                        <UserRound size={17} />
                                        My Profile
                                    </button>

                                    <button
                                        className="profile-dropdown-item"
                                        onClick={() => setProfileOpen(false)}
                                    >
                                        <Settings size={17} />
                                        Account Settings
                                    </button>

                                    <div className="profile-dropdown-divider"></div>

                                    <button
                                        className="profile-dropdown-item logout-item"
                                        onClick={handleLogout}
                                    >
                                        <LogOut size={17} />
                                        Sign Out
                                    </button>

                                </div>
                            )}

                        </div>

                    </div>

                </header>

                {/* Dashboard Content */}
                <section className="dashboard-content">

                    <div className="dashboard-welcome">
                        <div>
                            <h1>Dashboard Overview</h1>
                            <p>
                                Monitor your devices, telemetry and automation
                                from one place.
                            </p>
                        </div>

                        <div className={`system-status ${backendHealthy ? '' : 'offline'}`}>
                            <span className="status-indicator"></span>
                            {backendHealthy ? 'Live Systems Operational' : 'Backend Unavailable'}
                        </div>
                    </div>

                    <section className="summary-section">
                        <div className="summary-grid">
                            {summaryCards.map((card, index) => {
                                const Icon = card.icon;

                                return (
                                    <div className="summary-card" key={index}>
                                        <div className="summary-card-top">
                                            <div className={`summary-icon ${card.color}`}>
                                                <Icon size={22} />
                                            </div>

                                            <span className={`summary-change ${card.color}`}>
                                                {card.change}
                                            </span>
                                        </div>

                                        <div className="summary-card-content">
                                            <h2>{card.value}</h2>
                                            <h3>{card.title}</h3>
                                            <p>{card.description}</p>
                                        </div>

                                        <div className="summary-card-footer">
                                            <span>View details</span>
                                            <ArrowUpRight size={16} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <section className="dashboard-overview-grid">

                        {/* Device Activity */}
                        <div className="overview-panel activity-panel">
                            <div className="panel-heading">
                                <div>
                                    <h3>Device Activity</h3>
                                    <p>Weekly device activity overview</p>
                                </div>

                                <div className="panel-icon">
                                    <BarChart3 size={20} />
                                </div>
                            </div>

                            <div className="activity-summary">
                                <div>
                                    <h2>{recentReadingCount}</h2>
                                    <span>Readings in the latest 100 records</span>
                                </div>

                                <span className="activity-growth">
                                    <ArrowUpRight size={15} />
                                    7 days
                                </span>
                            </div>

                            <div className="activity-chart">
                                {weeklyTelemetry.map((item) => (
                                    <div className="chart-column" key={item.day}>
                                        <div className="chart-bar-wrapper">
                                            <div
                                                className="chart-bar"
                                                style={{
                                                    height: `${maxDailyTelemetry
                                                        ? Math.max(5, Math.round(item.count / maxDailyTelemetry * 100))
                                                        : 0}%`,
                                                }}
                                                title={`${item.count} readings`}
                                            />
                                        </div>

                                        <span>{item.day}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Recent Activity */}
                        <div className="overview-panel recent-panel">
                            <div className="panel-heading">
                                <div>
                                    <h3>Recent Activity</h3>
                                    <p>Latest workspace updates</p>
                                </div>

                                <Clock3 size={20} className="heading-icon" />
                            </div>

                            <div className="recent-activity-list">
                                {recentActivities.length === 0 && (
                                    <p className="empty-notifications">No rule executions recorded yet.</p>
                                )}
                                {recentActivities.map((activity) => (
                                    <div className="activity-item" key={activity.id}>
                                        <div className={`activity-indicator ${activity.type}`}>
                                            {activity.type === 'success' && <CheckCircle2 size={17} />}
                                            {activity.type === 'info' && <Activity size={17} />}
                                            {activity.type === 'warning' && <AlertTriangle size={17} />}
                                        </div>

                                        <div className="activity-details">
                                            <h4>{activity.title}</h4>
                                            <p>{activity.description}</p>
                                            <span>{activity.time}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* System Status */}
                        <div className="overview-panel system-panel">
                            <div className="panel-heading">
                                <div>
                                    <h3>System Status</h3>
                                    <p>Live infrastructure overview</p>
                                </div>

                                <span className="system-live">
                                    <span /> Live
                                </span>
                            </div>

                            <div className="system-status-list">
                                {systemStatuses.map((item) => {
                                    const Icon = item.icon;

                                    return (
                                        <div className="system-status-item" key={item.name}>
                                            <div className="system-service">
                                                <Icon size={19} />
                                                <span>{item.name}</span>
                                            </div>

                                            <div className="operational-status">
                                                <span />
                                                {item.status}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="system-footer">
                                <div>
                                    <span>Overall health</span>
                                    <h2>Excellent</h2>
                                </div>

                                <div className="health-score">{backendHealthy ? 'Healthy' : 'Unavailable'}</div>
                            </div>
                        </div>

                    </section>

                </section>

        </main>
    );
}

export default Dashboard;
