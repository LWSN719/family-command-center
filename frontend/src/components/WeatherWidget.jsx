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
                    setError("Weather is currently unavailable.");
                }
            } finally {
                setLoading(false);
            }
        };

        loadWeather();
    }, [refreshKey]);

    if (loading) return <p>Loading weather...</p>;
    if (error) return <p>{error}</p>;
    if (!weather) return null;

    return (
        <div className="weather-widget">
            <h3>{weather.location.label}</h3>
            <h1>{Math.round(weather.temperature)}°F</h1>
            <p>{weather.condition}</p>
            <p>Feels like {Math.round(weather.apparent_temperature)}°F</p>
            {weather.stale && <small>Showing last available weather</small>}
        </div>
    );
}