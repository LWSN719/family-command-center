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
            setError("Unable to search locations.");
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
            setError("Unable to save location.");
        }
    };

    return (
        <div className="location-search">
            <form onSubmit={handleSearch}>
                <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search for your city"
                    minLength={2}
                    required
                />

                <button type="submit" disabled={loading}>
                    {loading ? "Searching..." : "Search"}
                </button>
            </form>

            {error && <p>{error}</p>}

            {results.map((location) => (
                <button
                    key={`${location.latitude}-${location.longitude}`}
                    onClick={() => handleSelect(location)}
                    type="button"
                >
                    {location.name}, {location.admin1}
                    {" "}({location.country_code})
                </button>
            ))}
        </div>
    );
}