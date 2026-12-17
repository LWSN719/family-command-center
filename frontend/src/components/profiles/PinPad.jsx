import { useEffect, useMemo, useRef } from "react";
import { Delete } from "lucide-react";

const PIN_LENGTH = 4;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"];

/**
 * The four-digit keypad.
 *
 * Presentational: it collects four digits and hands them up. Whether the
 * PIN is right, and what happens next, is the caller's business -- and the
 * backend's.
 *
 * One visible <input> backs the dots so phone keyboards, password managers
 * and screen readers all behave; the on-screen pad writes into the same
 * state for a wall-mounted tablet with no keyboard.
 */
export default function PinPad({
    value,
    onChange,
    onComplete,
    disabled = false,
    autoFocus = true,
    label = "PIN",
    id = "pin",
}) {
    const inputRef = useRef(null);
    // Fires onComplete once per filled PIN, not on every re-render.
    const completed = useRef(false);

    useEffect(() => {
        if (autoFocus && !disabled) {
            inputRef.current?.focus();
        }
    }, [autoFocus, disabled]);

    useEffect(() => {
        if (value.length === PIN_LENGTH && !completed.current) {
            completed.current = true;
            onComplete?.(value);
        }
        if (value.length < PIN_LENGTH) {
            completed.current = false;
        }
    }, [value, onComplete]);

    const digits = useMemo(
        () => Array.from({ length: PIN_LENGTH }, (_, i) => value[i] ?? ""),
        [value]
    );

    const push = (digit) => {
        if (disabled || value.length >= PIN_LENGTH) return;
        onChange(value + digit);
    };

    const pop = () => {
        if (disabled) return;
        onChange(value.slice(0, -1));
    };

    return (
        <div className="pinpad">
            <label className="sr-only" htmlFor={id}>
                {label}
            </label>

            <input
                className="pin-input"
                ref={inputRef}
                id={id}
                // "numeric" rather than type=number: no spinners, no
                // scientific notation, and a digits-only phone keyboard.
                inputMode="numeric"
                autoComplete="one-time-code"
                type="password"
                maxLength={PIN_LENGTH}
                value={value}
                disabled={disabled}
                onChange={(event) =>
                    onChange(
                        event.target.value
                            .replace(/\D/g, "")
                            .slice(0, PIN_LENGTH)
                    )
                }
                aria-label={label}
            />

            <div className="pin-dots" aria-hidden="true">
                {digits.map((digit, index) => (
                    <span
                        className="pin-dot"
                        key={index}
                        data-filled={digit ? "true" : "false"}
                    />
                ))}
            </div>

            <div className="pin-keys">
                {KEYS.map((key, index) => {
                    if (key === "") {
                        return <span key={`gap-${index}`} />;
                    }

                    if (key === "back") {
                        return (
                            <button
                                className="pin-key"
                                key="back"
                                type="button"
                                onClick={pop}
                                disabled={disabled || !value.length}
                                aria-label="Delete last digit"
                            >
                                <Delete aria-hidden="true" />
                            </button>
                        );
                    }

                    return (
                        <button
                            className="pin-key"
                            key={key}
                            type="button"
                            onClick={() => push(key)}
                            disabled={disabled || value.length >= PIN_LENGTH}
                        >
                            {key}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export { PIN_LENGTH };
