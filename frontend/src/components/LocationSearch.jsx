import { useState } from "react";

import { searchLocations } from "../services/integrationService";
import { updateHousehold } from "../services/householdService";

export default function LocationSearch({
    householdId,
    onLocationSaved,
}) {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    async function handleSearch(event) {
        event.preventDefault();

        if (loading || saving) {
            return;
        }

        setLoading(true);
        setError("");

        try {
            const data = await searchLocations(query);

            setResults(data.results || []);
        } catch {
            setError("Couldn't search for that place.");
        } finally {
            setLoading(false);
        }
    }

    async function handleSelect(location) {
        if (loading || saving) {
            return;
        }

        setSaving(true);
        setError("");

        let locationLabel = location.name;

        if (location.admin1) {
            locationLabel += `, ${location.admin1}`;
        }

        try {
            await updateHousehold(householdId, {
                latitude: location.latitude,
                longitude: location.longitude,
                location_label: locationLabel,
                timezone: location.timezone,
                country_code: location.country_code,
            });

            setResults([]);
            setQuery("");

            if (onLocationSaved) {
                onLocationSaved();
            }
        } catch {
            setError("Couldn't save that location.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="location-search">
            <form
                className="location-search-form"
                onSubmit={handleSearch}
            >
                <input
                    className="input input-sm"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search for your city"
                    aria-label="Search for your city"
                    minLength={2}
                    required
                />

                <button
                    className="btn btn-secondary btn-sm"
                    type="submit"
                    disabled={loading || saving}
                >
                    {loading ? "Searching..." : "Find"}
                </button>
            </form>

            {error && (
                <p className="widget-note">
                    {error}
                </p>
            )}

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
                                disabled={loading || saving}
                            >
                                {location.name}

                                {location.admin1
                                    ? `, ${location.admin1}`
                                    : ""}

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