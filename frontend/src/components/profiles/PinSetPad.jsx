import { useState } from "react";

import PinPad, { PIN_LENGTH } from "./PinPad";

export default function PinSetPad({
    id = "pin",
    pin,
    confirmPin,
    onPinChange,
    onConfirmChange,
    disabled = false,
    autoFocus = true,
}) {
    const [step, setStep] = useState("enter");

    const confirming = step === "confirm";

    function handlePinComplete() {
        onConfirmChange("");
        setStep("confirm");
    }

    function handleStartOver() {
        onPinChange("");
        onConfirmChange("");
        setStep("enter");
    }

    return (
        <div className="pin-step">
            <p className="pin-step-label">
                {confirming ? "Confirm PIN" : "Enter new PIN"}
            </p>

            <PinPad
                key={step}
                id={confirming ? id + "-confirm" : id}
                label={confirming ? "Confirm PIN" : "New PIN"}
                value={confirming ? confirmPin : pin}
                onChange={confirming ? onConfirmChange : onPinChange}
                onComplete={confirming ? undefined : handlePinComplete}
                disabled={disabled}
                autoFocus={autoFocus || confirming}
            />

            {confirming && (
                <button
                    className="btn btn-ghost btn-sm"
                    type="button"
                    onClick={handleStartOver}
                    disabled={disabled}
                >
                    Start over
                </button>
            )}
        </div>
    );
}

export { PIN_LENGTH };
