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

/*
 * Three stages, three doors.
 *
 *   SIGNED_OUT -> /login            the household's username and password
 *   PICKING    -> /profiles         "Who's using the app?" + a PIN
 *   ACTIVE     -> the app           as that profile, and only that profile
 *
 * `isAuthenticated` means a profile is active. Holding a household session
 * is deliberately NOT enough to reach any page below -- it only opens the
 * picker, which mirrors what the API will and will not answer.
 */

/** The landing spot for whatever stage this browser is in. */
function homeFor(stage) {
    if (stage === STAGE.ACTIVE) return "/dashboard";
    if (stage === STAGE.PICKING) return "/profiles";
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

/** A page that needs a household and an active profile: the app proper. */
function HouseholdRoute({ children }) {
    const { user } = useAuth();

    return (
        <ProtectedRoute>
            {user?.household ? (
                children
            ) : (
                <Navigate to="/household-setup" replace />
            )}
        </ProtectedRoute>
    );
}

export default function App() {
    const { stage, loading, user } = useAuth();

    if (loading) {
        return <p>Loading...</p>;
    }

    return (
        <Routes>
            <Route
                path="/"
                element={<Navigate to={homeFor(stage)} replace />}
            />

            <Route
                path="/login"
                element={
                    stage === STAGE.SIGNED_OUT ? (
                        <Login />
                    ) : (
                        <Navigate to={homeFor(stage)} replace />
                    )
                }
            />

            <Route
                path="/register"
                element={
                    stage === STAGE.SIGNED_OUT ? (
                        <Register />
                    ) : (
                        <Navigate to={homeFor(stage)} replace />
                    )
                }
            />

            {/* The picker. Reachable on the household session alone -- and
                still reachable while a profile is active, because that is
                how "Switch profile" gets back here. */}
            <Route
                path="/profiles"
                element={
                    stage === STAGE.SIGNED_OUT ? (
                        <Navigate to="/login" replace />
                    ) : (
                        <ProfileSelect />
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

            {/* The kitchen-tablet view. Same gate as every other page --
                it drops the app chrome, not the authentication. */}
            <Route
                path="/display"
                element={
                    <HouseholdRoute>
                        <Display />
                    </HouseholdRoute>
                }
            />

            {/* The phone's fifth tab: the destinations the tab bar has no
                room for. */}
            <Route
                path="/more"
                element={
                    <HouseholdRoute>
                        <More />
                    </HouseholdRoute>
                }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}
