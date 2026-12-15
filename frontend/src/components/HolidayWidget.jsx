import { useState, useEffect } from "react";
import { getUpcomingHolidays } from "../services/integrationService";

export default function HolidayWidget({ refreshKey }) {
    const [holidays, setHolidays] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const loadHolidays = async () => {
            setLoading(true);
            setError("");

            try {
                const data = await getUpcomingHolidays(5);
                setHolidays(data.holidays);
            } catch {
                setError("Unable to load holidays.");
            } finally {
                setLoading(false);
            }
        };

        loadHolidays();
    }, [refreshKey]);

    if (loading) return <p>Loading holidays...</p>;
    if (error) return <p>{error}</p>;
    if (!holidays.length) return <p>No upcoming holidays.</p>;

    return (
        <div className="holiday-widget">
            {holidays.map((holiday, idx) => (
                <div
                    className="holiday-item"
                    key={`${holiday.date}-${idx}`}
                >
                    <h4>{holiday.name}</h4>
                    <p>{holiday.date}</p>
                    <small>
                        {holiday.days_away === 0
                            ? "Today"
                            : holiday.days_away === 1
                            ? "Tomorrow"
                            : `${holiday.days_away} days away`}
                    </small>
                </div>
            ))}
        </div>
    );
}