import { useState, useEffect } from "react";
import { getCurrentWeather } from "../services/integrationService";

export default function WeatherWidget({ refreshKey }) {
    const [weather, setWeather] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const loadWeather = async () => {
            setLoading(true);
            setError("");

            try {
                const data = await getCurrentWeather();
                setWeather(data);
            } catch (err) {
                if (err.response?.data?.code === "location_not_set") {
                    setError("Set your household location.");
                } else {
                    setError("Weather isn't available right now.");
                }
            } finally {
                setLoading(false);
            }
        };

        loadWeather();
    }, [refreshKey]);

    if (loading) {
        return (
            <div className="weather-widget" aria-busy="true">
                <span className="placeholder placeholder-title w-20" />
                <span className="placeholder w-16" />
            </div>
        );
    }

    if (error) return <p className="widget-note">{error}</p>;
    if (!weather) return null;

    return (
        <div className="weather-widget">
            <p className="weather-temp">
                {Math.round(weather.temperature)}
                <span className="weather-unit">°F</span>
            </p>

            <div className="weather-detail">
                <p className="weather-condition">{weather.condition}</p>

                <p className="widget-note">
                    Feels like {Math.round(weather.apparent_temperature)}°F
                </p>

                <p className="widget-note">{weather.location.label}</p>

                {weather.stale && (
                    <p className="widget-note">Last known reading</p>
                )}
            </div>
        </div>
    );
}
