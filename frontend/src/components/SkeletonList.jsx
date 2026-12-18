/**
 * The waiting state for a list or a grid of cards.
 *
 * Draws the frame the real content will fill, so the page does not jump
 * when the data lands. Deliberately not the `.empty` state: a dashed
 * "nothing here" box while a request is still in flight tells the reader
 * something untrue, then contradicts itself a moment later.
 *
 * The bars carry no information, so they are hidden from assistive tech
 * and a single live region announces the wait instead.
 */
export default function SkeletonList({
    rows = 3,
    avatar = false,
    grid = false,
    label = "Loading",
}) {
    const items = Array.from({ length: rows }, (_, index) => index);

    return (
        <>
            <p className="sr-only" role="status">
                {label}
            </p>

            {grid ? (
                <div className="skeleton-grid" aria-hidden="true">
                    {items.map((index) => (
                        <div className="skeleton-card" key={index}>
                            <span className="placeholder placeholder-title" />
                            <span className="placeholder" />
                            <span className="placeholder" />
                        </div>
                    ))}
                </div>
            ) : (
                <ul className="skeleton-list" aria-hidden="true">
                    {items.map((index) => (
                        <li className="skeleton-row" key={index}>
                            {avatar && (
                                <span className="placeholder placeholder-avatar" />
                            )}

                            <span className="skeleton-lines">
                                <span className="placeholder placeholder-title" />
                                <span className="placeholder" />
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
