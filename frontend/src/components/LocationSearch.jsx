import { useState } from "react";
import { searchLocations } from "../services/integrationService";
import { updateHousehold } from "../services/householdService";

export default function LocationSearch({ householdId, onLocationSaved }) {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSearch = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError("");

        try {
            const data = await searchLocations(query);
            setResults(data.results);
        } catch {
            setError("Couldn't search for that place.");
        } finally {
            setLoading(false);
        }
    };

    const handleSelect = async (location) => {
        setError("");

        try {
            await updateHousehold(householdId, {
                latitude: location.latitude,
                longitude: location.longitude,
                location_label: [location.name, location.admin1]
                    .filter(Boolean)
                    .join(", "),
                timezone: location.timezone,
                country_code: location.country_code,
            });

            setResults([]);
            setQuery("");

            onLocationSaved?.();
        } catch {
            setError("Couldn't save that location.");
        }
    };

    return (
        <div className="location-search">
            <form className="location-search-form" onSubmit={handleSearch}>
                <input
                    className="input input-sm"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search for your city"
                    aria-label="Search for your city"
                    minLength={2}
                    required
                />

                <button
                    className="btn btn-secondary btn-sm"
                    type="submit"
                    disabled={loading}
                >
                    {loading ? "…" : "Find"}
                </button>
            </form>

            {error && <p className="widget-note">{error}</p>}

            {results.length > 0 && (
                <ul className="location-results">
                    {results.map((location) => (
                        <li
                            key={`${location.latitude}-${location.longitude}`}
                        >
                            <button
                                className="location-result"
                                onClick={() => handleSelect(location)}
                                type="button"
                            >
                                {location.name}
                                {location.admin1 ? `, ${location.admin1}` : ""}
                                <span className="location-country">
                                    {location.country_code}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
