import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import HouseholdSetup from "./pages/HouseholdSetup";
import { useAuth } from "./context/AuthContext";

function ProtectedRoute({ children }) {
    const { isAuthenticated, loading } = useAuth();

    if (loading) {
        return <p>Loading...</p>;
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    return children;
}

function Dashboard() {
    const { user, logout } = useAuth();

    if (!user.household) {
        return <Navigate to="/household-setup" replace />;
    }

    return (
        <div>
            <h1>Family Command Center</h1>
            <h2>Welcome, {user.username}!</h2>
            <h3>{user.household.name}</h3>
            <p>Role: {user.role}</p>

            <button onClick={logout}>Logout</button>
        </div>
    );
}

export default function App() {
    const { isAuthenticated, loading, user } = useAuth();

    if (loading) {
        return <p>Loading...</p>;
    }

    return (
        <Routes>
            <Route
                path="/"
                element={
                    <Navigate
                        to={isAuthenticated ? "/dashboard" : "/login"}
                        replace
                    />
                }
            />

            <Route
                path="/login"
                element={
                    isAuthenticated ? (
                        <Navigate to="/dashboard" replace />
                    ) : (
                        <Login />
                    )
                }
            />

            <Route
                path="/register"
                element={
                    isAuthenticated ? (
                        <Navigate to="/dashboard" replace />
                    ) : (
                        <Register />
                    )
                }
            />

            <Route
                path="/household-setup"
                element={
                    <ProtectedRoute>
                        {user?.household ? (
                            <Navigate to="/dashboard" replace />
                        ) : (
                            <HouseholdSetup />
                        )}
                    </ProtectedRoute>
                }
            />

            <Route
                path="/dashboard"
                element={
                    <ProtectedRoute>
                        <Dashboard />
                    </ProtectedRoute>
                }
            />

            <Route
                path="*"
                element={<Navigate to="/" replace />}
            />
        </Routes>
    );
}