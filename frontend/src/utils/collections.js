/* Every list route is paginated (config/pagination.StandardPagination), so
   a GET returns {count, next, previous, results} -- except the handful of
   custom actions that return a bare array. One helper reads both, so no
   page has to know which kind it called. */
export function listOf(data) {
    return Array.isArray(data) ? data : (data?.results ?? []);
}

/**
 * The human-readable message out of a DRF error response.
 *
 * Every error body in this API is {"detail": ..., "code": ...}, but a
 * serializer rejection is {"field": ["message"]} instead, so both shapes
 * have to be read before falling back.
 */
export function readError(error, fallback = "Something went wrong.") {
    const data = error?.response?.data;
    if (!data) return fallback;
    if (typeof data === "string") return data;
    if (typeof data.detail === "string") return data.detail;

    const field = Object.values(data).find(
        (value) => Array.isArray(value) && typeof value[0] === "string"
    );
    return field?.[0] ?? fallback;
}

/** The API's machine-readable error code, which the UI branches on. */
export function errorCode(error) {
    return error?.response?.data?.code ?? null;
}
