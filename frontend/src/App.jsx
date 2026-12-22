import { Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import ProfileSelect from "./pages/ProfileSelect";
import HouseholdSetup from "./pages/HouseholdSetup";
import Dashboard from "./pages/Dashboard";
import Missions from "./pages/Missions";
import Rewards from "./pages/Rewards";
import Achievements from "./pages/Achievements";
import Calendar from "./pages/Calendar";
import Board from "./pages/Board";
import Meals from "./pages/Meals";
import Lists from "./pages/Lists";
import Display from "./pages/Display";
import More from "./pages/More";

import { useAuth } from "./context/useAuth";
import { STAGE } from "./context/authStage";

function homeFor(stage) {
    if (stage === STAGE.ACTIVE) {
        return "/dashboard";
    }

    if (stage === STAGE.PICKING) {
        return "/profiles";
    }

    return "/login";
}

function ProtectedRoute({ children }) {
    const { stage, loading } = useAuth();

    if (loading) {
        return <p>Loading...</p>;
    }

    if (stage !== STAGE.ACTIVE) {
        return <Navigate to={homeFor(stage)} replace />;
    }

    return children;
}

function HouseholdRoute({ children }) {
    const { user } = useAuth();

    let content = children;

    if (!user || !user.household) {
        content = <Navigate to="/household-setup" replace />;
    }

    return (
        <ProtectedRoute>
            {content}
        </ProtectedRoute>
    );
}

export default function App() {
    const { stage, loading, user } = useAuth();

    if (loading) {
        return <p>Loading...</p>;
    }

    const signedOut = stage === STAGE.SIGNED_OUT;
    const hasHousehold = user && user.household;

    return (
        <Routes>
            <Route
                path="/"
                element={<Navigate to={homeFor(stage)} replace />}
            />

            <Route
                path="/login"
                element={
                    signedOut
                        ? <Login />
                        : <Navigate to={homeFor(stage)} replace />
                }
            />

            <Route
                path="/register"
                element={
                    signedOut
                        ? <Register />
                        : <Navigate to={homeFor(stage)} replace />
                }
            />

            <Route
                path="/profiles"
                element={
                    signedOut
                        ? <Navigate to="/login" replace />
                        : <ProfileSelect />
                }
            />

            <Route
                path="/household-setup"
                element={
                    <ProtectedRoute>
                        {hasHousehold
                            ? <Navigate to="/dashboard" replace />
                            : <HouseholdSetup />
                        }
                    </ProtectedRoute>
                }
            />

            <Route
                path="/dashboard"
                element={
                    <HouseholdRoute>
                        <Dashboard />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/missions"
                element={
                    <HouseholdRoute>
                        <Missions />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/rewards"
                element={
                    <HouseholdRoute>
                        <Rewards />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/achievements"
                element={
                    <HouseholdRoute>
                        <Achievements />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/calendar"
                element={
                    <HouseholdRoute>
                        <Calendar />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/board"
                element={
                    <HouseholdRoute>
                        <Board />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/meals"
                element={
                    <HouseholdRoute>
                        <Meals />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/lists"
                element={
                    <HouseholdRoute>
                        <Lists />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/display"
                element={
                    <HouseholdRoute>
                        <Display />
                    </HouseholdRoute>
                }
            />

            <Route
                path="/more"
                element={
                    <HouseholdRoute>
                        <More />
                    </HouseholdRoute>
                }
            />

            <Route
                path="*"
                element={<Navigate to="/" replace />}
            />
        </Routes>
    );
}