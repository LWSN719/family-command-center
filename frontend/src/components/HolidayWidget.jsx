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

    if (loading) {
        return (
            <div className="holiday-widget" aria-busy="true">
                <span className="placeholder w-full" />
                <span className="placeholder w-24" />
            </div>
        );
    }

    if (error) return <p className="widget-note">{error}</p>;

    if (!holidays.length) {
        return <p className="widget-note">Nothing in the next few weeks.</p>;
    }

    const awayLabel = (days) =>
        days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days}d`;

    return (
        <ul className="holiday-widget">
            {holidays.map((holiday, index) => (
                <li
                    className="holiday-item"
                    key={`${holiday.date}-${index}`}
                    data-soon={holiday.days_away <= 1 ? "true" : undefined}
                >
                    <span className="holiday-name">{holiday.name}</span>

                    <span className="holiday-away">
                        {awayLabel(holiday.days_away)}
                    </span>
                </li>
            ))}
        </ul>
    );
}
