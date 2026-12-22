import { useEffect, useRef } from "react";

const PIN_LENGTH = 4;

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
        if (autoFocus && !disabled && inputRef.current) {
            inputRef.current.focus();
        }
    }, [autoFocus, disabled]);

    useEffect(() => {
        if (value.length < PIN_LENGTH) {
            completed.current = false;
        }

        if (value.length === PIN_LENGTH && !completed.current) {
            completed.current = true;

            if (onComplete) {
                onComplete(value);
            }
        }
    }, [value, onComplete]);

    function handleChange(event) {
        const pin = event.target.value
            .replace(/[^0-9]/g, "")
            .slice(0, PIN_LENGTH);

        onChange(pin);
    }

    return (
        <div className="pinpad">
            <label htmlFor={id}>{label}</label>

            <input
                className="pin-entry"
                ref={inputRef}
                id={id}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={PIN_LENGTH}
                value={value}
                disabled={disabled}
                onChange={handleChange}
                placeholder="Enter 4-digit PIN"
            />
        </div>
    );
}

export { PIN_LENGTH };