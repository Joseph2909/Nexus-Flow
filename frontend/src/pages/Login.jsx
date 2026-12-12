
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Network,
    Mail,
    Lock,
    Eye,
    EyeOff
} from 'lucide-react';
import { loginAccount } from '../services/api';

import './Login.css';

function Login() {
    const [showPassword, setShowPassword] = useState(false);

    const [formData, setFormData] = useState({
        email: '',
        password: ''
    });

    const [errors, setErrors] = useState({});
    const [successMessage, setSuccessMessage] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const navigate = useNavigate();

    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData(prev => ({
            ...prev,
            [name]: value
        }));

        setErrors(prev => ({
            ...prev,
            [name]: ''
        }));

        setSuccessMessage('');
    };

    const validateForm = () => {
        const newErrors = {};

        const email = formData.email.trim();

        const emailRegex =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!email) {
            newErrors.email = 'Email address is required';
        } else if (!emailRegex.test(email)) {
            newErrors.email = 'Please enter a valid email address';
        }

        if (!formData.password) {
            newErrors.password = 'Password is required';
        } else if (formData.password.length < 8) {
            newErrors.password =
                'Password must contain at least 8 characters';
        }

        setErrors(newErrors);

        return Object.keys(newErrors).length === 0;
    };

    const handleLogin = async (e) => {
        e.preventDefault();

        setSuccessMessage('');

        if (validateForm()) {
            setSubmitting(true);
            try {
                const response = await loginAccount({
                    email: formData.email.trim(),
                    password: formData.password,
                });
                localStorage.setItem('nexusflow-token', response.data.data.token);
                localStorage.setItem('nexusflow-user', JSON.stringify(response.data.data.user));
                navigate('/dashboard', { replace: true });
            } catch (error) {
                setSuccessMessage(
                    error.response?.data?.message || 'Unable to sign in. Please try again.'
                );
            } finally {
                setSubmitting(false);
            }
        }
    };

    return (
        <div className="login-page">

            <div className="login-card">

                <div className="login-logo">
                    <Network size={54} strokeWidth={2.2} />
                </div>

                <div className="login-brand">
                    <h1>NexusFlow</h1>
                    <p>Sign in to your account</p>
                </div>

                <form onSubmit={handleLogin} className="login-form" noValidate>

                    <div className="login-field">
                        <div className="login-input-group">
                            <Mail size={17} />

                            <input
                                type="email"
                                name="email"
                                placeholder="Email Address"
                                value={formData.email}
                                onChange={handleChange}
                                autoComplete="email"
                                aria-invalid={!!errors.email}
                            />
                        </div>

                        {errors.email && (
                            <span className="field-error">
                                {errors.email}
                            </span>
                        )}
                    </div>

                    <div className="login-field">
                        <div className="login-input-group">
                            <Lock size={17} />

                            <input
                                type={showPassword ? 'text' : 'password'}
                                name="password"
                                placeholder="Password"
                                value={formData.password}
                                onChange={handleChange}
                                autoComplete="current-password"
                                aria-invalid={!!errors.password}
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label="Toggle password visibility"
                            >
                                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                            </button>
                        </div>

                        {errors.password && (
                            <span className="field-error">
                                {errors.password}
                            </span>
                        )}
                    </div>

                    <div className="login-options">
                        <label>
                            Sign in to manage your NexusFlow workspace
                        </label>
                    </div>

                    {successMessage && (
                        <div className="login-success login-error" role="alert">
                            {successMessage}
                        </div>
                    )}

                    <button type="submit" className="login-button" disabled={submitting}>
                        {submitting ? 'Signing in…' : 'Sign In'} <span>→</span>
                    </button>

                </form>

                <div className="login-footer">
                    Don't have an account?
                    <Link to="/register"> Create Account</Link>
                </div>

            </div>

            <div className="login-wave login-wave-one"></div>
            <div className="login-wave login-wave-two"></div>

        </div>
    );
}

export default Login;
