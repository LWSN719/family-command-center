export function listOf(data) {
    if (Array.isArray(data)) {
        return data;
    }

    if (data && data.results) {
        return data.results;
    }

    return [];
}

export function readError(error, fallback = "Something went wrong.") {
    if (!error || !error.response || !error.response.data) {
        return fallback;
    }

    const data = error.response.data;

    if (typeof data === "string") {
        return data;
    }

    if (typeof data.detail === "string") {
        return data.detail;
    }

    for (const field in data) {
        const value = data[field];

        if (
            Array.isArray(value) &&
            typeof value[0] === "string"
        ) {
            return value[0];
        }
    }

    return fallback;
}

export function errorCode(error) {
    if (error && error.response && error.response.data) {
        return error.response.data.code ?? null;
    }

    return null;
}