import { useEffect, useRef } from "react";
import { Delete } from "lucide-react";

const PIN_LENGTH = 4;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"];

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
    const completed = useRef(false);

    useEffect(() => {
        if (autoFocus && !disabled) {
            const frame = requestAnimationFrame(() => {
                inputRef.current?.focus();
            });

            return () => cancelAnimationFrame(frame);
        }
    }, [autoFocus, disabled]);

    useEffect(() => {
        if (value.length < PIN_LENGTH) {
            completed.current = false;
        }

        if (
            !disabled &&
            value.length === PIN_LENGTH &&
            !completed.current
        ) {
            completed.current = true;
            onComplete?.(value);
        }
    }, [value, onComplete, disabled]);

    const handleChange = (event) => {
        const digits = event.target.value
            .replace(/\D/g, "")
            .slice(0, PIN_LENGTH);

        onChange(digits);
    };

    const handleDigit = (digit) => {
        if (disabled || value.length >= PIN_LENGTH) {
            return;
        }

        onChange(value + digit);
        inputRef.current?.focus();
    };

    const handleDelete = () => {
        if (disabled) {
            return;
        }

        onChange(value.slice(0, -1));
        inputRef.current?.focus();
    };

    return (
        <div className="pinpad">
            <input
                className="pin-input"
                ref={inputRef}
                id={id}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={PIN_LENGTH}
                value={value}
                onChange={handleChange}
                disabled={disabled}
                aria-label={label}
            />

            <label className="pin-dots" htmlFor={id}>
                {[0, 1, 2, 3].map((index) => (
                    <span
                        className="pin-dot"
                        key={index}
                        data-filled={value[index] ? "true" : "false"}
                        aria-hidden="true"
                    />
                ))}
            </label>

            <div className="pin-keys">
                {KEYS.map((key, index) => {
                    if (key === "") {
                        return <span key={index} />;
                    }

                    if (key === "back") {
                        return (
                            <button
                                className="pin-key"
                                key={key}
                                type="button"
                                onClick={handleDelete}
                                disabled={disabled || !value.length}
                                aria-label="Delete last digit"
                            >
                                <Delete />
                            </button>
                        );
                    }

                    return (
                        <button
                            className="pin-key"
                            key={key}
                            type="button"
                            onClick={() => handleDigit(key)}
                            disabled={
                                disabled || value.length >= PIN_LENGTH
                            }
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